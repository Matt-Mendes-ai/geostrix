// TASKS.csv #6045 — GeoStrix looks for a new version every 4 hours while it stays open, and once after the computer wakes. electron/updateChecks.js decides
// when; src/lib/updateNotice.js decides what the window shows. A fake clock and a fake updater that behaves as electron-updater 6.8.9 does (one check at a
// time, "error" sent before the promise rejects): no network, no download.
import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const { createUpdateChecks, CHECK_EVERY_MS, FIRST_CHECK_MS, WAKE_WAIT_MS } = createRequire(import.meta.url)("../electron/updateChecks.js");
const { freshNotice, nextNotice, later, promptFor } = await import("../src/lib/updateNotice.js");

const H = 3600e3;
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
function fakeClock() {
  let t = 1e12, id = 0; const jobs = new Map();
  return {
    now: () => t,
    setTimer: (fn, ms) => { jobs.set(++id, { at: t + ms, fn }); return id; },
    clearTimer: (i) => jobs.delete(i),
    pending: () => jobs.size,
    sleep: (ms) => { t += ms; for (const j of jobs.values()) j.at += ms; }, // the computer sleeps: the clock goes on, the timers stand still
    go: async (ms) => { const end = t + ms; for (;;) { const due = [...jobs].filter(([, j]) => j.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!due) break; t = Math.max(t, due[1].at); jobs.delete(due[0]); due[1].fn(); await flush(); } t = end; await flush(); },
  };
}
class FakeUpdater extends EventEmitter {
  checks = 0; downloads = 0; answer = null; checking = null; downloading = null; hold = false;
  checkForUpdates() {
    if (this.checking) return this.checking;
    this.checks++;
    const run = async () => {
      this.emit("checking-for-update");
      await (this.hold ? new Promise((r) => { this.letGo = r; }) : null);
      if (this.answer instanceof Error) throw this.answer;
      if (this.answer) this.emit("update-available", { version: this.answer }); else this.emit("update-not-available", { version: "1.0.0" });
      return {};
    };
    return (this.checking = run().then((r) => { this.checking = null; return r; }, (e) => { this.checking = null; this.emit("error", e, String(e)); throw e; }));
  }
  downloadUpdate() {
    if (this.downloading) return this.downloading;
    this.downloads++;
    return (this.downloading = new Promise((ok, no) => {
      this.finish = (version) => { this.downloading = null; this.emit("update-downloaded", { version }); ok([]); };
      this.fail = (e) => { this.downloading = null; this.emit("error", e, String(e)); no(e); };
    }));
  }
}
const offline = () => new Error("net::ERR_INTERNET_DISCONNECTED");
function setup({ allowed = true, on = true } = {}) {
  const clock = fakeClock(), up = new FakeUpdater(), sent = [];
  const c = createUpdateChecks({ updater: up, allowed, on, currentVersion: "1.0.0", send: (e) => sent.push(e), now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer });
  return { clock, up, sent, c, take: () => sent.splice(0) };
}

test("#6045 one check 5 s after the start, as before, then one every 4 hours", async () => {
  const { clock, up, c, take } = setup(); assert.equal(CHECK_EVERY_MS, 4 * H); assert.equal(FIRST_CHECK_MS, 5000);
  c.start(); await clock.go(4999); assert.equal(up.checks, 0);
  await clock.go(1); assert.equal(up.checks, 1); assert.deepEqual(take().map((e) => e.event), ["checking", "not-available"]);
  await clock.go(4 * H - 1); assert.equal(up.checks, 1); await clock.go(1); assert.equal(up.checks, 2);
  await clock.go(20 * H); assert.equal(up.checks, 7);
});

test("#6045 a timed check is quiet: nothing said when there is nothing new or no connection", async () => {
  const { clock, up, c, take } = setup(); c.start(); await clock.go(5000); take();
  await clock.go(4 * H); assert.deepEqual(take(), [{ event: "not-available", manual: false, currentVersion: "1.0.0" }], "the status bar draws nothing for it");
  up.answer = offline(); await clock.go(4 * H); assert.equal(up.checks, 3); assert.deepEqual(take(), [], "no connection: not a word");
  up.answer = "1.1.0"; await clock.go(4 * H); assert.deepEqual(take(), [{ event: "available", version: "1.1.0", manual: false, portable: false, quiet: true }], "the next one still runs, and says what it found");
});

