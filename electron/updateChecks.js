// TASKS.csv #6045 (Matt: "Yes, build it") — when GeoStrix looks for a new version. It used to look once, 5 s after the start, so a copy left open for days
// never heard of a release. Now also every 4 hours, and once after the computer wakes when the last answer is older than that. Rules kept here:
//   - it only looks: nothing is downloaded or installed until the user clicks (autoDownload stays off in main.js);
//   - a timed check is quiet: no "checking", no word when there is no connection, and what it finds is marked quiet (the status bar alone, src/lib/updateNotice.js);
//   - no check, timed or from the menu, once an update downloads, is downloaded or installs: its answer would take the download's place on screen;
//   - the Help menu's switch stops it at once (setOn), also a check already under way.
// This is the only place that asks the updater anything. main.js makes one and passes it Electron's parts; the tests pass a fake clock and a fake updater.
const CHECK_EVERY_MS = 4 * 3600 * 1000;
const FIRST_CHECK_MS = 5000; // not while the app draws its first screen
const WAKE_WAIT_MS = 60 * 1000; // the network comes back some seconds after the computer does

// allowed: a packaged copy on a system with an update feed; on: the Help menu's switch; send(event): to the window; onInstallFailed: the installer did not start
function createUpdateChecks({ updater, send, allowed, on = true, portable = false, currentVersion = "", onInstallFailed = () => {}, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let stage = "idle"; // idle | downloading | downloaded | installing
  let checking = null; // the check under way: { kind: "start" | "timed" | "manual", muted, done }
  let shown = null; // what the window was last told about a download
  let last = now(); // the last time a check was answered; until then, the start
  let timer = null;

  const stop = () => { if (timer !== null) clearTimer(timer); timer = null; };
  const plan = (ms, kind = "timed") => {
    stop();
    if (allowed && on) timer = setTimer(() => { timer = null; if (stage === "idle") run(kind); else plan(CHECK_EVERY_MS); }, ms);
  };
  const run = (kind) => {
    if (checking) { // electron-updater runs one check at a time: the menu's joins the one under way
      if (kind === "manual" && checking.kind !== "manual") { checking.kind = "manual"; checking.muted = false; send({ event: "checking", manual: true }); }
      return checking.done;
    }
    const mine = (checking = { kind, muted: false, done: null });
    mine.done = Promise.resolve(updater.checkForUpdates()).then(() => {
      checking = null; last = now(); plan(CHECK_EVERY_MS);
      return { ok: true };
    }, (err) => {
      checking = null;
      if (!mine.muted && mine.kind !== "timed" && stage === "idle") send({ event: "error", message: err.message, manual: mine.kind === "manual" });
      if (timer === null) plan(CHECK_EVERY_MS); // a wake during it has planned its own, sooner
      return { ok: false, message: err.message };
    });
    return mine.done;
  };
  const answers = () => !!checking && !checking.muted && stage === "idle";
  const say = (e) => { shown = e; send(e); };

  updater.on("checking-for-update", () => { if (answers() && checking.kind !== "timed") send({ event: "checking", manual: checking.kind === "manual" }); });
  updater.on("update-available", (info) => { if (answers()) send({ event: "available", version: info.version, manual: checking.kind === "manual", portable, ...(checking.kind === "timed" ? { quiet: true } : {}) }); }); // portable: #473
  updater.on("update-not-available", () => { if (answers()) send({ event: "not-available", manual: checking.kind === "manual", currentVersion }); });
  updater.on("download-progress", (p) => say({ event: "downloading", percent: Math.round(p.percent) }));
  updater.on("update-downloaded", (info) => { stage = "downloaded"; say({ event: "downloaded", version: info.version }); });
  // a check's and a download's failure also reject their promise, and are said there; what is left is the installer's
  updater.on("error", (err) => { if (stage !== "installing") return; stage = "idle"; onInstallFailed(); send({ event: "error", message: err.message, manual: false }); });

  return {
    start: () => plan(FIRST_CHECK_MS, "start"),
    wake: () => { if (now() - last >= CHECK_EVERY_MS) plan(WAKE_WAIT_MS); },
    setOn: (v) => {
      on = v; stop();
      if (!v && checking && checking.kind !== "manual") checking.muted = true;
      if (v) plan(Math.max(FIRST_CHECK_MS, last + CHECK_EVERY_MS - now()));
    },
    // Help > Check for Updates: { ok, message? }; while an update downloads or waits, the window is told that again instead
    check: async () => { if (stage === "idle") return run("manual"); if (shown) send(shown); return { ok: true }; },
    download: async () => {
      if (stage === "downloaded" || stage === "installing") return { ok: true };
      if (stage === "idle") { stage = "downloading"; say({ event: "downloading", percent: 0 }); }
      try { await updater.downloadUpdate(); return { ok: true }; }
      catch (err) {
        if (stage === "downloading") { stage = "idle"; send({ event: "error", message: err.message, manual: false }); }
        return { ok: false, message: err.message };
      }
    },
    installing: () => { stage = "installing"; },
  };
}

module.exports = { createUpdateChecks, CHECK_EVERY_MS, FIRST_CHECK_MS, WAKE_WAIT_MS };
