// TASKS.csv #4092 (Linux, phase 1) — the packaged Linux app, launched and checked on the CI runner (.github/workflows/linux.yml), under xvfb.
//
//   node scripts/smoke-linux.mjs <linux-unpacked folder> [out folder]        drive the packaged app files over the DevTools protocol
//   node scripts/smoke-linux.mjs --stay <AppImage or binary> [seconds] [out folder]   start it exactly as a user does, check it stays up
//
// Why two: an INSTALLED copy refuses a DevTools port and another profile (electron/launchGuard.js, TASKS.csv #1265), so, as scripts/smoke-electron.mjs does for
// Windows, the packaged resources/app.asar is rendered by the plain Electron binary (npm's `electron`), which takes those switches. The Python engine is the
// frozen one the AppImage carries: GEOSTRIX_FROZEN_SIDECAR (a development run only, electron/platformPaths.js) points main.js at it, so the app's own
// start-on-first-use path (window.desktop.ensureSidecar) is what starts it. The second mode then starts the real, installed-style program with no
// debugging switches and only proves it runs. `--no-sandbox` is the CI runner's for the AppImage and the plain npm Electron (no SUID helper, and Ubuntu 24.04 limits user
// namespaces). TASKS.csv #4092 phase 2: `--stay --sandbox /usr/bin/geostrix` starts the INSTALLED .deb with the sandbox on and checks its renderers carry a seccomp
// filter; `--record` makes the same run print what happened and exit 0 (the AppImage on 24.04, only to know what to tell users).
//
// Every check is printed PASS or FAIL and the run goes on after a failure where it can, so one CI round shows everything that is wrong. Exit 0 only when all pass.
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHmac, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, copyFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const argv = process.argv.slice(2);
const stay = argv[0] === "--stay";
if (stay) argv.shift();
// TASKS.csv #4092 phase 2 — `--stay --sandbox`: no --no-sandbox, as the installed .deb is started; the checks then also prove the sandbox is really on. `--record`: print the
// result as facts and exit 0 whatever happened (the AppImage on Ubuntu 24.04, where a failure is the expected and only wanted for the release note)
const sandboxOn = stay && argv[0] === "--sandbox";
if (sandboxOn) argv.shift();
const record = stay && argv[0] === "--record";
if (record) argv.shift();
const target = argv[0];
if (!target) { console.error("usage: node scripts/smoke-linux.mjs <linux-unpacked folder> [out folder]\n       node scripts/smoke-linux.mjs --stay [--sandbox] [--record] <AppImage or binary> [seconds] [out folder]"); process.exit(2); }
const staySeconds = stay ? Number(argv[1] || 25) : 0;
const outDir = path.resolve((stay ? argv[2] : argv[1]) || "smoke-out");
mkdirSync(outDir, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail: String(detail) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  [${detail}]` : ""}`);
  return !!ok;
}
function finish(extra = "") {
  const failed = results.filter((r) => !r.ok);
  try { writeFileSync(path.join(outDir, stay ? "stay-summary.json" : "smoke-summary.json"), JSON.stringify({ results, extra }, null, 1)); } catch (_) { /* the log is on screen */ }
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed${extra ? `. ${extra}` : ""}`);
  if (failed.length) console.log(`FAILED: ${failed.map((r) => r.name).join("; ")}${record ? " (recorded, not a failure of this run)" : ""}`);
  process.exit(failed.length && !record ? 1 : 0);
}
const killTree = (child) => { try { process.kill(-child.pid, "SIGTERM"); } catch (_) { try { child.kill("SIGTERM"); } catch (_2) { /* gone */ } } };
const killHard = (child) => { try { process.kill(-child.pid, "SIGKILL"); } catch (_) { try { child.kill("SIGKILL"); } catch (_2) { /* gone */ } } };

// ---------- mode 2: the program as installed, started with no debugging switches ----------
if (stay) {
  const exe = path.resolve(target);
  if (!existsSync(exe)) { check("the program exists", false, exe); finish(); }
  let log = "", exited = null;
  const extra = (process.env.SMOKE_EXTRA_ARGS || "").split(/\s+/).filter(Boolean); // e.g. a diagnostic run with --disable-namespace-sandbox on the command line
  const child = spawn(exe, [...(sandboxOn ? ["--disable-gpu"] : ["--no-sandbox", "--disable-gpu"]), ...extra], { stdio: ["ignore", "pipe", "pipe"], detached: true, env: { ...process.env, APPIMAGE_EXTRACT_AND_RUN: "1" } });
  child.stdout.on("data", (d) => { log += d; }); child.stderr.on("data", (d) => { log += d; });
  child.on("exit", (code, sig) => { exited = { code, sig }; });
  child.on("error", (e) => { exited = { code: -1, sig: String(e.message) }; });
  for (let i = 0; i < staySeconds && !exited; i++) await wait(1000);
  const stayed = !exited;
  check(`the program starts and stays running for ${staySeconds} s${sandboxOn ? " (sandbox on)" : ""}`, stayed, exited ? `exited early: code ${exited.code} ${exited.sig || ""}` : "");
  const fatal = log.split("\n").filter((l) => /error while loading shared libraries|cannot open shared object|FATAL:|Segmentation fault|Illegal instruction|No usable sandbox|SUID sandbox|setuid_sandbox|namespace sandbox|sandbox.*(denied|failed|not (configured|usable|supported))|Failed to launch|Trace\/breakpoint/i.test(l)).slice(0, 8);
  check(sandboxOn ? "no fatal or sandbox line in its output" : "no fatal start-up line in its output", fatal.length === 0, fatal.join(" | "));
  // TASKS.csv #4092 phase 2 — with the sandbox on, the renderer processes must really be sandboxed: Linux shows a seccomp filter (Seccomp: 2) on them and none was given --no-sandbox
  let sandboxed = [];
  if (sandboxOn && stayed) {
    let pids = [];
    try { pids = execFileSync("pgrep", ["-f", "--", "--type=renderer"], { encoding: "utf8" }).split(/\s+/).filter(Boolean); } catch (_) { /* none */ }
    for (const pid of pids) {
      try {
        const st = readFileSync(`/proc/${pid}/status`, "utf8"), cmd = readFileSync(`/proc/${pid}/cmdline`, "utf8").replace(/\0/g, " ");
        sandboxed.push({ pid, seccomp: (st.match(/^Seccomp:\s*(\d)/m) || [])[1], noNewPrivs: (st.match(/^NoNewPrivs:\s*(\d)/m) || [])[1], noSandboxFlag: /--no-sandbox/.test(cmd) });
      } catch (_) { /* gone */ }
    }
    check("its renderer processes run sandboxed (a seccomp filter, no --no-sandbox)", sandboxed.length > 0 && sandboxed.every((p) => p.seccomp === "2" && !p.noSandboxFlag), JSON.stringify(sandboxed));
  } else if (sandboxOn) check("its renderer processes run sandboxed (a seccomp filter, no --no-sandbox)", false, "the program was not running");
  writeFileSync(path.join(outDir, "stay.log"), log);
  // SIGTERM to the program's own process (what `kill <pid>` does), not to its whole group: a sandboxed program has helper processes (the zygote), and killing them in the same
  // instant made the main process end with SIGTRAP in linux-ci-5, which says nothing about how it quits when it is asked
  try { child.kill("SIGTERM"); } catch (_) { /* gone */ }
  for (let i = 0; i < 12 && stayed && !exited; i++) await wait(1000); // SIGTERM: it must quit by itself, not be killed
  if (stayed) check("it quits when asked (SIGTERM)", !!exited, exited ? `code ${exited.code} ${exited.sig || ""}` : "still running after 12 s");
  killHard(child);
  if (record) console.log(`FACT: started ${sandboxOn ? "with" : "without"} the sandbox; ${stayed ? `stayed up ${staySeconds} s` : `exited early (code ${exited?.code} ${exited?.sig || ""})`}; sandbox/fatal lines: ${fatal.length ? fatal.join(" | ") : "none"}; renderers: ${JSON.stringify(sandboxed)}`);
  finish(`output ${log.length} bytes (stay.log)`);
}

// ---------- mode 1: drive the packaged files ----------
const dir = path.resolve(target);
const asar = path.join(dir, "resources", "app.asar");
const frozen = path.join(dir, "resources", "python-sidecar", "geostrix-sidecar", process.platform === "win32" ? "geostrix-sidecar.exe" : "geostrix-sidecar"); // .exe only so the driver can be tried on a Windows PC
check("the package has app.asar", existsSync(asar), asar);
check("the package carries the frozen Python engine", existsSync(frozen), frozen);
const bin = ["geostrix", "GeoStrix"].map((n) => path.join(dir, n)).find((p) => existsSync(p));
check("the package has its program (geostrix)", !!bin, bin || `none in ${dir}: ${existsSync(dir) ? readdirSync(dir).slice(0, 20).join(" ") : "no folder"}`);
check("the package keeps its bundled samples", existsSync(path.join(dir, "resources", "sample_data", "wa_uranium", "collars.csv")));
// TASKS.csv #4092 — every file the main process loads from electron/ is in the package (see scripts/asar-contents.mjs)
{
  const { packageProblems } = await import("./asar-contents.mjs"); // lazy: it needs @electron/asar (node_modules), which the install jobs' --stay mode does not have
  const problems = existsSync(asar) ? packageProblems({ asarPath: asar, resourcesDir: path.join(dir, "resources"), repoDir: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..") }) : ["no app.asar"];
  check("the package holds every file the main process loads", problems.length === 0, problems.join("; "));
}
if (!existsSync(asar)) finish("nothing to launch");

const port = Number(process.env.SMOKE_PORT || 9341);
const profile = mkdtempSync(path.join(os.tmpdir(), "geostrix-linux-smoke-"));
const electronBin = createRequire(import.meta.url)("electron"); // the npm package exports the path of its binary
const env = { ...process.env, GEOSTRIX_FROZEN_SIDECAR: frozen };
delete env.NODE_ENV; delete env.ELECTRON_RUN_AS_NODE; // "development" would load the Vite server; run-as-node would not start the app
let appLog = "", appExit = null;
const app = spawn(electronBin, ["--no-sandbox", "--disable-gpu", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage", asar, `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`],
  { stdio: ["ignore", "pipe", "pipe"], detached: true, env });
app.stdout.on("data", (d) => { appLog += d; }); app.stderr.on("data", (d) => { appLog += d; });
app.on("exit", (code, sig) => { appExit = { code, sig }; });
const saveLogs = () => {
  try { writeFileSync(path.join(outDir, "app.log"), appLog); } catch (_) { /* no folder */ }
  try { const f = path.join(profile, "python-sidecar.log"); if (existsSync(f)) copyFileSync(f, path.join(outDir, "python-sidecar.log")); } catch (_) { /* none */ }
};
const cleanup = async () => {
  saveLogs();
  if (!appExit) { killTree(app); await wait(2000); killHard(app); }
  try { rmSync(profile, { recursive: true, force: true }); } catch (_) { /* a straggler holds it; temp */ }
};
const abort = async (why) => { check("the run completed", false, why); console.log(`--- app output (tail) ---\n${appLog.slice(-3000)}`); await cleanup(); finish(); };

// a minimal DevTools client
async function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("DevTools socket failed")); });
  let id = 0; const pending = new Map(); const handlers = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } else if (d.method) handlers.forEach((h) => h(d)); };
  // a socket that closes answers nothing more (Browser.close ends the very connection it was sent on): settle what is waiting instead of hanging the run
  ws.onclose = () => { for (const f of pending.values()) f({ error: { message: "the DevTools socket closed" } }); pending.clear(); };
  return {
    on: (h) => handlers.push(h),
    call: (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, (d) => (d.error ? rej(new Error(`${method}: ${d.error.message}`)) : res(d.result))); try { ws.send(JSON.stringify({ id: i, method, params })); } catch (e) { pending.delete(i); rej(e); } }),
    close: () => { try { ws.close(); } catch (_) { /* closed */ } },
  };
}

let page = null;
for (let i = 0; i < 90 && !page && !appExit; i++) { // a cold runner is slow to start Electron
  await wait(1000);
  try { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); page = list.find((p) => p.type === "page" && /index\.html/.test(p.url)); } catch (_) { /* not listening yet */ }
}
if (!page) await abort(appExit ? `the app exited before a page appeared (code ${appExit.code} ${appExit.sig || ""})` : "no app page appeared on the DevTools port within 90 s");

const errors = [];
const IGNORE = [/ResizeObserver loop/i, /favicon/i];
const page$ = await cdp(page.webSocketDebuggerUrl);
page$.on((d) => {
  let text = null;
  if (d.method === "Runtime.exceptionThrown") text = `exception: ${d.params.exceptionDetails?.exception?.description || d.params.exceptionDetails?.text}`;
  else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") text = `console.error: ${d.params.args.map((a) => a.value ?? a.description ?? "").join(" ")}`;
  else if (d.method === "Log.entryAdded" && d.params.entry.level === "error") text = `log ${d.params.entry.source}: ${d.params.entry.text} ${d.params.entry.url || ""}`;
  if (text && !IGNORE.some((re) => re.test(text))) errors.push(text.slice(0, 400));
});
await page$.call("Runtime.enable"); await page$.call("Log.enable");
const ev = async (expression) => { const r = await page$.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; };
const evSafe = (e) => ev(e).catch((err) => ({ __error: String(err.message || err).slice(0, 300) }));

// 1. the window loads: React mounted, the splash gone, the preload bridge there
let state = null;
for (let i = 0; i < 40; i++) {
  state = await evSafe(`(() => ({ root: document.getElementById("root")?.children.length || 0, splash: !!document.getElementById("splash"), desktop: !!window.desktop, crashed: /GeoStrix crashed|Something went wrong/i.test(document.body.innerText), text: document.body.innerText.slice(0, 160) }))()`);
  if (state && state.root > 0 && !state.splash) break;
  await wait(1000);
}
console.log("state:", JSON.stringify(state));
check("React mounted (the window is not blank)", state?.root > 0, JSON.stringify(state));
check("the splash screen went away", state && !state.splash);
check("window.desktop (the preload bridge) is there", state?.desktop);
check("no error screen", state && !state.crashed, state?.crashed ? state.text : "");

// 2. the tabs are listed, and each one opens
const labels = await evSafe(`[...document.querySelectorAll(".ge-toolbar button[data-tier]")].map((b) => b.textContent.trim())`);
check("the tabs are listed", Array.isArray(labels) && ["StrixViewer", "Maps", "Layout", "Geochem", "Geophysics"].every((l) => labels.includes(l)), JSON.stringify(labels));
for (const label of Array.isArray(labels) ? labels : []) {
  const opened = await evSafe(`(async () => { const b = [...document.querySelectorAll(".ge-toolbar button[data-tier]")].find((x) => x.textContent.trim() === ${JSON.stringify(label)}); if (!b) return "no button"; b.click(); await new Promise((r) => setTimeout(r, 900)); return b.getAttribute("aria-current") === "page" && !/GeoStrix crashed|Something went wrong/i.test(document.body.innerText) ? "ok" : "not shown: " + document.body.innerText.slice(0, 120); })()`);
  check(`the ${label} tab opens`, opened === "ok", opened === "ok" ? "" : JSON.stringify(opened));
}
await evSafe(`(() => { const b = document.querySelector(".ge-toolbar button[data-tier]"); b && b.click(); return true; })()`);

// 3. the Linux code paths of the app itself
const drives = await evSafe(`window.desktop.fsListDrives()`);
check("the Browser panel's roots: the home folder and /", drives?.ok && drives.drives.includes("/") && drives.drives.includes(os.homedir()), JSON.stringify(drives));
const sampleRoot = await evSafe(`window.desktop.sampleDataPath()`);
const sample = sampleRoot?.ok ? await evSafe(`window.desktop.fsReadFile(${JSON.stringify(path.join(sampleRoot.path, "wa_uranium", "collars.csv"))}).then((r) => r.ok ? "ok " + (r.data?.length || r.data?.byteLength || 0) : r.error)`) : "no sample folder";
check("a bundled sample file reads", /^ok [1-9]/.test(String(sample)), JSON.stringify(sample));
const addon = await evSafe(`window.desktop.addonStatus("geoml")`);
check("the geoML add-on (a Windows build) is reported not available, for the right reason", addon && addon.available === false && /not available on this operating system/.test(addon.reason || ""), JSON.stringify(addon));
const mcpStatus = await evSafe(`window.desktop.mcpStatus().then(() => "ok", (e) => String(e && e.message || e))`);
check("AI App Access starts (its protocol module and tool list load from the package)", mcpStatus === "ok", JSON.stringify(mcpStatus));
const cfg = await evSafe(`window.desktop.mcpConfig()`);
check("the AI-app entry names a program and a bridge file", cfg && typeof cfg.command === "string" && Array.isArray(cfg.args) && cfg.args.length > 0, JSON.stringify(cfg)?.slice(0, 200));

// 4. the Python engine: started by the app on first use (the frozen one), /health answers, one small job returns
const ensured = await evSafe(`window.desktop.ensureSidecar()`);
check("the app starts the Python engine on first use", ensured && !ensured.__error && ensured.running === true, JSON.stringify(ensured));
const sidePort = await evSafe(`window.desktop.getSidecarPort()`);
const token = await evSafe(`window.desktop.getSidecarToken()`);
const base = `http://127.0.0.1:${sidePort}`;
const call = async (method, p, body, headers = {}) => {
  const r = await fetch(base + p, { method, headers: { "content-type": "application/json", ...(token ? { "x-geostrix-token": token } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60000) });
  return { status: r.status, json: await r.json().catch(() => null) };
};
let health = null; const nonce = randomBytes(8).toString("hex");
const healthSeconds = Number(process.env.SMOKE_HEALTH_S || 150);
for (let i = 0; i < healthSeconds && !health && ensured?.running; i++) { // (no wait when the app could not start it) the frozen engine imports numba, SimPEG and GemPy: tens of seconds on a cold runner
  try { const r = await call("GET", `/health?nonce=${nonce}`); if (r.status === 200) health = r.json; } catch (_) { /* not listening yet */ }
  if (!health) await wait(1000);
}
check("the engine's /health answers", health?.status === "ok", health ? `api ${health.api_version}` : `no answer on ${base} in ${healthSeconds} s`);
check("its identity proof matches the app's token", health && typeof token === "string" && health.proof === createHmac("sha256", token).update(nonce).digest("hex"));
check("it reports SimPEG and the potential-field engine", health?.capabilities?.potentialFields?.available === true, JSON.stringify(health?.capabilities?.potentialFields));
let inFrozen = null; try { inFrozen = process.platform === "win32" ? "(not checked on Windows)" : execFileSync("pgrep", ["-af", frozen], { encoding: "utf8" }).trim(); } catch (_) { inFrozen = ""; }
check("the process serving it is the frozen engine from the package", inFrozen.length > 0, inFrozen.split("\n")[0].slice(0, 160));
// one small engine call: Verde's spline gridding of a 6 x 6 point plane (the same job tests/smoke_jobs.py runs)
if (health) {
  const spline = { op: "spline", x: Array.from({ length: 36 }, (_, i) => (i % 6) * 50), y: Array.from({ length: 36 }, (_, i) => Math.floor(i / 6) * 50), value: Array.from({ length: 36 }, (_, i) => (i % 6) + Math.floor(i / 6)), nx: 11, ny: 11, cell: 25, x0: 0, yTop: 250 };
  try {
    const started = await call("POST", "/v1/jobs", { jobKind: "pfields", request: spline });
    let state2 = "running"; const t0 = Date.now();
    while (started.json?.id && state2 === "running" && Date.now() - t0 < 180000) { await wait(500); state2 = (await call("GET", `/v1/jobs/${started.json.id}`)).json?.state || "?"; }
    const result = state2 === "done" ? (await call("GET", `/v1/jobs/${started.json.id}/result`)).json : null;
    check("a small engine job (spline interpolation) returns", result && result.points === 36 && result.values && result.values.length > 0, state2 === "done" ? `${result?.points} points gridded, ${result?.values?.length} characters of grid (base64)` : `job ${state2}: ${JSON.stringify(started.json)?.slice(0, 160)}`);
  } catch (e) { check("a small engine job (spline interpolation) returns", false, e.message); }
} else check("a small engine job (spline interpolation) returns", false, "no engine");

// 5. nothing logged an error
await wait(500);
check("no page error or console error", errors.length === 0, errors.slice(0, 6).join(" | "));

// 6. the app quits when asked, and takes the engine with it
let closed = false;
try { const v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); const b = await cdp(v.webSocketDebuggerUrl); await Promise.race([b.call("Browser.close").catch(() => {}), wait(5000)]); b.close(); closed = true; } catch (_) { /* below */ }
for (let i = 0; i < 20 && !appExit; i++) await wait(1000);
check("the app quits when asked", closed && !!appExit, appExit ? `code ${appExit.code} ${appExit.sig || ""}` : "still running");
let engineUp = true;
for (let i = 0; i < 15 && engineUp; i++) { try { await fetch(`${base}/health`, { signal: AbortSignal.timeout(1500) }); await wait(1000); } catch (_) { engineUp = false; } }
check("the Python engine stops with the app", !engineUp, engineUp ? "still answering on its port" : "");
page$.close();
await cleanup();
if (errors.length) console.log(`--- errors seen ---\n${errors.join("\n")}`);
console.log(`--- app output (tail) ---\n${appLog.slice(-1500)}`);
finish(`logs in ${outDir}`);