test("#6045 the start's own check, and the menu's, answer as before", async () => {
  const { clock, up, c, take } = setup(); up.answer = offline(); c.start(); await clock.go(5000);
  assert.deepEqual(take().map((e) => [e.event, e.manual]), [["checking", false], ["error", false]]);
  const r = await c.check(); assert.equal(r.ok, false); assert.match(r.message, /DISCONNECTED/); assert.deepEqual(take().map((e) => [e.event, e.manual]), [["checking", true], ["error", true]]);
  up.answer = "1.1.0"; assert.deepEqual(await c.check(), { ok: true }); assert.deepEqual(take(), [{ event: "checking", manual: true }, { event: "available", version: "1.1.0", manual: true, portable: false }]);
});

test("#6045 the menu's check asked while a quiet one runs gets its answer", async () => {
  const { clock, up, c, take } = setup(); c.start(); await clock.go(5000); take();
  up.hold = true; await clock.go(4 * H); assert.deepEqual(take(), []);
  const p = c.check(); assert.deepEqual(take(), [{ event: "checking", manual: true }]); up.letGo(); await p;
  assert.equal(up.checks, 2, "one check, not two"); assert.deepEqual(take(), [{ event: "not-available", manual: true, currentVersion: "1.0.0" }]);
});

test("#6045 after sleep: once, when the last answer is older than 4 hours, and not before the network is up", async () => {
  const { clock, up, c } = setup(); c.start(); await clock.go(5000); assert.equal(up.checks, 1);
  clock.sleep(1 * H); c.wake(); await clock.go(WAKE_WAIT_MS); assert.equal(up.checks, 1, "a short sleep: no check");
  clock.sleep(9 * H); c.wake(); c.wake(); await clock.go(WAKE_WAIT_MS - 1); assert.equal(up.checks, 1);
  await clock.go(1); assert.equal(up.checks, 2); await clock.go(1 * H); assert.equal(up.checks, 2, "once");
  await clock.go(3 * H); assert.equal(up.checks, 3, "and the 4 hours start again from it");
});

test("#6045 a timer that comes due in the sleep and fails before the network is up does not use up the wake's check", async () => {
  const { clock, up, c } = setup(); c.start(); await clock.go(5000);
  up.answer = offline(); await clock.go(4 * H); assert.equal(up.checks, 2); up.answer = null;
  c.wake(); await clock.go(WAKE_WAIT_MS); assert.equal(up.checks, 3);
});

test("#6045 switched off in Help: at once, without a restart; on again, it counts on", async () => {
  const { clock, up, c, take } = setup(); c.start(); await clock.go(5000); take();
  c.setOn(false); assert.equal(clock.pending(), 0); await clock.go(24 * H); clock.sleep(9 * H); c.wake(); await clock.go(1 * H); assert.equal(up.checks, 1);
  assert.deepEqual(await c.check(), { ok: true }, "the menu's own check still works"); assert.equal(up.checks, 2); await clock.go(24 * H); assert.equal(up.checks, 2, "and starts no timer");
  c.setOn(true); await clock.go(FIRST_CHECK_MS); assert.equal(up.checks, 3, "the last answer is a day old"); await clock.go(4 * H); assert.equal(up.checks, 4);
  take(); up.hold = true; up.answer = "1.1.0"; await clock.go(4 * H); c.setOn(false); up.letGo(); await flush(); assert.deepEqual(take(), [], "a check under way when it is switched off says nothing");
});

test("#6045 switched off before the start's check, or in the 5 s before it: no check", async () => {
  const a = setup({ on: false }); a.c.start(); await a.clock.go(24 * H); assert.equal(a.up.checks, 0);
  const b = setup(); b.c.start(); await b.clock.go(2000); b.c.setOn(false); await b.clock.go(24 * H); assert.equal(b.up.checks, 0);
});

test("#6045 a dev run or Linux: never by itself, whatever the switch says", async () => {
  const { clock, up, c } = setup({ allowed: false }); c.start(); c.setOn(false); c.setOn(true); clock.sleep(9 * H); c.wake(); await clock.go(48 * H); assert.equal(up.checks, 0);
});

test("#6045 no check while an update downloads or waits to be installed, and none of them starts a download", async () => {
  const { clock, up, c, take } = setup(); up.answer = "1.1.0"; c.start(); await clock.go(5000); await clock.go(8 * H); assert.equal(up.downloads, 0); assert.equal(up.checks, 3); take();
  const d = c.download(); up.emit("download-progress", { percent: 41.6 }); await clock.go(9 * H); clock.sleep(9 * H); c.wake(); await clock.go(H);
  assert.equal(up.checks, 3); assert.deepEqual(take(), [{ event: "downloading", percent: 0 }, { event: "downloading", percent: 42 }]);
  assert.deepEqual(await c.check(), { ok: true }); assert.equal(up.checks, 3, "nor from the menu"); assert.deepEqual(take(), [{ event: "downloading", percent: 42 }], "the menu shows the download instead");
  c.download(); assert.equal(up.downloads, 1);
  up.finish("1.1.0"); assert.deepEqual(await d, { ok: true }); take(); await clock.go(9 * H); await c.check(); assert.equal(up.checks, 3); assert.deepEqual(take(), [{ event: "downloaded", version: "1.1.0" }]);
  c.installing(); await clock.go(9 * H); assert.equal(up.checks, 3);
});

test("#6045 Download clicked while a timed check runs: the check's answer does not take the download's place", async () => {
  for (const answer of ["1.1.0", null, offline()]) {
    const { clock, up, c, take } = setup(); up.answer = "1.1.0"; c.start(); await clock.go(5000); up.hold = true; await clock.go(4 * H); take();
    c.download(); up.answer = answer; up.letGo(); await flush(); assert.deepEqual(take(), [{ event: "downloading", percent: 0 }]);
    up.finish("1.1.0"); await flush(); assert.deepEqual(take(), [{ event: "downloaded", version: "1.1.0" }]);
  }
});

test("#6045 a download that fails says so once, and the checks go on", async () => {
  const { clock, up, c, take } = setup(); up.answer = "1.1.0"; c.start(); await clock.go(5000); take();
  const d = c.download(); up.fail(new Error("disk full")); assert.deepEqual(await d, { ok: false, message: "disk full" });
  assert.deepEqual(take().filter((e) => e.event === "error"), [{ event: "error", message: "disk full", manual: false }]); await clock.go(4 * H); assert.equal(up.checks, 2);
});

test("#6045 an installer that does not start is said, and the close guard comes back", async () => {
  const clock = fakeClock(), up = new FakeUpdater(), sent = []; let back = 0;
  const c = createUpdateChecks({ updater: up, allowed: true, currentVersion: "1", send: (e) => sent.push(e), onInstallFailed: () => back++, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer });
  c.installing(); up.emit("error", new Error("no installer")); assert.equal(back, 1); assert.deepEqual(sent, [{ event: "error", message: "no installer", manual: false }]);
});

// ---- what the window shows
const available = (version, more = {}) => ({ event: "available", version, manual: false, portable: false, ...more });
const feed = (n, ...evs) => evs.reduce((s, e) => nextNotice(s, e), n);

test("#6045 found at the start: the window, as before; found while someone works: the status bar alone, to the end of the install", () => {
  assert.equal(promptFor(feed(freshNotice(), available("1.1.0"))), true);
  let n = feed(freshNotice(), available("1.1.0", { quiet: true })); assert.equal(promptFor(n), false); assert.equal(n.updater.event, "available", "the status bar has it");
  n = feed(n, { event: "downloading", percent: 10 }); assert.equal(promptFor(n), false); n = feed(n, { event: "downloaded", version: "1.1.0" }); assert.equal(promptFor(n), false); assert.equal(n.updater.event, "downloaded");
});

test("#6045 asked for in Help: the window, also for a version a timed check had found", () => {
  assert.equal(promptFor(feed(freshNotice(), available("1.1.0", { quiet: true }), available("1.1.0", { manual: true }))), true);
});

test("#6045 Later is quiet for that version however many checks follow; a newer version is on the status bar", () => {
  let n = later(feed(freshNotice(), available("1.1.0"))); assert.equal(promptFor(n), false);
  for (let i = 0; i < 5; i++) n = feed(n, { event: "not-available", manual: false }, available("1.1.0", { quiet: true })); assert.equal(promptFor(n), false); assert.equal(n.updater.version, "1.1.0");
  n = feed(n, available("1.1.0", { manual: true })); assert.equal(promptFor(n), false, "as before #6045");
  n = feed(n, available("1.2.0", { quiet: true })); assert.equal(promptFor(n), false); assert.equal(n.updater.version, "1.2.0");
});

test("#6045 a window nobody has answered yet stays open when a timed check comes by, with the newest version", () => {
  let n = feed(freshNotice(), available("1.1.0"), available("1.1.0", { quiet: true })); assert.equal(promptFor(n), true);
  n = feed(n, available("1.2.0", { quiet: true })); assert.equal(promptFor(n), true); assert.equal(n.updater.version, "1.2.0"); assert.equal(promptFor(later(n)), false);
});

test("#6045 the progress events carry no version: the last one seen stays", () => {
  const n = feed(freshNotice(), available("1.1.0"), { event: "downloading", percent: 5 }); assert.equal(n.shown.version, "1.1.0"); assert.equal(promptFor(n), true);
  const d = feed(later(n), { event: "downloaded", version: "1.1.0" }); assert.equal(promptFor(d), true, "Later on the download: the ready window still comes once (#915)");
});

test("#6045 the app is wired to them: one place starts checks, the window's memory outlives a change of language", () => {
  const m = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8"), a = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(m, /autoUpdater\.(checkForUpdates|downloadUpdate)\(/, "main.js never asks the updater itself"); assert.match(m, /autoUpdater\.autoDownload = false;/); assert.match(m, /autoUpdater\.autoInstallOnAppQuit = false;/);
  assert.match(m, /powerMonitor\.on\("resume", \(\) => updates\.wake\(\)\)/); assert.match(m, /writePrefs\(\{ checkUpdatesAtStartup: item\.checked \}\); updates\.setOn\(item\.checked\)/);
  assert.match(m, /allowed: app\.isPackaged && updateSupport\(process\.platform\)\.checks/);
  assert.match(a, /^let updateNotice = freshNotice\(\);/m, "module scope: App is mounted again when the language changes");
});

test("#6045 the Help menu, the privacy pages and the installer say when it looks (Matt's yes, 2026-12-29)", () => {
  const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8"), main = read("electron/main.js");
  for (const l of ["Buscar actualizaciones automáticamente", "Procurar atualizações automaticamente", "Rechercher automatiquement les mises à jour", "التحقق من التحديثات تلقائيًا"]) assert.ok(main.includes(`"Check for Updates Automatically": "${l}"`), l);
  assert.match(main, /L\("Check for Updates Automatically"\), type: "checkbox"/); assert.doesNotMatch(main, /Updates at Startup/);
  for (const p of ["PRIVACY.md", "website/privacy.html", "CODE_SIGNING.md", "build/installer-notice.txt"]) assert.match(read(p), /at startup and every 4 hours while it is open \(can be turned off in the Help menu\)/i, p);
  for (const [d, words] of Object.entries({ es: "Al iniciar y cada 4 horas", "pt-br": "Ao iniciar e a cada 4 horas", fr: "Au démarrage et toutes les 4 heures", ar: "عند بدء التشغيل وكل 4 ساعات" })) assert.ok(read(`website/${d}/privacy.html`).includes(words), d);
  assert.equal(CHECK_EVERY_MS, 4 * H, "what they say is what it does");
});
