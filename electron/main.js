const { app, BrowserWindow, ipcMain, dialog, Menu, session, shell, protocol, clipboard, safeStorage, net } = require("electron"); // session: TASKS.csv #300; shell: TASKS.csv #310; protocol: #562
// User-reported bug: "there's a bug on the app that won't let me close it. I can only close it ending
// the task" — App.jsx's beforeunload handler correctly calls e.preventDefault() when a tab has unsaved
// changes (the standard web pattern, meant to trigger a native "leave site?" confirm), but Electron
// does NOT show any dialog for that by default — unlike a real browser, a renderer calling
// preventDefault() on beforeunload just silently cancels the window close with zero UI, zero feedback,
// forever, unless the main process explicitly overrides that via webContents' "will-prevent-unload"
// event. Fixed at the source (see mainWindow.on("close", ...) below) with a real, always-visible native
// confirm dialog instead, driven by a dirty-state flag the renderer now pushes over IPC.
let rendererDirty = false;
let installing = false; // the user agreed to close for an update: the close guard lets the window go. rendererDirty and unfinished stay as the window last said, since a close can still be cancelled (#5875)
let unfinished = ""; // TASKS.csv #5875 — a half-drawn outline, in the words of its question (translated by the window); "" for none
let dirtyNames = []; // TASKS.csv #5429 — the changed projects, sent only when one of them is not the one shown: the close question names them
// TASKS.csv #3995 — the three questions the main process asks the person (install an update with unsaved work, quit without saving, close section windows with unsaved lines) are put in the
// window's in-app dialog (electron/mainAsk.js: an IPC round trip), and in the OS box only when the window cannot answer (hung, gone, no dialog host): quitting a hung app still works.
// STAY NATIVE ON PURPOSE (each says why where it is): the crashed renderer ('GeoStrix stopped': nothing in-app can draw), a network folder (\\host may be sent sign-in details), an AI app's
// request to read / change the project and its download request (security questions: an OS dialog cannot be drawn, clicked or answered by page content or a script in the renderer, which is the
// point of asking there). The 'may these sections close?' check a project load makes is in-app too since #4000 (an async invoke; it was a synchronous call that could only show an OS box).
const nativeAsk = async (win, spec) => {
  const buttons = spec.buttons.filter((b) => !b.needsWindow), at = (v) => buttons.findIndex((b) => b.value === v); // #5429 — no Save from the OS box: the window that would save cannot answer
  const r = await dialog.showMessageBox(win && !win.isDestroyed() ? win : undefined, { type: "warning", title: spec.title, message: spec.message, detail: spec.detail || undefined, noLink: true,
    buttons: buttons.map((b) => b.label), defaultId: buttons.some((b) => b.primary) ? buttons.findIndex((b) => b.primary) : Math.max(0, at(spec.cancelValue)), cancelId: Math.max(0, at(spec.cancelValue)) });
  return buttons[r.response]?.value ?? spec.cancelValue;
};
const { createAsker } = require("./mainAsk.js"); // TASKS.csv #3995 — the main process's questions in the window's own dialog, native when it cannot answer
const askRenderer = createAsker({ ipc: ipcMain, nativeAsk }); // after its require: the other order threw 'Cannot access createAsker before initialization' and the app never started
const path = require("path");
const fs = require("fs");
const dns = require("dns");
const { spawn } = require("child_process");
const { guardedFetch, validTileIndex } = require("./netGuard.js"); // TASKS.csv #350
const { goneRecord, cleanContext } = require("./crashRecord.js"); // TASKS.csv #5277 — the log line for a dead renderer
const sampleSources = require("./sampleSources.js"); // TASKS.csv #3100 — the BC samples, downloaded on request
const FEATURES = require("./features.json"); // TASKS.csv #3897 — built features that are switched off (Mine Design); the app reads the same file
// TASKS.csv #1983 — a Windows zone the bundled ICU cannot map (British Columbia's) left every time an hour behind: Node's TZ here,
// and Chromium's override on each window below
const { zoneOverride, applyToWebContents } = require("./timeZoneFix.js");
const FORCED_TIME_ZONE = zoneOverride();
if (FORCED_TIME_ZONE) process.env.TZ = FORCED_TIME_ZONE;
const { writeBeside, fileStamp, holdSessionEnd, createSeenFiles, writeFileAtomic, withFileTurn, backupBeforeOverwrite, sweepTemps, writeReplacing, recoveryCopies } = require("./fileSafety.js"); // TASKS.csv #341 (quarantine now in autosave-quarantine, #475)
const { createRecoveryIndex } = require("./recoveryIndex.js"); // TASKS.csv #5730
const { autoUpdater } = require("electron-updater");

// User-reported bug: connecting the database tool (Tools > Connect to database) to a local Postgres
// with host "localhost" failed with "connect ECONNREFUSED ::1:<port>" even though the same database
// was reachable from DBeaver/psql on the same machine. Root cause: Node 18+ (which Electron 28 bundles)
// changed how it resolves a bare hostname like "localhost" — by default it tries DNS results in
// whatever order getaddrinfo returns them, which on many Windows machines puts the IPv6 loopback (::1)
// first even though the actual Postgres server is only bound to the IPv4 loopback (127.0.0.1, the
// far more common default for a local Postgres install). pg's Client just connects to whatever address
// Node's own hostname resolution hands it, so it was trying ::1, getting refused (nothing is listening
// there), and never falling back to try 127.0.0.1 at all — same class of bug for ANY hostname with both
// an IPv6 and IPv4 record where the IPv6 route happens to be unreachable, not unique to "localhost".
// Fixed process-wide (not just for the db connector — this would have hit the SRTM tile fetch and any
// future network call the same way) via Node's own dns.setDefaultResultOrder, added in Node 17 for
// exactly this class of "IPv6 route exists in DNS but doesn't actually work" problem. "ipv4first"
// forces plain IPv4 resolution ahead of IPv6 everywhere in this process, matching what psql/DBeaver
// effectively do by default on most setups.
try { dns.setDefaultResultOrder("ipv4first"); } catch (_) { /* Node < 17 fallback: silently keep default order */ }

// TASKS.csv #1016 (security review) — an INSTALLED (packaged) GeoStrix never runs in dev mode, whatever the environment
// says: NODE_ENV=development in a user's environment used to load http://localhost:5173 with the full IPC bridge, skip
// the app:// handler and the single-instance lock, and open DevTools
const isDev = !app.isPackaged && process.env.NODE_ENV === "development";
{ // TASKS.csv #1265
  const refused = app.isPackaged ? require("./launchGuard").refusedSwitches(process.argv) : [];
  if (refused.length) { dialog.showErrorBox("GeoStrix", `GeoStrix was started with options it does not accept: ${refused.join(" ")}\n\nStart it from its normal shortcut.`); app.exit(1); }
}

let mainWindow = null;
const { maxSectionWindows, maxSectionTabs } = require("./sectionCap.js"); // TASKS.csv #1276, #1303
let pySidecar = null; // Python FastAPI sidecar process (optional — see startPythonSidecar below)
const PY_SIDECAR_PORT = 8765;
// TASKS.csv #2241 (review #2174) — a second GeoStrix on the same computer could not use the Python engine: 8765 was taken by the first one's,
// every tool failed with "Another program is using the Python engine's port" and the status bar showed the OTHER instance's engine as on.
// Each instance now starts its engine on the first free port from 8765 (8765 whenever it is free, so a single GeoStrix is unchanged) and
// tells its window which port that is (the "sidecar-port" IPC below).
let sidecarPort = PY_SIDECAR_PORT;
const { pickSidecarPort: pickFreePort } = require("./sidecarPort.js");
const { frozenSidecarPath, driveRoots, mcpConfigEntry, updateSupport } = require("./platformPaths.js"); // TASKS.csv #4092 — the Linux build's platform choices, testable on any machine
const pickSidecarPort = () => pickFreePort(PY_SIDECAR_PORT, 40);
let sidecarStarting = null; // one start at a time (the port check is asynchronous)

// ---------- TASKS.csv #345 — only the app's own pages may navigate, open windows or call IPC ----------
// Before this, nothing stopped a renderer from being navigated away from the app (a file dropped outside
// a drop zone navigated the main window to file://... with the preload, and so window.desktop, still
// attached), and no IPC handler checked WHO was calling. Any page that ended up in an app window could
// therefore read files through fs-read-file. Now: navigation off the app URL is refused in every web
// contents, every window gets the same "external links go to the OS browser" handler, and every
// ipcMain.handle / ipcMain.on handler (wrapped once, here, before any is registered) rejects a call whose
// sending frame isn't the app itself.
// TASKS.csv #562 (security) — the built app is served from app://geostrix/, a privileged custom scheme whose
// handler (registerAppProtocol) answers ONLY with files inside dist/. It used to load file://…/dist/index.html,
// and a file: origin plus the default-on grantFileProtocolExtraPrivileges fuse let any script in the window
// fetch() any local file (verified: C:\Windows\win.ini and the hosts file read from the renderer), bypassing
// #346's fs-read-file allow-list and size cap. CSP 'self' is now app://geostrix, and an app:// page cannot
// fetch file: URLs (verified in the packaged build). localStorage moved origin with it: a one-time migration carried
// it over. TASKS.csv #612 (Matt, 2026-10-22) — the grantFileProtocolExtraPrivileges fuse is now OFF (package.json
// build.electronFuses): installs have been on app:// since 0.1.4x, so a copy updated straight from a pre-#562 version
// starts with default settings (base map, saved queries, panel sizes). #3165 removed the migration (loadMainWindow).
const APP_SCHEME = "app", APP_HOST = "geostrix";
const DIST_DIR = path.normalize(path.join(__dirname, "../dist"));
protocol.registerSchemesAsPrivileged([{ scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
function isAppUrl(url) {
  try {
    const u = new URL(url);
    if (isDev) return u.origin === "http://localhost:5173";
    return u.protocol === `${APP_SCHEME}:` && u.host === APP_HOST && (u.pathname === "/index.html" || u.pathname === "/");
  } catch { return false; }
}
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".ico": "image/x-icon", ".webp": "image/webp", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".map": "application/json", ".txt": "text/plain; charset=utf-8" };
function registerAppProtocol() {
  protocol.handle(APP_SCHEME, async (req) => {
    try {
      const u = new URL(req.url);
      if (u.host !== APP_HOST) return new Response("Not found", { status: 404 });
      const rel = decodeURIComponent(u.pathname === "/" ? "/index.html" : u.pathname);
      const file = path.normalize(path.join(DIST_DIR, rel));
      if (!file.toLowerCase().startsWith(DIST_DIR.toLowerCase() + path.sep)) return new Response("Forbidden", { status: 403 }); // no ../ out of dist
      const data = await fs.promises.readFile(file);
      return new Response(data, { headers: { "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream" } });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  });
}
function isTrustedSender(e) {
  const frame = e && e.senderFrame;
  return !!frame && isAppUrl(frame.url);
}
{
  const rawHandle = ipcMain.handle.bind(ipcMain);
  ipcMain.handle = (channel, fn) => rawHandle(channel, (e, ...args) => {
    if (!isTrustedSender(e)) throw new Error(`Blocked IPC "${channel}" from an untrusted page.`);
    return fn(e, ...args);
  });
  const rawOn = ipcMain.on.bind(ipcMain);
  ipcMain.on = (channel, fn) => rawOn(channel, (e, ...args) => { if (isTrustedSender(e)) fn(e, ...args); });
}
function openExternalOnly({ url }) {
  try {
    const proto = new URL(url).protocol;
    if (proto === "https:" || proto === "http:") shell.openExternal(url);
  } catch { /* unparseable URL — ignore */ }
  return { action: "deny" };
}
app.on("web-contents-created", (_e, contents) => {
  const guard = (ev, url) => { if (!isAppUrl(url)) ev.preventDefault(); };
  contents.on("will-navigate", guard);
  contents.on("will-redirect", guard);
  contents.on("will-attach-webview", (ev) => ev.preventDefault());
  contents.setWindowOpenHandler(openExternalOnly); // the section pop-out had no handler at all
  if (FORCED_TIME_ZONE) applyToWebContents(contents, FORCED_TIME_ZONE); // #1983
});

// Optional local Python server for geoprocessing that's a better fit for Python's scientific stack
// (scipy now; GemPy later for implicit modelling, see TASKS.csv) than reimplementing in JS. The
// renderer talks to it directly over plain HTTP (fetch to 127.0.0.1, not IPC — see
// src/lib/desktop.js pythonHealth/pythonInterpolate), so this function's only job is to get a
// process running on PY_SIDECAR_PORT and clean it up on quit. Entirely best-effort: if Python isn't
// installed, or the dependencies in python-sidecar/requirements.txt aren't installed, this fails
// silently (logged, not thrown) and every feature that depends on it just reports "not available"
// via a failed health check, the same way the Postgres connector degrades when not in Electron.
// TASKS.csv #49 — bundled into packaged installers as of this pass: `npm run build:sidecar`
// (python-sidecar/build_sidecar.js) freezes the sidecar into a standalone executable via PyInstaller
// ahead of `electron-builder`, which copies it into the packaged app's resources dir (extraResources,
// see package.json's `build` config) — no separate Python/pip install needed by an end user. A DEV run
// (`npm run dev`, app.isPackaged false) still uses the from-source `python -m uvicorn` path unchanged,
// since that's the whole point of running from source — pip-installing a fresh copy of GemPy et al.
// just to iterate on this file would be backwards. If the frozen executable is somehow missing from a
// packaged build (extraResources is best-effort — see build_sidecar.js's own comment on why it isn't
// forced into every `npm run build`), this falls through to the same from-source spawn attempt, which
// will fail the same "Python not found" way it always has for someone without Python installed — no
// worse than before this pass, not a new failure mode.
// TASKS.csv #440 — no longer started at launch. It cost ~4 s of import CPU competing with first paint and
// ~280 MB of committed memory (mostly OpenBLAS thread buffers) for every user, including the many who never
// model or invert. The renderer now asks for it (the "sidecar-ensure" IPC below) the first time a feature
// actually needs Python; the call is idempotent, so a running sidecar is left alone. Returns true when this
// call spawned it (the caller then waits for /health), false when it was already running.
async function startPythonSidecar() {
  if (pySidecar) return false;
  if (sidecarStarting) return sidecarStarting;
  sidecarStarting = (async () => { sidecarPort = await pickSidecarPort(); return startPythonSidecarOn(); })();
  try { return await sidecarStarting; } finally { sidecarStarting = null; }
}
function startPythonSidecarOn() {
  if (pySidecar) return false;
  // TASKS.csv #321 — the sidecar is now a --onedir build (see python-sidecar/build_sidecar.js): its exe
  // lives in its own folder beside _internal/. TASKS.csv #4092 — the name per platform, and GEOSTRIX_FROZEN_SIDECAR (development runs only) for the Linux CI,
  // which drives the packaged app's files with the plain Electron binary (an installed copy refuses a DevTools port) and still needs the frozen engine
  const { path: frozenPath, use: useFrozen } = frozenSidecarPath({ platform: process.platform, resourcesPath: process.resourcesPath, packaged: app.isPackaged, override: process.env.GEOSTRIX_FROZEN_SIDECAR || "", exists: fs.existsSync });

  const cwd = path.join(__dirname, "../python-sidecar");
  const [cmd, args] = useFrozen
    ? [frozenPath, []]
    : [process.env.GEOSTRIX_PYTHON || (process.platform === "win32" ? "python" : "python3"),
       ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", String(sidecarPort)]]; // sidecarPort: #2241

  // TASKS.csv #314 — keep the sidecar's output in a PACKAGED build instead of discarding it.
  //
  // This was `stdio: isDev ? "inherit" : "ignore"`. In dev that inherits the terminal and you see
  // Python tracebacks; in a packaged build "ignore" threw them away entirely. So when a real user hit
  // "Sidecar returned HTTP 500", the traceback explaining it had already been discarded — there was
  // nothing to ask them for, and nothing on their machine to look at. The sidecar's own unhandled-
  // exception handler (python-sidecar/app/main.py) now puts the message in the HTTP response too, but
  // that only covers exceptions raised while handling a request: a crash during startup, a segfault
  // in a native dependency, or a numba/GemPy import failure produces output and no HTTP response at
  // all, and those are precisely the cases where a log is the only evidence that will ever exist.
  //
  // Appends rather than truncates (a crash-restart loop should leave every attempt, not just the last)
  // and lives in userData next to the autosave, so "send me your sidecar log" is a path a user can
  // actually find. Best-effort throughout: if the stream cannot be opened for any reason, fall back to
  // the old "ignore" rather than preventing the sidecar from starting over a logging problem.
  let sidecarLogFd = null;
  if (!isDev) {
    try {
      const logPath = path.join(app.getPath("userData"), "python-sidecar.log");
      sidecarLogFd = fs.openSync(logPath, "a");
      fs.writeSync(sidecarLogFd, `\n=== sidecar start ${new Date().toISOString()} (GeoStrix ${app.getVersion()}) ===\n`);
    } catch (err) {
      console.error("[python-sidecar] could not open log file, continuing without one:", err.message);
      sidecarLogFd = null;
    }
  }

  try {
    pySidecar = spawn(cmd, args, {
      cwd: useFrozen ? path.dirname(frozenPath) : cwd,
      // TASKS.csv #321 (security review) — the sidecar now runs jobs that can hold gigabytes of RAM for
      // minutes, and 127.0.0.1 is reachable from anything on this machine, including web pages open in a
      // browser. A random per-launch secret, required on every request except /health, means only this
      // app's renderer (which fetches it over IPC below) can drive it.
      env: { ...process.env, GEOSTRIX_SIDECAR_TOKEN: SIDECAR_TOKEN, GEOSTRIX_SIDECAR_PORT: String(sidecarPort) /* #2241: the frozen engine reads it */, ...blasThreadEnv() },
      // TASKS.csv #481 — the frozen sidecar is a console executable; without this Windows opened a black
      // command-prompt window beside GeoStrix whenever the engine started (user report, 2026-09-26).
      windowsHide: true,
      // dev: inherit the terminal. packaged: both streams to the log file when we have one.
      stdio: isDev ? "inherit" : (sidecarLogFd !== null ? ["ignore", sidecarLogFd, sidecarLogFd] : "ignore"),
    });
    pySidecar.on("error", (err) => {
      console.error(`[python-sidecar] failed to start (${useFrozen ? frozenPath : `${cmd} not found, or deps missing — see python-sidecar/README.md`}):`, err.message);
      pySidecar = null;
    });
    pySidecar.on("exit", (code) => {
      if (code !== null && code !== 0) console.error(`[python-sidecar] exited with code ${code}`);
      pySidecar = null;
    });
  } catch (err) {
    console.error("[python-sidecar] spawn failed:", err.message);
    pySidecar = null;
  }
  return pySidecar !== null;
}
// TASKS.csv #440 — cap numpy's BLAS/OpenMP thread pools at half the cores (max 4). Measured on the dev venv,
// idle after startup on an 8-core machine: 278 MB committed with the default 8 threads, 150 MB with 4, 85 MB
// with 2. Half the cores also leaves the UI responsive during a long solve. A value the user has already set
// in their environment wins.
function blasThreadEnv() {
  const n = String(Math.max(1, Math.min(4, Math.floor(require("os").cpus().length / 2))));
  const env = {};
  ["OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS"].forEach((k) => { if (!process.env[k]) env[k] = n; });
  return env;
}
function stopPythonSidecar() {
  if (pySidecar && !pySidecar.killed) {
    try { pySidecar.kill(); } catch (_) {}
  }
  pySidecar = null;
}

// TASKS.csv #37 — auto-update via electron-updater against the project's own public GitHub Releases
// (see package.json's `build.publish` — provider "github", now that the repo is public: a private
// repo's release assets can't be fetched anonymously, which would mean this silently working for
// nobody but the developer). Checks are opt-in-to-download, not silent: autoDownload/
// autoInstallOnAppQuit stay false so a user on a slow/metered field connection isn't surprised by an
// unannounced multi-hundred-MB download, matching this app's general "ask before acting" posture
// elsewhere (e.g. the terrain-replace confirm). Every lifecycle event is relayed to the renderer via
// the same "menu"-style webContents.send channel the rest of this file already uses for main->renderer
// pushes, so App.jsx's status bar (not this file) owns the actual UI — this file is just the
// electron-updater plumbing + a couple of ipcMain handlers for the renderer's own "download now"/
// "restart and install" buttons.
// NOTE (#36 is a separate, still-open row): installers aren't code-signed yet, so an update download
// will still show Windows SmartScreen/Mac Gatekeeper warnings same as a fresh manual install would —
// this doesn't make that worse, just doesn't fix it either.
// User report: clicking Help > Check for Updates... appeared to do nothing when already on the
// latest version (a real, confusing gap — even a "no update" result should tell the person who
// explicitly asked that the click actually did something, rather than the silent-unless-actionable
// behavior that's correct for the automatic startup check). manualCheckInFlight distinguishes the
// two triggers of the SAME autoUpdater instance/events so the renderer can show a transient
// "you're up to date" confirmation only for a check the user actually asked for, not the routine
// background one on launch.
let manualCheckInFlight = false;
// TASKS.csv #473 — the portable zip carries app-update.yml too (electron-builder writes it whenever an NSIS
// target exists), so a zip copy offered "Download / Restart & install": that ran the NSIS INSTALLER into the
// default install folder, left the zip copy on the old version (offering the update forever) and created a
// second install. A zip copy has no NSIS uninstaller beside the exe; there, updates only point to the zip.
const IS_PORTABLE = app.isPackaged && process.platform === "win32" && !fs.existsSync(path.join(path.dirname(process.execPath), "Uninstall GeoStrix.exe"));
function setupAutoUpdater() {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  const send = (event, payload) => mainWindow?.webContents.send("updater-event", { event, ...payload });
  autoUpdater.on("checking-for-update", () => send("checking", { manual: manualCheckInFlight }));
  autoUpdater.on("update-available", (info) => { send("available", { version: info.version, manual: manualCheckInFlight, portable: IS_PORTABLE }); manualCheckInFlight = false; }); // #473
  autoUpdater.on("update-not-available", () => { send("not-available", { manual: manualCheckInFlight, currentVersion: app.getVersion() }); manualCheckInFlight = false; });
  autoUpdater.on("error", (err) => { installing = false; send("error", { message: err.message, manual: manualCheckInFlight }); manualCheckInFlight = false; });
  autoUpdater.on("download-progress", (p) => send("downloading", { percent: Math.round(p.percent) }));
  autoUpdater.on("update-downloaded", (info) => send("downloaded", { version: info.version }));
}

// TASKS.csv #321 — see the spawn() env comment in startPythonSidecar.
const SIDECAR_TOKEN = require("crypto").randomBytes(32).toString("hex");
ipcMain.handle("sidecar-token", () => SIDECAR_TOKEN);
// TASKS.csv #440 — start on first use; "sidecar-running" lets the status bar say "starts when needed"
// without polling a port nobody is listening on.
ipcMain.handle("sidecar-ensure", async () => ({ spawned: await startPythonSidecar(), running: pySidecar !== null }));
ipcMain.handle("sidecar-port", () => sidecarPort); // TASKS.csv #2241
ipcMain.handle("sidecar-running", () => pySidecar !== null);

// TASKS.csv #638 — optional add-ons (electron/addons.js): the geoML predictive-modelling engine, downloaded on request,
// checksum-pinned, started on first use with its own token. Progress goes to the renderer as "addon-event".
const addons = require("./addons.js").createAddonManager({ app, net, send: (ev) => mainWindow?.webContents.send("addon-event", ev) });
const ADDON_IDS = new Set(["geoml"]);
const addonId = (id) => { if (!ADDON_IDS.has(id)) throw new Error("Unknown add-on."); return id; };
ipcMain.handle("addon-status", (_e, id) => addons.status(addonId(id)));
ipcMain.handle("addon-notices", (_e, id) => addons.notices(addonId(id))); // TASKS.csv #669
ipcMain.handle("addon-cpu-check", () => addons.cpuCheck()); // TASKS.csv #689
ipcMain.handle("addon-install", async (_e, id) => { try { return { ok: true, status: await addons.install(addonId(id)) }; } catch (err) { return { ok: false, error: err.message, cancelled: !!err.cancelled }; } });
ipcMain.handle("addon-cancel-install", (_e, id) => addons.cancelInstall(addonId(id)));
ipcMain.handle("addon-uninstall", (_e, id) => addons.uninstall(addonId(id)));
ipcMain.handle("addon-ensure", async (_e, id) => { try { return { ok: true, ...(await addons.ensure(addonId(id))) }; } catch (err) { return { ok: false, error: err.message }; } });
ipcMain.handle("addon-connection", (_e, id) => addons.connection(addonId(id)));
ipcMain.handle("addon-stop", (_e, id) => { addons.stop(addonId(id)); return true; });
app.on("will-quit", () => addons.stopAll());

ipcMain.handle("updater-check", async () => {
  if (!app.isPackaged) return { ok: false, message: "Update checks only run in a packaged build (see electron-updater's own requirement — there's no publish feed to check against in a dev run)." };
  if (!updateSupport(process.platform).checks) return { ok: false, message: updateSupport(process.platform).message }; // TASKS.csv #4092 — no Linux feed
  manualCheckInFlight = true;
  try {
    await autoUpdater.checkForUpdates();
    return { ok: true };
  } catch (err) {
    manualCheckInFlight = false;
    return { ok: false, message: err.message };
  }
});
ipcMain.handle("updater-download", async () => {
  if (IS_PORTABLE) return { ok: false, portable: true, message: "Portable copy: download the installer from GitHub Releases." }; // #473; #4099 — the zip is no longer published
  try {
    await autoUpdater.downloadUpdate();
    return { ok: true };
  } catch (err) {
    return { ok: false, message: err.message };
  }
});
// TASKS.csv #461 — quitAndInstall starts the NSIS installer FIRST, and in update mode NSIS kills every
// GeoStrix process after ~1.3 s; the window "close" guard below would show its blocking "Unsaved changes"
// dialog at that moment, and the process was killed whatever the user clicked — losing unsaved work.
// So the question is asked HERE, before anything is started, while the app is fully alive; only after an
// explicit "install without saving" (or with nothing unsaved) does the install run, with the close guard
// disarmed (installing) and the Python engine stopped first so no job is cut mid-write.
// TASKS.csv #5875 (Matt, 2026-12-27) — a half-drawn outline is in no save and marks nothing unsaved: with nothing else unsaved it is asked about by itself. -> true: it may go
const mayDropUnfinished = async () => (await askRenderer(mainWindow, { title: "Unsaved changes", message: unfinished, buttons: [{ label: "Keep editing", value: "cancel", primary: true }, { label: "Don't save", value: "discard" }], cancelValue: "cancel" })) === "discard";
ipcMain.handle("updater-install", async () => {
  if (rendererDirty && mainWindow && !mainWindow.isDestroyed()) {
    const answer = await askRenderer(mainWindow, { // #3995 — in the window's own dialog; the OS box when it cannot answer
      title: "Unsaved changes",
      message: "Save your project before installing the update.",
      detail: "Installing closes GeoStrix straight away. Unsaved changes since the last save would be lost (autosave may not have them). Save with Ctrl+S, then click \"Restart & install\" again.",
      buttons: [{ label: "Cancel — I'll save first", value: "cancel", primary: true }, { label: "Install without saving", value: "install" }], cancelValue: "cancel",
    });
    if (answer !== "install") return { ok: false, cancelled: true };
  } else if (unfinished && mainWindow && !mainWindow.isDestroyed() && !(await mayDropUnfinished())) return { ok: false, cancelled: true };
  if (mainWindow && !mainWindow.isDestroyed() && !(await mayCloseSectionsAsk(mainWindow, [...sectionTabs.keys()]))) return { ok: false, cancelled: true }; // sections' unsaved lines too: once the installer runs it is too late to ask
  installing = true; // the close guard must not re-ask while the installer is closing the app
  try { stopPythonSidecar(); } catch (_) { /* best effort */ }
  setImmediate(() => autoUpdater.quitAndInstall());
  return { ok: true };
});

// TASKS.csv #565 — a menu item that opens a FILE DIALOG in the page: delivered with a user gesture
// (executeJavaScript(…, true)), since Chromium shows a file chooser only on one; the page routes it through the same
// handler as every other menu action (App.jsx onMenu).
function sendMenuWithGesture(action) {
  const wc = mainWindow?.webContents;
  if (!wc || wc.isDestroyed()) return;
  wc.executeJavaScript(`window.dispatchEvent(new CustomEvent("geostrix-menu-gesture", { detail: ${JSON.stringify(action)} }))`, true).catch(() => {});
}
function resolveUrl(hashRoute) {
  if (isDev) return `http://localhost:5173/#${hashRoute}`;
  return `${APP_SCHEME}://${APP_HOST}/index.html#${hashRoute}`; // #562
}
// TASKS.csv #3165 — the one-time #562 file:// -> app:// localStorage migration is gone. Since #612 turned the
// grantFileProtocolExtraPrivileges fuse off, its hidden file:// reader always saw an empty store, so it moved nothing;
// it only cost every new user a hidden window and an extra page load on first launch, and on a busy machine it hung
// there (executeJavaScript with no timeout). The window loads the app straight away.
async function loadMainWindow(win) {
  if (!win.isDestroyed()) return win.loadURL(resolveUrl("/")).catch((err) => console.error("[load]", err));
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: "#0c0f14",
    // Packaged builds pick up build/icon.ico|icns via electron-builder's config (package.json), but
    // that only applies to the installed .exe/.app icon — a dev run (npm run dev, no installer) still
    // shows Electron's default icon in the taskbar/dock unless the window is told explicitly. build/
    // icon.png is the same 1024px master the installer icons were generated from.
    icon: path.join(__dirname, "../build/icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      // TASKS.csv #249 (security-specialist review) — Electron 28 already defaults sandbox to true
      // given nodeIntegration:false, so this was already the effective behavior, but pinning it
      // explicitly is a zero-risk hardening step (preload.js only uses contextBridge/ipcRenderer.
      // invoke/.on, fully sandbox-compatible) against a future Electron default change or a
      // copy-pasted webPreferences block elsewhere omitting it.
      sandbox: true,
      // TASKS.csv #747 — no spell checker: hole ids, codes and SQL are not prose, it costs per-keystroke work on a modest
      // laptop, and Electron's default would download a dictionary from Google's CDN, a connection PRIVACY.md never named.
      spellcheck: false,
    },
  });
  loadMainWindow(mainWindow); // #562 — app://
  // TASKS.csv #310 — external links (the repository / licence links on the About tab, and the
  // existing "get a Tracestrack key" link in LayerPicker) must open in the user's OWN browser, not
  // in a chromeless second Electron window. Electron's default for an unhandled window.open /
  // target="_blank" is to spawn a bare BrowserWindow with no address bar, no back button and no way
  // to tell what site you are on — which is both a bad experience and a phishing surface. Deny the
  // in-app window unconditionally and hand http/https off to the OS; anything else (file:, and any
  // other scheme a future link or a compromised page might try) is dropped silently rather than
  // passed to shell.openExternal, which on Windows would happily launch a registered handler.
  // TASKS.csv #1984 — Matt: "can we have the app start at maximized window by default?" The 1440 x 900 above is the size it
  // restores to.
  mainWindow.maximize();
  mainWindow.webContents.setWindowOpenHandler(openExternalOnly); // #345 — shared with every window
  // TASKS.csv #3992 — an AI app's calls still waiting on this window fail at once when it reloads, navigates away, dies or closes (the change lock is free again)
  const mcpLost = (why) => { try { mcpHost?.windowLost(why); } catch (_) { /* no host, or it is stopping */ } };
  mainWindow.webContents.on("did-start-navigation", (e, url, inPlace, isMain) => { if ((e?.isMainFrame ?? isMain) && !(e?.isSameDocument ?? inPlace)) mcpLost("reloaded"); });
  if (isDev) mainWindow.webContents.openDevTools({ mode: "detach" });
  // TASKS.csv #1672 (review #1645, Copley) — a renderer that dies (it ran out of memory on a log-axis bug) left a black window with no
  // word and no way back. Say so and offer a reload; the autosave (at most a minute old) offers the work back on reload.
  mainWindow.webContents.on("render-process-gone", (_e, details) => {
    if (!details || details.reason === "clean-exit") return;
    try { // TASKS.csv #5277 — kept in the crash log (the problem report includes it): why, every process's memory, and what the window held
      const os = require("os");
      appendCrashLine(goneRecord({ details, metrics: app.getAppMetrics(), ctx: rendererContext, version: app.getVersion(), sys: { freeBytes: os.freemem(), totalBytes: os.totalmem() } }));
    } catch { /* best effort */ }
    mcpLost("crashed"); // #3992
    // TASKS.csv #3995 — NATIVE ON PURPOSE: the renderer is gone, so nothing in-app can show this question
    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: "error", buttons: ["Reload", "Close GeoStrix"], defaultId: 0, cancelId: 1, title: "GeoStrix stopped",
      message: "The GeoStrix window stopped working (" + details.reason + ").",
      detail: "Reload it to carry on. Work since your last save may come back from the autosave, which is at most a minute old.",
    });
    if (choice === 0) mainWindow.webContents.reload(); else app.quit();
  });
  buildMenu();
  // See the top-of-file comment on rendererDirty for why this exists: intercepts the window close
  // (triggered by the X button, File > Exit, Cmd/Ctrl+Q, or app.quit() from anywhere) and shows a real
  // dialog when there are unsaved changes, instead of relying on beforeunload's silent-no-op-in-Electron
  // behavior. Until #3995 that dialog was showMessageBoxSync (blocking); it is asked in the window now (below), one question at a time.
  // Clicking "Quit Without Saving" clears the flag and re-issues close() — the listener lets that one through.
  // TASKS.csv #3995 — the questions are asked in the window's own dialog (askRenderer), so the close is held (preventDefault) and finished when the answers are in; one set of questions at a time,
  // and a close the person has confirmed is let through the listener when it is re-issued.
  let closeAsking = false, closeConfirmed = false;
  mainWindow.on("close", (e) => {
    if (closeConfirmed || installing) return;
    if (!rendererDirty && !unfinished && ![...sectionTabs.keys()].some((id) => sectionUnsaved.has(id))) return; // nothing to ask: it closes as it is
    e.preventDefault();
    if (closeAsking) return; // a second click on the X while the question is up
    closeAsking = true;
    (async () => {
      try {
        if (rendererDirty) {
          const answer = await askRenderer(mainWindow, {
            title: "Unsaved changes",
            ...(dirtyNames.length ? { message: "Unsaved changes in:", detail: dirtyNames.join(", ") } : { message: "This project has unsaved changes.", detail: "Autosave may not have your latest edits." }),
            ...(unfinished ? { detail: [...dirtyNames.length ? [dirtyNames.join(", ")] : [], unfinished].join("\n\n") } : {}), // #5875: one question, which names the outline too
            buttons: [{ label: "Cancel", value: "cancel" }, { label: "Quit Without Saving", value: "quit" }, { label: "Save", value: "save", primary: true, needsWindow: true }], cancelValue: "cancel",
          });
          if (answer === "save") { if (!mainWindow || mainWindow.isDestroyed() || !(await saveForClose(mainWindow))) return; }
          else if (answer !== "quit") return; // the project stays marked as unsaved: Cancel on the sections' question below keeps GeoStrix open, and the next close must ask again
        } else if (unfinished && !(await mayDropUnfinished())) return;
        if (!mainWindow || mainWindow.isDestroyed()) return;
        if (!(await mayCloseSectionsAsk(mainWindow, [...sectionTabs.keys()]))) return; // #1323 — section windows close with this one
        closeConfirmed = true;
        mainWindow.close();
      } finally { closeAsking = false; closeConfirmed = false; }
    })();
  });
  // #5328 — Windows signing out or shutting down
  mainWindow.on("query-session-end", (e) => holdSessionEnd(e, rendererDirty || !!unfinished /* #5922 */ || sectionUnsaved.size > 0, () => mainWindow?.webContents.send("session-ending")));
  mainWindow.on("closed", () => {
    mcpLost("closed"); // #3992
    mainWindow = null;
    for (const w of sectionHosts) if (!w.isDestroyed()) w.close();
  });
}

ipcMain.on("set-dirty-state", (_e, dirty, names, drawing) => { rendererDirty = !!dirty; unfinished = typeof drawing === "string" ? drawing.slice(0, 200) : ""; dirtyNames = Array.isArray(names) ? names.slice(0, 12).map((n) => String(n).slice(0, 80)) : []; });

// TASKS.csv #5429 — Save on the close question: the window saves (asking where for a new project) and says whether all of it is on disk. No time limit: a file dialog can be up.
// A window that dies or hangs meanwhile answers no, and GeoStrix stays open.
function saveForClose(win) {
  return new Promise((resolve) => {
    const wc = win.webContents;
    const done = (ok) => { ipcMain.removeListener("saved-for-close", onDone); wc.removeListener("render-process-gone", gone); wc.removeListener("unresponsive", gone); resolve(ok); };
    const onDone = (e, ok) => { if (e.sender === wc) done(ok === true); };
    const gone = () => done(false);
    ipcMain.on("saved-for-close", onDone); wc.on("render-process-gone", gone); wc.on("unresponsive", gone);
    wc.send("menu", "save-for-close");
  });
}

// ---------- TASKS.csv #598 — Help > Report a problem ----------
// No server (offline + privacy pillars): the renderer builds a zip the USER sends. These handlers give it what only
// the main process can: system facts, a capture of the window, the Python engine's log tail, a file in Downloads,
// and a mailto: with a FIXED recipient (the renderer never chooses where it goes).
// Unclean-exit detection: a marker written at launch and removed at a normal quit; still there at the next launch
// means GeoStrix did not close normally (a crash, a kill, a power cut).
const SUPPORT_EMAIL = "support@geostrix.com";
const runMarkerPath = () => path.join(app.getPath("userData"), "running.marker");
let lastExitUnclean = false;
function markRunning() {
  try { lastExitUnclean = fs.existsSync(runMarkerPath()); fs.writeFileSync(runMarkerPath(), new Date().toISOString()); } catch { /* best effort */ }
}
function clearRunningMarker() { try { fs.unlinkSync(runMarkerPath()); } catch { /* best effort */ } }
const tailOf = (file, maxBytes = 64 * 1024) => {
  try {
    const st = fs.statSync(file);
    const fd = fs.openSync(file, "r");
    const len = Math.min(st.size, maxBytes);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, st.size - len);
    fs.closeSync(fd);
    return buf.toString("utf8");
  } catch { return null; }
};
// TASKS.csv #829 — a screen crash (a React error boundary caught it) is kept on disk, so it survives "Reload app" and
// the next launch: one JSON line each in userData/screen-crashes.log, every field clipped, the file trimmed to its last
// 128 KB once it passes 256 KB. Fixed path; the renderer only supplies the text.
const crashLogPath = () => path.join(app.getPath("userData"), "screen-crashes.log");
function appendCrashLine(obj) {
  try {
    const line = JSON.stringify(obj) + "\n";
    const f = crashLogPath();
    try { if (fs.statSync(f).size > 256 * 1024) fs.writeFileSync(f, tailOf(f, 128 * 1024) || ""); } catch { /* no file yet */ }
    fs.appendFileSync(f, line);
  } catch { /* best effort: never let recording a crash cause another */ }
}
ipcMain.on("record-crash", (_e, rec) => {
  const clip = (v, n) => String(v ?? "").slice(0, n);
  appendCrashLine({ at: new Date().toISOString(), app: app.getVersion(), scope: clip(rec?.scope, 40), window: clip(rec?.window, 60), message: clip(rec?.message, 2000), stack: clip(rec?.stack, 8000) });
});
// TASKS.csv #5277 — what the window last said it was holding (tabs, triangles, JS heap: numbers only, src/lib/crashContext.js), for the line a dead renderer leaves in the log
let rendererContext = null;
ipcMain.on("crash-context", (e, c) => { if (mainWindow && e.sender === mainWindow.webContents) rendererContext = { ...cleanContext(c), at: Date.now() }; });
ipcMain.handle("problem-report-info", async () => {
  const os = require("os");
  let gpu = null;
  try { const g = await app.getGPUInfo("basic"); gpu = (g.gpuDevice || []).map((d) => `vendor ${d.vendorId?.toString(16)} device ${d.deviceId?.toString(16)}${d.active ? " (active)" : ""}`).join("; ") || null; } catch { /* not available */ }
  const { screen } = require("electron");
  const disp = screen.getPrimaryDisplay();
  return {
    app: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node,
    os: `${os.type()} ${os.release()} (${typeof os.version === "function" ? os.version() : ""}) ${os.arch()}`,
    cpu: `${os.cpus()[0]?.model || "?"} × ${os.cpus().length}`,
    memoryGB: { total: +(os.totalmem() / 1e9).toFixed(1), free: +(os.freemem() / 1e9).toFixed(1) },
    display: `${disp.size.width}×${disp.size.height} @ ${disp.scaleFactor}x`,
    gpu, packaged: app.isPackaged, lastExitUnclean,
    sidecarLogTail: tailOf(path.join(app.getPath("userData"), "python-sidecar.log")),
    crashLogTail: tailOf(crashLogPath(), 32 * 1024), // TASKS.csv #829
  };
});
ipcMain.handle("capture-window", async (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w) return null;
  const img = await w.webContents.capturePage();
  return new Uint8Array(img.toPNG());
});
ipcMain.handle("save-problem-report", (_e, { bytes, name }) => {
  const safe = String(name || "GeoStrix-report.zip").replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 120);
  if (!/\.zip$/i.test(safe)) return { ok: false, error: "A report must be a .zip file." };
  const dir = app.getPath("downloads");
  let target = path.join(dir, safe), n = 1;
  while (fs.existsSync(target)) target = path.join(dir, safe.replace(/\.zip$/i, `-${++n}.zip`));
  fs.writeFileSync(target, Buffer.from(bytes));
  shell.showItemInFolder(target);
  return { ok: true, path: target, name: path.basename(target) };
});
ipcMain.handle("email-support", (_e, { subject, body }) => {
  const q = `subject=${encodeURIComponent(String(subject || "").slice(0, 200))}&body=${encodeURIComponent(String(body || "").slice(0, 1800))}`;
  shell.openExternal(`mailto:${SUPPORT_EMAIL}?${q}`);
  return { ok: true, to: SUPPORT_EMAIL };
});
ipcMain.handle("show-report-file", (_e, { file }) => {
  const f = String(file || "");
  if (path.dirname(f) !== app.getPath("downloads") || !/\.zip$/i.test(f) || !fs.existsSync(f)) return { ok: false };
  shell.showItemInFolder(f);
  return { ok: true };
});
// TASKS.csv #622 — Electron on Windows: after a native alert() / confirm() / prompt() closes, the window is in
// front again but its page has lost focus (document.hasFocus() false, measured), so clicks no longer put the
// cursor in text boxes ("I can't click on the in-app window after using it once"). Re-activating the window
// restores it. The renderer calls this right after every such dialog (src/main.jsx).
ipcMain.on("refocus-after-dialog", (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w || w.isDestroyed()) return;
  w.blur();
  w.focus();
  e.sender.focus();
});

// ---------- cross-section pop-out window ----------
// TASKS.csv #617 — the section window's renderer (lazy SectionWindow chunk) starts listening for "section-data"
// AFTER did-finish-load, so the one push sent there could arrive before anyone listened and the window sat on
// "Waiting for section data..." forever (every time in dev; a race in packaged builds). Each window's latest
// payload is kept here and the window ASKS for it once it is listening ("get-section-data"); pushes still
// deliver later updates.
// TASKS.csv #1303 — sections are tabs in one window (src/components/SectionTabs.jsx); a tab popped out has a window of its own.
const sectionPayloads = new Map(); // section id -> latest payload
const sectionTabs = new Map(); // section id -> the BrowserWindow holding it
const sectionHosts = new Set(); // every section window, oldest first: new sections go to the first
// TASKS.csv #1323 — sections with lines not saved yet, and the question in the interface's language (the main process has no translations of its own)
const sectionUnsaved = new Set();
let sectionUnsavedText = { title: "Unsaved lines", message: "Some lines on this section have not been saved.", detail: "Save contacts keeps them. If you close now, they are lost.", close: "Close without saving", cancel: "Cancel" };
// #3995 — the same question in the window's own dialog (the section window's, or the main window's): true when these sections may close
async function mayCloseSectionsAsk(win, ids) {
  const at = ids.filter((id) => sectionUnsaved.has(id));
  if (!at.length) return true;
  const t = sectionUnsavedText;
  const answer = await askRenderer(win, { title: t.title, message: at.length > 1 ? `${t.message} (${at.length})` : t.message, detail: t.detail, buttons: [{ label: t.close, value: "close" }, { label: t.cancel, value: "cancel", primary: true }], cancelValue: "cancel" });
  if (answer !== "close") return false;
  at.forEach((id) => sectionUnsaved.delete(id));
  at.forEach((id) => mainWindow?.webContents.send("section-contacts", { id, draft: null })); // #5339 — the lines given up are not kept
  return true;
}
ipcMain.on("section-tab-unsaved", (_e, id, unsaved, text) => {
  if (unsaved) sectionUnsaved.add(id); else sectionUnsaved.delete(id);
  if (text && Object.keys(sectionUnsavedText).every((k) => typeof text[k] === "string")) sectionUnsavedText = { title: text.title, message: text.message, detail: text.detail, close: text.close, cancel: text.cancel };
});
ipcMain.handle("get-section-data", (ev) => {
  const win = BrowserWindow.fromWebContents(ev.sender);
  return [...sectionTabs].filter(([, w]) => w === win).map(([id]) => sectionPayloads.get(id));
});
// TASKS.csv #3574 (2) (Fireweed rehearsal, Macpass) — the section window opened at 1,100 x 720, where a Tom West section's labels were 5 to 6 px
// high ('Text under 7 px'); enlarged to 1,700 x 1,000 the same section read well. It opens up to 1,700 x 1,050 within 90 % of the screen's work
// area (never under 900 x 600), or at the size the last section window was left at in this session.
let lastSectionSize = null;
function sectionWindowSize() {
  if (lastSectionSize) return lastSectionSize;
  try {
    const { screen } = require("electron");
    const wa = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workAreaSize;
    return { width: Math.max(900, Math.min(1700, Math.round(wa.width * 0.9))), height: Math.max(600, Math.min(1050, Math.round(wa.height * 0.9))) };
  } catch { return { width: 1100, height: 720 }; }
}
function createSectionHost(title) {
  const win = new BrowserWindow({
    ...sectionWindowSize(), // #3574
    backgroundColor: "#0c0f14",
    title: title || "Cross-section",
    icon: path.join(__dirname, "../build/icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      // TASKS.csv #249 (security-specialist review) — Electron 28 already defaults sandbox to true
      // given nodeIntegration:false, so this was already the effective behavior, but pinning it
      // explicitly is a zero-risk hardening step (preload.js only uses contextBridge/ipcRenderer.
      // invoke/.on, fully sandbox-compatible) against a future Electron default change or a
      // copy-pasted webPreferences block elsewhere omitting it.
      sandbox: true,
      // TASKS.csv #747 — no spell checker: hole ids, codes and SQL are not prose, it costs per-keystroke work on a modest
      // laptop, and Electron's default would download a dictionary from Google's CDN, a connection PRIVACY.md never named.
      spellcheck: false,
    },
  });
  sectionHosts.add(win);
  win.on("resize", () => { if (!win.isMaximized() && !win.isMinimized() && !win.isFullScreen()) { const [width, height] = win.getSize(); lastSectionSize = { width, height }; } }); // #3574
  win.loadURL(resolveUrl("/section"));
  let sectionCloseAsking = false, sectionCloseConfirmed = false; // #3995 — asked in the section window's own dialog, so the close is held and re-issued once confirmed
  win.on("close", (e) => {
    if (sectionCloseConfirmed) return;
    const ids = [...sectionTabs].filter(([, w]) => w === win).map(([id]) => id);
    if (!ids.some((id) => sectionUnsaved.has(id))) return; // nothing to ask: it closes as it is
    e.preventDefault();
    if (sectionCloseAsking) return;
    sectionCloseAsking = true;
    mayCloseSectionsAsk(win, ids).then((ok) => { if (ok && !win.isDestroyed()) { sectionCloseConfirmed = true; win.close(); } }).finally(() => { sectionCloseAsking = false; sectionCloseConfirmed = false; }); // #1323
  });
  win.on("closed", () => {
    sectionHosts.delete(win);
    for (const [id, w] of sectionTabs) if (w === win) { sectionTabs.delete(id); sectionPayloads.delete(id); sectionUnsaved.delete(id); }
  });
  return win;
}
ipcMain.handle("section-tab-closed", (ev, id) => {
  const win = BrowserWindow.fromWebContents(ev.sender);
  if (sectionTabs.get(id) !== win) return { ok: false };
  sectionTabs.delete(id); sectionPayloads.delete(id); sectionUnsaved.delete(id); // the tab already asked
  if (![...sectionTabs.values()].includes(win)) win.close(); // its last section
  return { ok: true };
});
ipcMain.handle("section-tab-popout", (_e, payload) => {
  const id = payload?.id;
  if (!sectionTabs.has(id)) return { ok: false };
  const max = maxSectionWindows(require("os").totalmem());
  if (sectionHosts.size >= max) return { refused: true, max };
  sectionPayloads.set(id, payload);
  sectionTabs.set(id, createSectionHost(payload.title)); // the new window asks for its sections once it is listening
  return { ok: true };
});
ipcMain.handle("open-section-window", (_e, payload) => {
  // TASKS.csv — cross-section contact drawing: the caller (ViewerModule) now supplies a stable id
  // (matching the section's entry in store.sections) so contacts drawn in this pop-out can be relayed
  // back and matched to the right saved section — only fall back to generating one if the caller
  // didn't supply one (shouldn't happen anymore, but keeps this handler safe standalone).
  const id = payload?.id || `section_${Date.now()}`;

  // TASKS.csv #13 — multiple simultaneous sections already works (every id gets its own BrowserWindow
  // below, nothing closes an existing one when another section is drawn or reopened) — verified this
  // is real, not aspirational, before marking #13 done. The one real gap found while checking: REOPENING
  // the SAME section id that's already open used to always create a second window rather than reusing
  // it, silently orphaning the first — childWindows.set(id, win) just overwrote the map entry, so
  // update-section-window/section-contacts sends after that point only ever reached the newer window,
  // and the user was left looking at two windows for the same section with no way to tell they'd
  // drifted apart. Now it just focuses the existing window and re-sends fresh data instead.
  const existing = sectionTabs.get(id);
  // TASKS.csv #876 — a refresh of whatever sections are open: never opens a closed one, never takes the focus
  if (payload?.ifOpen && !existing) return { id, skipped: true };
  if (existing && payload?.refreshOnly) {
    sectionPayloads.set(id, { id, ...payload });
    existing.webContents.send("section-data", { id, ...payload });
    return { id };
  }
  const front = (w) => { if (w.isMinimized()) w.restore(); w.focus(); };
  if (existing) {
    sectionPayloads.set(id, { id, ...payload });
    existing.webContents.send("section-data", { id, ...payload });
    front(existing);
    return { id };
  }
  // TASKS.csv #1303 — a tab costs far less than the window it replaced, but its drawing and data still add up
  const maxTabs = maxSectionTabs(require("os").totalmem());
  if (sectionTabs.size >= maxTabs) return { id, refused: true, max: maxTabs };

  const host = [...sectionHosts].find((w) => !w.isDestroyed()) || createSectionHost(payload?.title);
  sectionPayloads.set(id, { id, ...payload });
  sectionTabs.set(id, host);
  if (!host.webContents.isLoading()) host.webContents.send("section-data", { id, ...payload }); // still loading: it asks when it is listening
  front(host);
  return { id };
});

// TASKS.csv #2516 (review #2486, WA lithium) — a section pop-out shows the project it was opened from: after Close project its window
// stayed live, and its Snapshot to Layout wrote the closed project's section and legend into the new project's page. The main window
// asks for every section window to close when another project is loaded (new, opened, a tab switched or closed). The close was already
// confirmed for the project, so the windows go without their own unsaved-contacts prompt (#1323).
// TASKS.csv #2620 (re-test of #2516) — closing every section window on a project load skipped the 'Unsaved lines' question (#1323): a
// drawn, unsaved contact was lost when a tab was opened or the project reprojected. The main window asks this BEFORE it replaces the
// project (synchronously, so a store action can stop): true when no section has unsaved lines or the user chose to close them anyway.
// TASKS.csv #4000 — asked in the main window's own dialog (mayCloseSectionsAsk; the OS box only when the window cannot answer), so the store actions that call it wait for the answer. One question at a
// time: a second call while one is up gets the same answer.
let sectionsMayCloseAsk = null;
ipcMain.handle("may-close-section-windows", (ev) => {
  if (!mainWindow || BrowserWindow.fromWebContents(ev.sender) !== mainWindow) return true;
  if (!sectionsMayCloseAsk) sectionsMayCloseAsk = mayCloseSectionsAsk(mainWindow, [...sectionTabs.keys()]).finally(() => { sectionsMayCloseAsk = null; });
  return sectionsMayCloseAsk;
});
ipcMain.handle("close-section-windows", (ev) => {
  if (!mainWindow || BrowserWindow.fromWebContents(ev.sender) !== mainWindow) return { ok: false };
  const hosts = [...sectionHosts].filter((w) => !w.isDestroyed());
  sectionTabs.clear(); sectionPayloads.clear(); sectionUnsaved.clear();
  hosts.forEach((w) => w.destroy());
  return { ok: true, closed: hosts.length };
});

// push updated section data to an existing pop-out (live sync from main window)
// A section pop-out window is a separate renderer with its own JS heap — it doesn't share the main
// window's React store. When the user clicks "Snapshot to Layout" in a section window, it can't call
// store.addLayoutImage() directly; instead it sends the snapshot here and we relay it to the main
// window, whose App.jsx listens via onSectionSnapshot() and forwards it into the store.
// TASKS.csv #5212 — Layout's 'Back to section': bring an open section forward, its drawing as it is
ipcMain.handle("show-section", (ev, id) => {
  const w = mainWindow && BrowserWindow.fromWebContents(ev.sender) === mainWindow ? sectionTabs.get(id) : null;
  if (!w || w.isDestroyed()) return { ok: false };
  w.webContents.send("section-show", id);
  if (w.isMinimized()) w.restore(); w.focus();
  return { ok: true };
});
ipcMain.handle("section-snapshot", (_e, payload) => {
  if (mainWindow && !mainWindow.isDestroyed()) { mainWindow.webContents.send("section-snapshot", payload); return { ok: true }; }
  return { ok: false };
});

// TASKS.csv — cross-section contact drawing: same relay pattern as section-snapshot above, for a
// pop-out's drawn contacts (interpreted lithological contacts on the 2D section) making their way back
// into the main window's store.sections. App.jsx listens via onSectionContacts().
ipcMain.handle("section-contacts", (_e, payload) => {
  if (mainWindow && !mainWindow.isDestroyed()) { mainWindow.webContents.send("section-contacts", payload); return { ok: true }; }
  return { ok: false };
});

// TASKS.csv #341 — every user-facing file write goes to a temp file first and is then renamed over the
// target, so a crash, power cut or a OneDrive sync mid-write can never leave a truncated project or
// autosave (the old fs.writeFileSync wrote straight onto the target, and a corrupt autosave was then
// silently treated as "no autosave" - losing exactly the work it existed to protect). Async, so a
// multi-MB autosave no longer blocks the main process either.

// TASKS.csv #4107 — the smoke test of the real buttons (scripts/smoke-geochem-layout.mjs): in a development run (never a packaged app) with GEOSTRIX_AUTOSAVE_DIR set, a Save / Export
// dialog is not shown: the file goes to that folder under its suggested name, as if chosen. Lets a script press Export PDF / SVG / PNG / CSV and read what was written.
const autosaveDir = () => (!app.isPackaged && process.env.GEOSTRIX_AUTOSAVE_DIR ? path.resolve(process.env.GEOSTRIX_AUTOSAVE_DIR) : null);
const pickSavePath = async (win, opts) => {
  const dir = autosaveDir();
  if (dir) { await fs.promises.mkdir(dir, { recursive: true }); return { canceled: false, filePath: path.join(dir, path.basename(String(opts.defaultPath || "file"))) }; }
  return dialog.showSaveDialog(win, opts);
};

// ---------- PDF export ----------
// printToPDF reads top / bottom / left / right (inches), not the names print() uses: left out, a 1 cm margin was filled with the window's dark
// background. For a print with no @page of its own (the section window); the Layout's @page sets its margins itself
const NO_MARGINS = { top: 0, bottom: 0, left: 0, right: 0 };
const PDF_PAGE_SIZES = new Set(["A0", "A1", "A2", "A3", "A4", "A5", "Legal", "Letter", "Tabloid"]); // TASKS.csv #398; A0-A2: #3383 (7), names printToPDF takes
ipcMain.handle("export-pdf", async (ev, { suggestedName, pageSize, landscape, preferCSSPageSize }) => {
  const win = BrowserWindow.fromWebContents(ev.sender) || mainWindow; // #474 — the calling window, not whichever has focus
  const { canceled, filePath } = await pickSavePath(win, {
    title: "Export PDF",
    defaultPath: suggestedName || "layout.pdf",
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (canceled || !filePath) return { ok: false };
  const data = await win.webContents.printToPDF({
    printBackground: true,
    landscape: landscape !== false,
    pageSize: PDF_PAGE_SIZES.has(pageSize) ? pageSize : "A4",
    ...(preferCSSPageSize ? { margins: { marginType: "none" } } : { margins: NO_MARGINS }), // the Layout call is unchanged; the section keeps its own white padding (app.css)
    // TASKS.csv #908 — the Layout print root sets every page's size with @page; without this Chromium scales the
    // document to fit ITS paper (0.3 % off on A4: a 1:5,000 plot was not 1:5,000). The section pop-out's export
    // (no @page) keeps the paper size above.
    preferCSSPageSize: !!preferCSSPageSize,
  });
  await writeFileAtomic(filePath, data); // #341
  return { ok: true, filePath };
});

// TASKS.csv #909 — the same print, handed back as bytes: the Layout renders a page to PNG from it (pdfjs in the
// renderer), so an exported image is pixel-for-pixel the printed page at the chosen resolution.
ipcMain.handle("export-pdf-data", async (ev, { preferCSSPageSize } = {}) => {
  const win = BrowserWindow.fromWebContents(ev.sender) || mainWindow;
  const data = await win.webContents.printToPDF({ printBackground: true, landscape: true, pageSize: "A4", margins: { marginType: "none" }, preferCSSPageSize: !!preferCSSPageSize });
  return { ok: true, bytes: data }; // #922 — the Buffer itself (a Uint8Array in the renderer), as fs-read-file (#346): no base64 round trip
});

// ---------- generic file save (csv / png / svg) ----------
// TASKS.csv #553 — paths the USER chose in a save / open dialog this session. Ctrl+S writes straight back to the
// project's file (save-file-to) only if its path is in here, so a renderer can never name an arbitrary file to
// overwrite; after a restart the set is empty and the renderer falls back to the dialog.
const userChosenPaths = new Set();
const pathKey = (p) => path.normalize(String(p || "")).toLowerCase();
const seenFiles = createSeenFiles(undefined, { leftOutFile: () => path.join(app.getPath("userData"), "left-out-files.json") /* #6056 */ }); // #5319 — per window: each compares a save with what it opened or wrote itself
const keptCopies = new Set(); // #6056 — made in this run: the window reads them to say which is the good one
const seenKey = (ev, filePath) => `${ev.sender.id}|${pathKey(filePath)}`;
// TASKS.csv #5730 — the chosen project files, noted beside the recovery copy and taken back when it is read: "Save over it" after a restart
const recoveryIndex = createRecoveryIndex({ file: () => path.join(app.getPath("userData"), "recovery-paths.json"), chosen: userChosenPaths, seen: seenFiles, pathKey, write: (f, text) => writeReplacing(f, text) });
async function writeChosenFile(filePath, content, encoding, project, seenAs, check, reduced = false) { // reduced (#6056): the project was read with parts left out
  // TASKS.csv #4812 — a project neither Open would read back is not written over the one on disk (bytes, not characters)
  const bytes = project && typeof content === "string" ? Buffer.byteLength(content, "utf8") : 0;
  if (bytes > MAX_OPEN_BYTES) throw Object.assign(new Error(`This project is ${Math.ceil(bytes / 1048576)} MB, more than GeoStrix opens (512 MB), so it was not saved. The file on disk is unchanged. Remove large grids, block models or surfaces, or split the project.`), { tooLarge: true });
  return withFileTurn(filePath, async () => { // #4641 — one write of a file at a time, the backup included
    // #341 — atomic write (see fileSafety.js); a project file's previous version is kept as .bak
    // TASKS.csv #6003 — writeFileAtomic asks for `ready` when the new copy is whole on the disk: the check and the backup used to come before it was written, and what another program wrote
    // meanwhile was in neither file. Here the file is compared with what this window knows, copied to the .bak, and must then still have the same times and size, else once more. A save that
    // does not ask (Overwrite, Save As) takes the newer version as its .bak. What is left is the moment between the last look and the rename: Windows has no call that does both
    let backup, seen, kept, keptBackup, before = null; // before (#6058): the file's last version, as just copied; null: no file
    const look = () => fs.promises.stat(filePath).then((s) => [s.mtimeMs, s.ctimeMs, s.size, s.ino].join(), () => null);
    const ready = async () => {
      for (let i = 0; ; i++) {
        const now = await look(), enough = i > 4; // a file touched again and again
        if (now === seen) return before;
        // #5319 — inside the file's turn, so our own writes are never taken for someone else's
        if (check && await seenFiles.changed(seenAs, filePath)) throw Object.assign(new Error("This file was changed elsewhere."), { changed: true });
        let copied; // #4644 — no backup of a project, no write
        const whole = !!check && seenFiles.known(seenAs), still = async () => enough || await look() === now; // whole: #5631 — just found to be what was read or written
        const keep = !!project && (reduced || await seenFiles.wasLeftOut(filePath)); // #6056
        before = null;
        try { copied = await backupBeforeOverwrite(filePath, { project, whole, still, keep, copied: (p, b) => { before = p; keptBackup = b; } }); } catch (err) { throw Object.assign(err, { backupFailed: true }); }
        if (keep && copied) kept = copied;
        if (copied === undefined) continue;
        backup = copied; seen = now;
        if (enough) return before;
      }
    };
    const write = (data, enc) => writeFileAtomic(filePath, data, enc, undefined, { ready: async () => { const p = await ready(); return project ? p : undefined; } }); // #6058
    if (project && typeof content === "string") content = Buffer.from(content, "utf8"); // #5319 — the bytes written are the bytes remembered
    // TASKS.csv #1040 — binary exports arrive as bytes (a Uint8Array / ArrayBuffer, structured-cloned over IPC), not base64
    if (ArrayBuffer.isView(content)) await write(Buffer.from(content.buffer, content.byteOffset, content.byteLength));
    else if (content instanceof ArrayBuffer) await write(Buffer.from(content));
    else if (encoding === "base64") await write(Buffer.from(content, "base64"));
    else await write(content, "utf8");
    if (project && ArrayBuffer.isView(content)) await seenFiles.note(seenAs, filePath, content);
    if (!kept) return { backup };
    for (const p of [kept, keptBackup]) if (p) keptCopies.add(p);
    return { backup, kept, ...(keptBackup ? { keptBackup } : {}) };
  });
}
const MAX_OPEN_BYTES = 512 * 1024 * 1024;
ipcMain.handle("save-file-to", async (ev, { filePath, content, encoding, project, overwrite }) => {
  if (!filePath || !userChosenPaths.has(pathKey(filePath))) return { ok: false, notAllowed: true, error: "Choose where to save first." };
  try {
    return { ok: true, filePath, ...await writeChosenFile(filePath, content, encoding, project, seenKey(ev, filePath), project && !overwrite) };
  } catch (err) {
    if (err?.changed) return { ok: false, changed: true, filePath };
    if (err?.backupFailed) return { ok: false, backupFailed: true, filePath, error: err.message };
    if (err?.tooLarge) return { ok: false, tooLarge: true, filePath, error: err.message };
    if (err?.keptAt) return { ok: false, filePath, error: err.reason, keptAt: err.keptAt, ...(err.cut ? { cut: err.cut } : {}) }; // #6058
    throw err;
  }
});
// TASKS.csv #4643 — a project Save As never lands on a file another tab holds (`avoid`), nor on one this process is writing for another save
const newProjectWrites = new Set();
ipcMain.handle("save-file", async (ev, { suggestedName, filters, content, encoding, project, avoid, beside, reduced }) => { // beside: { end, content }, #6028; reduced: #6056
  const win = BrowserWindow.fromWebContents(ev.sender) || mainWindow; // #474 — the calling window, not whichever has focus
  const { canceled, filePath } = await pickSavePath(win, {
    title: L("Save"), // #1119
    defaultPath: suggestedName,
    filters: filters || [{ name: L("All Files"), extensions: ["*"] }],
  });
  if (canceled || !filePath) return { ok: false };
  if (avoid?.some((p) => pathKey(p) === pathKey(filePath))) return { ok: false, inUse: true, filePath };
  if (project && newProjectWrites.has(pathKey(filePath))) return { ok: false, inUse: true, filePath };
  userChosenPaths.add(pathKey(filePath)); // #553
  // TASKS.csv #1042 — a locked target (open in Excel, a viewer, OneDrive) answered with a rejected promise most callers
  // never saw, and left the complete temp copy beside the user's file. Now a plain { ok: false, error }; for an export
  // the temp copy is removed (a project keeps it, #469, and the message says where).
  if (project) newProjectWrites.add(pathKey(filePath));
  try {
    const done = await writeChosenFile(filePath, content, encoding, project, seenKey(ev, filePath), false, reduced);
    return { ok: true, filePath, ...done, ...(beside ? await writeBeside(filePath, beside) : {}) };
  } catch (err) {
    if (err?.backupFailed) return { ok: false, backupFailed: true, filePath, error: err.message };
    if (err?.tooLarge) return { ok: false, tooLarge: true, filePath, error: err.message };
    const isProject = !!project || /\.geostrix(\.json)?$/i.test(filePath); // #4644: older names too
    if (err?.keptAt && !isProject) await fs.promises.unlink(err.keptAt).catch(() => {});
    const locked = ["EBUSY", "EPERM", "EACCES"].includes(err?.code);
    return { ok: false, filePath, code: err?.code, error: locked ? `${path.basename(filePath)} is open or locked in another program (Excel, a viewer, OneDrive). Close it, or save under another name.` : (err?.reason || err?.message || String(err)), ...(isProject && err?.keptAt ? { keptAt: err.keptAt, ...(err.cut ? { cut: err.cut } : {}) } : {}) }; // #6058
  }
  finally { newProjectWrites.delete(pathKey(filePath)); }
});

// ---------- open file (for importers that want a native dialog) ----------
ipcMain.handle("open-file", async (ev, { filters, defaultPath }) => { // defaultPath: #5404, the file the dialog starts on; the person still opens it
  const win = BrowserWindow.fromWebContents(ev.sender) || mainWindow; // #474 — the calling window, not whichever has focus
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    properties: ["openFile"],
    filters: filters || [{ name: "CSV", extensions: ["csv"] }],
    defaultPath: typeof defaultPath === "string" ? defaultPath : undefined,
  });
  if (canceled || !filePaths.length) return { ok: false };
  // TASKS.csv #475 — non-blocking read, with a size cap: a multi-GB file read synchronously froze every window
  // and could exhaust memory (the renderer then parses it again).
  const { size } = await fs.promises.stat(filePaths[0]);
  if (size > MAX_OPEN_BYTES) return { ok: false, error: `That file is ${Math.round(size / 1048576)} MB — larger than GeoStrix opens (512 MB).` };
  const stamp = await fs.promises.stat(filePaths[0]), bytes = await fs.promises.readFile(filePaths[0]);
  const content = bytes.toString("utf8");
  const version = seenFiles.hold(seenKey(ev, filePaths[0]), filePaths[0], bytes, stamp); // #5319, #6002
  userChosenPaths.add(pathKey(filePaths[0])); // #553 — an opened project can be saved back in place
  return { ok: true, filePath: filePaths[0], content, name: path.basename(filePaths[0]), version };
});
// TASKS.csv #6002 — a tab now holds what was read: from here on its saves compare with that version
ipcMain.handle("project-taken", (ev, version, leftOut) => seenFiles.take(version, `${ev.sender.id}|`, !!leftOut)); // leftOut: #6056

// ---------- survey folder watch (TASKS.csv #5232 phase 5) ----------
// One folder at a time, read-only (electron/folderWatch.js). The folder is either picked here in a native dialog, or a folder the project remembers that the person confirms in a native
// question naming it (a page cannot start a watch on a path of its own choosing). Same refusals as the Browser panel: \\?\ paths, GeoStrix's and other programs' settings folders, and a
// network share not yet approved. A file that is ready goes to the window that started the watch; nothing is ever written to the folder.
const { createFolderWatch } = require("./folderWatch.js");
let surveyWatch = null, surveyWatchSender = null;
async function watchRefusal(dir) {
  if (!dir || typeof dir !== "string") return "No folder.";
  if (isNamespacedPath(dir)) return "GeoStrix does not open \\\\?\\ or \\\\.\\ paths: use the drive letter or \\\\server\\share.";
  if (await inProtectedFolder(dir)) return "This folder holds GeoStrix's or other programs' settings and cannot be watched.";
  if (!(await allowNetworkPath(dir))) return "Network location not opened.";
  return "";
}
function stopSurveyWatch() { if (surveyWatch) { surveyWatch.stop(); surveyWatch = null; } surveyWatchSender = null; }
async function startSurveyWatch(ev, dir) {
  stopSurveyWatch();
  const sender = ev.sender;
  const send = (ch, d) => { if (!sender.isDestroyed()) sender.send(ch, d); };
  const w = createFolderWatch({ dir, onFile: (f) => send("watch-file", { name: f.name, size: f.size, mtimeMs: f.mtimeMs, data: f.data }), onState: (st) => send("watch-state", { name: path.basename(dir), running: st.running, problem: st.problem || null, file: st.name || null, error: st.error || null }) });
  const r = await w.start();
  if (!r.ok) return r;
  surveyWatch = w; surveyWatchSender = sender;
  sender.once("destroyed", () => { if (surveyWatchSender === sender) stopSurveyWatch(); });
  return { ok: true, dir, name: path.basename(dir) };
}
ipcMain.handle("watch-choose", async (ev) => {
  const win = BrowserWindow.fromWebContents(ev.sender) || mainWindow;
  const { canceled, filePaths } = await dialog.showOpenDialog(win, { properties: ["openDirectory"], title: "Folder to watch for survey files" });
  if (canceled || !filePaths.length) return { ok: false };
  const why = await watchRefusal(filePaths[0]);
  return why ? { ok: false, error: why } : startSurveyWatch(ev, filePaths[0]);
});
ipcMain.handle("watch-resume", async (ev, { dir } = {}) => {
  const why = await watchRefusal(dir);
  if (why) return { ok: false, error: why };
  const win = BrowserWindow.fromWebContents(ev.sender) || mainWindow;
  const answer = await askRenderer(win, { title: "Watch a folder", message: `Watch ${dir} for new survey files?`, detail: "GeoStrix only reads from the folder. It never changes or removes anything in it.", buttons: [{ label: "Cancel", value: "cancel" }, { label: "Watch", value: "watch", primary: true }], cancelValue: "cancel" }); // #3995 — in the window's own dialog
  return answer === "watch" ? startSurveyWatch(ev, dir) : { ok: false };
});
ipcMain.handle("watch-stop", () => { stopSurveyWatch(); return { ok: true }; });
app.on("before-quit", stopSurveyWatch);

// ---------- autosave / crash recovery (TASKS.csv #33) ----------
// A silent (no save-dialog) write of the full project payload to a fixed path in Electron's userData
// dir, refreshed periodically by store.jsx while the user works. Deliberately separate from the
// user's own "Save" (save-file above, which always prompts for a path) — this is a safety net for
// "the app crashed / the machine lost power before I hit Save", not a substitute for it, so it's
// never presented to the user as a real save and gets cleared once a real save (or an explicit
// discard) happens.
// TASKS.csv #186 — project file format renamed from .geox(.json) to .geostrix(.json). The autosave
// file follows the same rename. OLD_AUTOSAVE_PATH is kept only as a one-time fallback so a crash-
// recovery snapshot written by a pre-rename build isn't silently orphaned on the first run after
// upgrading — autosave-read falls back to it if the new path doesn't exist yet, and every write goes
// straight to the new path (nothing ever writes the old path again).
const AUTOSAVE_PATH = () => path.join(app.getPath("userData"), "autosave.geostrix.json");
const OLD_AUTOSAVE_PATH = () => path.join(app.getPath("userData"), "autosave.geox.json");
// TASKS.csv #1975 — the autosave in parts: the renderer sends only the top-level fields whose JSON changed since its last write; the
// others are kept here, so a 54 MB project is not copied across the process boundary (nor assembled on the UI thread) every minute.
// `order` is every key of the file in order; a key this process does not hold yet comes back as `missing` (the renderer then sends all).
const autosaveParts = new Map();
const autosaveTurn = (fn) => withFileTurn(AUTOSAVE_PATH(), fn); // TASKS.csv #4641 — so a clear cannot be overtaken by a write asked before it
ipcMain.handle("autosave-write-parts", async (ev, { order, changed, reset } = {}) => {
  try {
    if (!Array.isArray(order) || !order.every((k) => typeof k === "string") || (changed && typeof changed !== "object")) return { ok: false, error: "bad autosave parts" };
    if (reset) autosaveParts.clear();
    for (const [k, v] of Object.entries(changed || {})) { if (typeof v !== "string") return { ok: false, error: "bad autosave part" }; autosaveParts.set(k, v); }
    const missing = order.filter((k) => !autosaveParts.has(k));
    if (missing.length) return { ok: false, missing };
    const keep = new Set(order);
    for (const k of [...autosaveParts.keys()]) if (!keep.has(k)) autosaveParts.delete(k);
    const text = `{${order.map((k) => `${JSON.stringify(k)}:${autosaveParts.get(k)}`).join(",")}}`; // built now: a later call may change the parts
    await autosaveTurn(() => writeReplacing(AUTOSAVE_PATH(), text)); // #4751
    await recoveryIndex.record(ev.sender.id).catch(() => {}); // #5730 — never fails the autosave
    return { ok: true };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle("autosave-write", async (ev, { content }) => {
  try { await autosaveTurn(() => writeReplacing(AUTOSAVE_PATH(), content)); await recoveryIndex.record(ev.sender.id).catch(() => {}); return { ok: true }; } // #341; #5730
  catch (err) { return { ok: false, error: err.message }; }
});
// TASKS.csv #5545 — n: which of the recovery copies, newest first. `from` names a temp copy (absent for the autosave itself), `more`: there is another to try
ipcMain.handle("autosave-read", async (ev, { n = 0 } = {}) => {
  let copies = [];
  try {
    copies = await recoveryCopies(AUTOSAVE_PATH(), OLD_AUTOSAVE_PATH());
    const p = copies[n];
    if (!p) return { ok: false };
    const which = { ...(/\.tmp$/.test(p) ? { from: path.basename(p) } : {}), more: n + 1 < copies.length };
    // TASKS.csv #475 — read without blocking and WITHOUT parsing here: a 200 MB autosave used to be parsed in
    // the main process (freezing every window at launch) and then parsed again by the renderer. The renderer
    // parses once; if that fails it calls autosave-quarantine (below), which moves the file aside (#341).
    const [content, stat] = await Promise.all([fs.promises.readFile(p, "utf8"), fs.promises.stat(p)]);
    await recoveryIndex.restore(ev.sender.id, content).catch(() => {}); // #5730
    return { ok: true, content, mtime: stat.mtimeMs, ...which };
  } catch (err) { return { ok: false, error: err.message, more: n + 1 < copies.length }; }
});
// TASKS.csv #5404 — when project files were last written, for the recovery offer: times only. A network path is not asked (a share that is away would hold the offer up, and reaching one is asked first),
// and a slow disk gets 2 s: with no answer the offer reads as before.
ipcMain.handle("project-file-times", (_e, files) => Promise.all((Array.isArray(files) ? files.slice(0, 20) : []).map((f) => {
  const p = String(f);
  if (!/\.(json|geostrix)$/i.test(p) || !path.isAbsolute(p) || /^[\\/]{2}/.test(p)) return null;
  const late = new Promise((ok) => setTimeout(() => ok(null), 2000));
  return Promise.race([fs.promises.stat(p).then((s) => (s.isFile() ? s.mtimeMs : null), () => null), late]);
})));
// TASKS.csv #475 / #341 — the renderer found the autosave unreadable: move it aside (never overwrite it), say where.
ipcMain.handle("autosave-quarantine", async (_e, { keep, from } = {}) => { // keep: #4645, a copy goes aside and the autosave stays; from: the temp copy that was read (#5545)
  try {
    const p = from ? (await recoveryCopies(AUTOSAVE_PATH(), OLD_AUTOSAVE_PATH())).find((f) => path.basename(f) === from)
      : fs.existsSync(AUTOSAVE_PATH()) ? AUTOSAVE_PATH() : (fs.existsSync(OLD_AUTOSAVE_PATH()) ? OLD_AUTOSAVE_PATH() : null);
    if (!p) return { ok: false };
    const stamp = fileStamp(); // #5871
    const dest = path.join(path.dirname(p), `${path.basename(p).replace(/\.json(\..*\.tmp)?$/i, "")}.unreadable-${stamp}.json`);
    await autosaveTurn(() => (keep ? fs.promises.copyFile(p, dest) : fs.promises.rename(p, dest)));
    return { ok: true, unreadable: dest };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle("autosave-clear", async () => {
  autosaveParts.clear(); // #1975
  try {
    await autosaveTurn(async () => {
      if (fs.existsSync(AUTOSAVE_PATH())) fs.unlinkSync(AUTOSAVE_PATH());
      if (fs.existsSync(OLD_AUTOSAVE_PATH())) fs.unlinkSync(OLD_AUTOSAVE_PATH());
      await sweepTemps(AUTOSAVE_PATH()); // #4751 — a failed write's copy goes with the autosave
      await recoveryIndex.clear(); // #5730
    });
    return { ok: true };
  } catch (err) { return { ok: false, error: err.message }; }
});

// ---------- database connector (Postgres/MySQL — DBeaver-managed company databases) ----------
// Each call opens a short-lived client rather than a pool; this is an exploration tool making
// occasional pulls, not a high-throughput backend, so simplicity/robustness wins over pooling.
//
// TASKS.csv #177 — user request: "we will have to build a way to connect to a dbeaver database. some
// companies use it and they have views ready and all." DBeaver itself is a universal GUI client, not
// an engine — it connects to whatever a company actually runs. This was Postgres-only; MySQL/MariaDB
// added first (Matt confirmed it as the priority engine over SQL Server/Oracle/SQLite — Oracle in
// particular needs Instant Client binaries bundled, a real packaging complication for an Electron app,
// so deliberately not attempted speculatively). makeDbClient() below normalizes both drivers' very
// different native shapes (pg's `client.query()` resolves `{rows, fields:[{name}]}`; mysql2's
// `conn.query()` resolves a `[rows, fieldsMeta]` tuple) into one common `{query, end, raw}` shape, so
// every handler below reads config.engine ("postgres" | "mysql", default "postgres" for old saved
// connection profiles with no engine field at all) exactly once, at client-creation time, instead of
// branching on engine inside every single handler.

// User-reported bug: "connect ECONNREFUSED ::1:54380" against a real Postgres (reachable fine from
// DBeaver/psql on the same machine). The dns.setDefaultResultOrder("ipv4first") fix above this section
// should prevent the ::1-vs-127.0.0.1 mismatch from recurring, but this still adds a plain-language
// hint on top of the raw pg error for ECONNREFUSED/ETIMEDOUT/ENOTFOUND specifically — these three cover
// the overwhelming majority of "can't connect" reports, and the raw Node error message alone (no
// context) is the kind of thing a non-Node-developer geologist has no way to act on. Always keeps the
// original err.message too, never replaces it — the hint is additive, not a guess presented as fact.
// TASKS.csv #4318 — a MySQL or Postgres connection to port 1433 (SQL Server's) waits for a greeting SQL Server never sends: it times out or is reset,
// and the generic hint blames the firewall. Said once, after whichever message the error gets.
function friendlyDbError(err, config) { return friendlyDbErrorText(err, config) + require("./dbConfig.js").sqlServerPortHint(config); } // #4318: required here, the destructure below comes later (mainLoadOrder3995)
function friendlyDbErrorText(err, config) {
  // TASKS.csv #621 — "localhost" tries IPv6 and IPv4; when both fail Node throws an AggregateError whose own
  // message is empty, so the user saw just "AggregateError". Use the inner errors' codes / messages.
  const inner = Array.isArray(err?.errors) && err.errors.length ? err.errors : null;
  const raw = inner ? inner.map((e) => e.message || e.code || String(e)).filter((m, i, a) => a.indexOf(m) === i).join("; ") : (err.message || String(err));
  if (config.engine === "mssql") { // TASKS.csv #4318 — err.code: the SqlException number from electron/mssqlWorker.cs
    const n = Number(err?.code);
    if (err?.detail) console.warn("[SQL Server]", err.code, err.detail); // a policy stopped the worker (mssqlClient.js BLOCKED): the dialog has its one line
    if (n === 18456) return config.auth === "sql" ? `${raw} — the server rejected this SQL login and password.` : `${raw} — the server does not let this Windows account in: ask the database administrator for access (as for acQuire).`;
    if (n === 4060) return `${raw} — database "${config.database}" doesn't exist there, or this login can't open it.`;
    if ([-1, 2, 26, 40, 52, 53, 258].includes(n)) return `${raw} — check the server name (server\\instance, as in the ODBC data source), that SQL Server is running, and the network or VPN.`;
    return raw;
  }
  if (/ECONNREFUSED/.test(raw)) {
    const engineLabel = config.engine === "mysql" ? "MySQL/MariaDB" : "Postgres";
    return `${raw} — nothing is accepting connections at ${config.host}:${config.port}. Double check the host/port match what DBeaver uses for this same connection, and that ${engineLabel} is actually running and reachable from this machine (a local firewall or VPN can block this even when DBeaver on the same network works).`;
  }
  if (/ETIMEDOUT/.test(raw)) {
    return `${raw} — the connection attempt to ${config.host}:${config.port} timed out. Usually means a firewall/VPN is silently dropping the connection rather than refusing it outright, or the host isn't reachable from this network at all.`;
  }
  if (/ENOTFOUND/.test(raw)) {
    return `${raw} — "${config.host}" doesn't resolve to anything. Check for a typo, or that this machine's DNS/hosts file actually knows that hostname (a VPN-only internal hostname often only resolves while connected to that VPN).`;
  }
  if (/password authentication failed|28P01|ER_ACCESS_DENIED_ERROR|Access denied for user/.test(raw)) {
    return `${raw} — connected to the server fine, but the username/password was rejected. Double check both against the same credentials DBeaver uses for this connection.`;
  }
  // TASKS.csv #621 (Matt, treaty_creek via Conntiki) — the server only lets this address in over SSL
  if (/no pg_hba\.conf entry/.test(raw) && /no encryption/.test(raw)) {
    return `${raw} — the server only accepts ENCRYPTED connections from this computer. Tick "Use SSL"; if it then complains about the certificate (common through a tunnel to localhost, or with a self-signed certificate), also tick "Trust a self-signed / unverified certificate".`;
  }
  if (/no pg_hba\.conf entry/.test(raw)) {
    return `${raw} — the server's access rules (pg_hba.conf) don't allow this user / database from this computer's address. Ask the database administrator to allow it, or check the user and database names against DBeaver's.`;
  }
  if (/ER_BAD_DB_ERROR|Unknown database/.test(raw)) {
    return `${raw} — connected to the server, but database "${config.database}" doesn't exist there (or this user can't see it). Check the database name against what DBeaver uses for this connection.`;
  }
  return raw;
}

// SRTM auto-fetch (TASKS.csv — "fetch SRTM directly instead of manual USGS download+import").
// Proxied through the main process rather than fetched directly from the renderer for two reasons:
// (1) sidesteps any browser CORS policy question entirely — Node's fetch here isn't subject to it —
// so this works the same regardless of how the AWS bucket's CORS is configured; (2) keeps the
// renderer's network surface narrow (a dedicated {z,x,y} tile channel, not a generic "fetch any URL"
// IPC hole an untrusted renderer-side bug could be tricked into misusing).
//
// Source: AWS's public "Terrain Tiles" Open Data bucket (registry.opendata.aws/terrain-tiles),
// Terrarium-encoded elevation PNGs blending SRTM with other open DEMs for full coverage — public,
// no API key, no account. Not literally usgs.gov (their EarthExplorer/M2M API requires a personal
// login, which doesn't fit a zero-config open-source desktop app — see src/lib/srtmFetch.js's header
// comment for the full reasoning), but the same SRTM-heritage public elevation data.
// TASKS.csv #3963 — a download the renderer can stop: its request carries an id (reqId), and "net-abort" with that id aborts the guardedFetch (its
// signal), so a job cancelled by its project's close stops its network reads instead of finishing a download nobody will use. The answer then says
// cancelled: true. No id: as before.
const netAborts = new Map();
async function netFetch(reqId, url, opts = {}) {
  const ctrl = typeof reqId === "string" && reqId.length > 0 && reqId.length <= 64 ? new AbortController() : null;
  if (ctrl) netAborts.set(reqId, ctrl);
  try { return await guardedFetch(url, { ...opts, ...(ctrl ? { signal: ctrl.signal } : {}) }); } finally { if (ctrl && netAborts.get(reqId) === ctrl) netAborts.delete(reqId); }
}
ipcMain.on("net-abort", (_e, reqId) => { try { netAborts.get(String(reqId))?.abort(); } catch (_) { /* gone already */ } });
const notOk = (res, extra = {}) => ({ ok: false, status: res.status, message: res.message, ...(res.cancelled ? { cancelled: true } : {}), ...extra });

ipcMain.handle("fetch-srtm-tile", async (_e, { z, x, y, reqId } = {}) => {
  // TASKS.csv #350 — z/x/y were interpolated into the URL unchecked; now integers in the slippy-map range,
  // with a timeout and a size cap (a Terrarium tile is ~100 KB).
  if (!validTileIndex(z, x, y)) return { ok: false, status: 0, message: "Invalid elevation tile index." };
  const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
  const res = await netFetch(reqId, url, { timeoutMs: 30000, maxBytes: 5 * 1024 * 1024 });
  if (!res.ok) return notOk(res, { message: res.message || `Tile fetch failed (HTTP ${res.status}) for z${z}/${x}/${y}.` });
  return { ok: true, base64: res.buffer.toString("base64") };
});

// TASKS.csv #127 — generic WMS/WMTS/WFS layer consumption. A user-supplied government/company OGC
// service URL (GetCapabilities/GetMap/GetFeature), unlike fetch-srtm-tile above which always hits one
// fixed, known-CORS-friendly bucket. Most government WMS/WFS servers do NOT set permissive CORS
// headers for arbitrary origins, so a direct renderer-side fetch() would fail even though the exact
// same URL loads fine as an <img src> (image display isn't CORS-gated the way reading response bytes
// is) — same reasoning as the SRTM proxy, generalized to any URL instead of one hardcoded source.
// Returns base64 always (works for both binary GetMap images and text XML/GeoJSON responses — the
// renderer decides how to decode based on what it asked for) plus contentType so the renderer can
// build a correct data: URL for an image without having to guess the format.
// TASKS.csv #249 (security-specialist review) — fetch-web-layer previously fetched whatever URL
// string the renderer handed it with no scheme/host validation, an SSRF-adjacent gap in the main
// process (not sandboxed). Traced whether a malicious IMPORTED PROJECT FILE could smuggle a URL into
// this fetch automatically — confirmed it can't (AddWebLayerModal.jsx always requires the user to
// manually paste a URL, nothing in a saved project auto-triggers this), so real-world severity is low
// (requires the user to be talked into pasting a malicious URL themselves), but it's a one-line guard
// worth having regardless. Blocks non-http(s) schemes and the obvious loopback/link-local/private-IP
// ranges — not a DNS-rebinding-proof allowlist, just closing the direct cases a user-pasted URL could
// plausibly hit (e.g. a cloud metadata endpoint or another local service).
// TASKS.csv #350 — the hostname-pattern check (isBlockedWebLayerHost) is replaced by electron/netGuard.js:
// every hop resolved and range-checked, redirects followed manually, timeout, byte cap.
ipcMain.handle("fetch-web-layer", async (_e, { url, reqId } = {}) => {
  const res = await netFetch(reqId, String(url || ""), { timeoutMs: 60000, maxBytes: 64 * 1024 * 1024 });
  if (res.message) return notOk(res);
  if (!res.ok) {
    // Servers often return a 200 with an XML ServiceExceptionReport instead of a real HTTP error —
    // that's handled renderer-side by inspecting the body — but a genuine non-2xx still deserves
    // its own message rather than being decoded as if it were valid content.
    const bodyText = /xml|text/.test(res.contentType) ? res.buffer.toString("utf8") : "";
    return { ok: false, status: res.status, message: `Request failed (HTTP ${res.status})${bodyText ? `: ${bodyText.slice(0, 300)}` : "."}` };
  }
  return { ok: true, status: res.status, contentType: res.contentType, base64: res.buffer.toString("base64") };
});

// TASKS.csv #784 — satellite imagery for spectral indices, read in pieces: a STAC catalogue search (JSON POST) or one
// byte range of a cloud-optimised GeoTIFF. Only these HTTPS hosts (no general proxy), the #350 address checks on every
// hop, 64 MB a response, 60 s. Earth Search + sentinel-cogs: Copernicus Sentinel-2 on AWS Open Data (no account);
// Planetary Computer + its ASTER blob store: ASTER L1T (anonymous read token from the Planetary Computer itself).
// TASKS.csv #814 — and copernicus-dem-30m: the Copernicus GLO-30 elevation model (a terrain source, and the cross-check of
// isolated cones in the AWS Terrain Tiles), the same kind of public cloud-optimised GeoTIFF read.
// TASKS.csv #3721 — storage.googleapis.com is every Google Cloud Storage bucket's host: only GEM-15's own path is read (the check below and on every redirect hop)
const RS_PATH_LIMITS = { "storage.googleapis.com": "/climate-and-sustainability/gem-15/" };
const rsPathOk = (u) => !RS_PATH_LIMITS[u.hostname] || String(u.pathname).startsWith(RS_PATH_LIMITS[u.hostname]);
const RS_HOSTS = new Set(["earth-search.aws.element84.com", "sentinel-cogs.s3.us-west-2.amazonaws.com", "planetarycomputer.microsoft.com", "astersa.blob.core.windows.net", "naipeuwest.blob.core.windows.net", "copernicus-dem-30m.s3.amazonaws.com", "canelevation-dem.s3.ca-central-1.amazonaws.com", "datacube.services.geo.ca", "storage.googleapis.com"]); // NRCan: #815; storage.googleapis.com: #3721 (GEM-15, its path only)
ipcMain.handle("remote-sensing-fetch", async (_e, { url, range = null, json = null, reqId } = {}) => {
  let u;
  try { u = new URL(String(url || "")); } catch { return { ok: false, status: 0, message: "Not a valid URL." }; }
  if (u.protocol !== "https:" || !RS_HOSTS.has(u.hostname) || !rsPathOk(u)) return { ok: false, status: 0, message: `GeoStrix only reads imagery from ${[...RS_HOSTS].join(", ")}.` };
  const headers = {};
  if (range) {
    const [a, b] = range;
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < a || b - a > 64 * 1024 * 1024) return { ok: false, status: 0, message: "Bad byte range." };
    headers.Range = `bytes=${a}-${b}`;
  }
  let init = { headers };
  if (json != null) {
    const body = JSON.stringify(json);
    if (body.length > 65536) return { ok: false, status: 0, message: "Search request too large." };
    init = { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body };
  }
  const res = await netFetch(reqId, u.toString(), { timeoutMs: 60000, maxBytes: 64 * 1024 * 1024, init, allowHost: (h) => h.protocol === "https:" && RS_HOSTS.has(h.hostname) && rsPathOk(h) }); // #960 — every redirect hop too
  if (res.message) return notOk(res);
  return { ok: res.ok, status: res.status, contentType: res.contentType, contentRange: res.contentRange, data: res.buffer };
});

// TASKS.csv #2005 — Macrostrat (Matt, 2026-11-07: GeoStrix may contact it): its geology map tiles (tiles.macrostrat.org, PNG) and
// its API v2 (macrostrat.org: the map units at a point, their map sources). Data CC BY 4.0. GET only, only these two HTTPS hosts,
// the #350 address checks on every hop, 16 MB, 60 s. Only when the user asks for the layer or the units.
const MACROSTRAT_HOSTS = new Set(["macrostrat.org", "tiles.macrostrat.org"]);
ipcMain.handle("macrostrat-fetch", async (_e, { url, binary = false, reqId } = {}) => {
  let u;
  try { u = new URL(String(url || "")); } catch { return { ok: false, status: 0, message: "Not a valid URL." }; }
  if (u.protocol !== "https:" || !MACROSTRAT_HOSTS.has(u.hostname)) return { ok: false, status: 0, message: "GeoStrix only reads Macrostrat from macrostrat.org and tiles.macrostrat.org." };
  const res = await netFetch(reqId, u.toString(), { timeoutMs: 60000, maxBytes: 16 * 1024 * 1024, allowHost: (h) => h.protocol === "https:" && MACROSTRAT_HOSTS.has(h.hostname) });
  if (res.message) return notOk(res);
  return { ok: res.ok, status: res.status, contentType: res.contentType, ...(binary ? { bytes: res.buffer } : { text: res.buffer.toString("utf8") }) };
});

// TASKS.csv #846 — the public geochemistry catalogue: a sample table for the project area from a government survey's
// web service (BC RGS on the BC open map service, NGSA on Geoscience Australia's). GET only, only these HTTPS hosts
// (each tested against real responses and its licence read), the #350 address checks on every hop, 64 MB, 120 s.
// TASKS.csv #905 — and the USGS NGDB / NURE packages on mrdata.usgs.gov: a form POST (the quadrangles wanted) answered by
// a page linking the output file, which may be a zip (binary: base64 back to the renderer, read with the capped zip
// reader there). A form is small text fields only (16 KB at most).
// and (#905) the GSC's CDoGS data packages on geochem.nrcan.gc.ca (one Excel workbook per survey and analytical package)
// and (#1155) Newfoundland & Labrador, Saskatchewan, Yukon, Western Australia, Victoria, Brazil, and Ireland's Tellus file
const GEOCHEM_HOSTS = new Set(["openmaps.gov.bc.ca", "services.ga.gov.au", "mrdata.usgs.gov", "geochem.nrcan.gc.ca", "dnrmaps.gov.nl.ca", "gis.saskatchewan.ca", "mapservices.gov.yk.ca", "public-services.slip.wa.gov.au", "opendata.maps.vic.gov.au", "opendata.sgb.gov.br", "gsi.geodata.gov.ie"]);
ipcMain.handle("geochem-fetch", async (_e, { url, form = null, binary = false } = {}) => {
  let u;
  try { u = new URL(String(url || "")); } catch { return { ok: false, status: 0, message: "Not a valid URL." }; }
  if (u.protocol !== "https:" || !GEOCHEM_HOSTS.has(u.hostname)) return { ok: false, status: 0, message: `GeoStrix only reads public geochemistry from ${[...GEOCHEM_HOSTS].join(", ")}.` };
  let init = null;
  if (form != null) {
    if (typeof form !== "object" || Object.values(form).some((v) => typeof v !== "string")) return { ok: false, status: 0, message: "Bad form." };
    const body = new URLSearchParams(form).toString();
    if (body.length > 16384) return { ok: false, status: 0, message: "Request too large." };
    init = { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body };
  }
  const res = await guardedFetch(u.toString(), { timeoutMs: 180000, maxBytes: 64 * 1024 * 1024, init, allowHost: (h) => h.protocol === "https:" && GEOCHEM_HOSTS.has(h.hostname) }); // #960 — every redirect hop too
  if (res.message) return { ok: false, status: res.status, message: res.message };
  return { ok: res.ok, status: res.status, contentType: res.contentType, ...(binary ? { bytes: res.buffer } : { text: res.buffer.toString("utf8") }) }; // bytes: #922
});

const { DB_STATEMENT_TIMEOUT_MS, pgConfig, mysqlConfig } = require("./dbConfig.js"); // TASKS.csv #348
const { createDbCredentialStore } = require("./dbCredentials.js"); // TASKS.csv #621
let dbCredStore = null;
const dbCreds = () => (dbCredStore ||= createDbCredentialStore({ safeStorage, dir: app.getPath("userData") }));
// TASKS.csv #4318 — SQL Server: the database, the login (DOMAIN\user for a Windows login) and the version; tables and views of every schema
const MSSQL_TEST = "SELECT DB_NAME() AS db, SUSER_SNAME() AS usr, @@VERSION AS ver";
const MSSQL_TABLES = "SELECT TABLE_SCHEMA AS table_schema, TABLE_NAME AS table_name, TABLE_TYPE AS table_type FROM INFORMATION_SCHEMA.TABLES ORDER BY TABLE_SCHEMA, TABLE_NAME";
function testConnectionQuery(config) {
  if (config.engine === "mssql") return MSSQL_TEST;
  return config.engine === "mysql"
    ? "SELECT DATABASE() as db, CURRENT_USER() as usr, VERSION() as ver"
    : "SELECT current_database() as db, current_user as usr, version() as ver";
}
function listTablesQuery(config) {
  if (config.engine === "mssql") return MSSQL_TABLES;
  return config.engine === "mysql"
    // TASKS.csv #349 — aliased: MySQL 8 returns information_schema column labels in UPPER case
    // (TABLE_SCHEMA...), so row.table_schema was undefined and the browser listed nameless tables.
    ? "SELECT table_schema AS table_schema, table_name AS table_name, table_type AS table_type FROM information_schema.tables WHERE table_schema NOT IN ('information_schema','mysql','performance_schema','sys') ORDER BY table_schema, table_name"
    : "SELECT table_schema, table_name, table_type FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') ORDER BY table_schema, table_name";
}
// Normalizes pg's Client and mysql2's Connection — very different native shapes (pg's query()
// resolves {rows, fields:[{name,...}]}; mysql2's query() resolves a [rows, fieldsMeta] tuple, and a
// non-SELECT statement returns a ResultSetHeader object instead of a rows array entirely) — into one
// common {query, end, raw} shape every handler above/below reads uniformly. `raw` is exposed
// separately (not swallowed) because db-connect needs the actual driver connection object to attach
// its own 'error' listener (a dropped connection fires that event on the raw client/connection, not
// on this wrapper).
async function makeDbClient(config) {
  if (config.engine === "mssql") return require("./mssqlClient.js").makeMssqlClient(config, { timeoutS: DB_STATEMENT_TIMEOUT_MS / 1000 }); // #4318 — loaded only when picked
  if (config.engine === "mysql") {
    const mysql = require("mysql2/promise");
    const conn = await mysql.createConnection(mysqlConfig(config));
    // TASKS.csv #348 — read-only session + statement timeout. MySQL 5.7.8+ names it max_execution_time
    // (ms, SELECT only); MariaDB uses max_statement_time (seconds). Read-only must succeed or we refuse.
    await conn.query("SET SESSION TRANSACTION READ ONLY");
    await conn.query(`SET SESSION max_execution_time = ${DB_STATEMENT_TIMEOUT_MS}`).catch(() => conn.query(`SET SESSION max_statement_time = ${DB_STATEMENT_TIMEOUT_MS / 1000}`).catch(() => {}));
    return {
      raw: conn,
      query: async (sql) => {
        const [rows, fields] = await conn.query(sql);
        return { rows, fields: (fields || []).map((f) => f.name), rowCount: Array.isArray(rows) ? rows.length : (rows?.affectedRows ?? 0) };
      },
      end: () => conn.end(),
    };
  }
  const { Client } = require("pg");
  const client = new Client(pgConfig(config));
  await client.connect();
  return {
    raw: client,
    // TASKS.csv #477 — the extended protocol takes ONE statement per call, so "SELECT ...; SET ... READ WRITE;
    // DELETE ..." typed into the SQL box is refused instead of run as a batch (the simple protocol that a bare
    // client.query(sql) uses runs every statement). mysql2 already refuses multiple statements by default.
    query: async (sql) => {
      const res = await client.query({ text: sql, queryMode: "extended" });
      return { rows: res.rows, fields: (res.fields || []).map((f) => f.name), rowCount: res.rowCount };
    },
    end: () => client.end(),
  };
}

// TASKS.csv #206 — persistent DB connections (QGIS-style Browser panel). db-test/db-query/db-list-
// tables above are the original one-shot path (open a fresh pg.Client, run one thing, always close it
// in `finally` — used by DatabaseConnectModal's "Test connection"/"Run query" flow) and are left
// exactly as they were for backward compatibility. Everything below is an ADDITIONAL path: a live
// connection is opened once via db-connect and held open in this Map (main-process memory only, for
// the life of the Electron app — never written to disk, same "password never saved" guarantee as
// before, it's just held in RAM instead of being immediately dropped) until db-disconnect or the app
// quits. db-live-query/db-live-list-tables/db-live-list reuse whichever connection id the renderer
// gives them instead of opening a new client per call, which is what actually removes the "enter the
// password every time" friction the user reported.
const { guardedQuery } = require("./dbGuard.js"); // TASKS.csv #590
const liveDbConnections = new Map(); // id -> { client, safeConfig, connectedAt }
let liveDbConnCounter = 0;

ipcMain.handle("db-connect", async (_e, config) => {
  let db;
  // TASKS.csv #621 — an empty password box uses the one remembered for exactly this login (if any); a typed
  // password always wins. The saved one never goes back to the renderer.
  const typed = !!config.password;
  let usedSaved = false;
  const windowsLogin = config.engine === "mssql" && config.auth !== "sql"; // #4318 — the signed-in Windows account: no password at all
  if (windowsLogin) config = { ...config, auth: "windows", user: "", password: "", rememberPassword: false };
  if (!typed && !windowsLogin) { const saved = dbCreds().get(config); if (saved) { config = { ...config, password: saved }; usedSaved = true; } }
  try {
    db = await makeDbClient(config);
    const res = await db.query(testConnectionQuery(config));
    let passwordSaved = dbCreds().has(config);
    if (config.rememberPassword && typed) passwordSaved = dbCreds().set(config, config.password) || passwordSaved;
    const id = `dbconn_${++liveDbConnCounter}_${Date.now()}`;
    const { password, ...safeConfig } = config;
    liveDbConnections.set(id, { client: db, safeConfig, connectedAt: Date.now() });
    db.raw.on("error", (err) => {
      // Connection dropped underneath us (network blip, server restart, idle timeout). Drop our
      // record of it so the Browser panel can show it as disconnected rather than silently failing
      // every subsequent query against a dead client.
      if (liveDbConnections.get(id)?.client === db) liveDbConnections.delete(id);
    });
    return { ok: true, id, info: res.rows[0], config: safeConfig, passwordSaved, usedSavedPassword: usedSaved };
  } catch (err) {
    if (db) try { await db.end(); } catch (_) {}
    const msg = friendlyDbError(err, config);
    return { ok: false, error: usedSaved ? `${msg} (This used the password saved on this computer — if it changed, type the new one.)` : msg };
  }
});

// TASKS.csv #621 — whether a password is remembered for this login (never the password itself), and forgetting it
ipcMain.handle("db-password-status", (_e, config) => ({ saved: dbCreds().has(config || {}), available: dbCreds().available() }));
ipcMain.handle("db-forget-password", (_e, config) => ({ ok: true, forgotten: dbCreds().forget(config || {}) }));

ipcMain.handle("db-disconnect", async (_e, { id }) => {
  const entry = liveDbConnections.get(id);
  if (!entry) return { ok: true, alreadyClosed: true };
  liveDbConnections.delete(id);
  try { await entry.client.end(); } catch (_) {}
  return { ok: true };
});

ipcMain.handle("db-live-query", async (_e, { id, sql, importStep }) => {
  const entry = liveDbConnections.get(id);
  if (!entry) return { ok: false, error: "This connection has been closed — reconnect and try again.", needsReconnect: true };
  try {
    const res = await guardedQuery(entry, sql, { importStep: importStep === true }); // TASKS.csv #590 / #665 — its own read-only transaction unless it is a step of the Browser panel's import
    return { ok: true, rows: res.rows, fields: res.fields, rowCount: res.rowCount };
  } catch (err) {
    return { ok: false, error: friendlyDbError(err, entry.safeConfig) };
  }
});

// TASKS.csv #446 — db-test / db-query / db-list-tables (full credentials on every call) and db-live-list /
// update-section-window had no caller anywhere in the renderer: removed (unused attack surface).
ipcMain.handle("db-live-list-tables", async (_e, { id }) => {
  const entry = liveDbConnections.get(id);
  if (!entry) return { ok: false, error: "This connection has been closed — reconnect and try again.", needsReconnect: true };
  try {
    const res = await entry.client.query(listTablesQuery(entry.safeConfig));
    return { ok: true, tables: res.rows };
  } catch (err) {
    return { ok: false, error: friendlyDbError(err, entry.safeConfig) };
  }
});

// Close every live connection cleanly on quit rather than letting the OS kill the sockets.
// TASKS.csv #468 — will-quit, not before-quit: before-quit fires BEFORE the windows close, and the
// "Unsaved changes" dialog can still cancel the quit — File > Exit then "Cancel" used to have already
// dropped every DB connection (the renderer kept showing them live). will-quit fires only once every
// window has actually closed, i.e. the quit is really happening.
app.on("will-quit", () => {
  clearRunningMarker(); // TASKS.csv #598 — a normal quit
  for (const { client } of liveDbConnections.values()) { try { client.end(); } catch (_) {} }
  liveDbConnections.clear();
});

// TASKS.csv #206 — filesystem listing for the Browser panel's folder tree (QGIS-style: C:\ / home
// drive root, expandable). Deliberately narrow: lists one directory at a time (the renderer expands
// lazily, node by node, exactly like QGIS's own Browser tree) rather than walking a whole subtree, so
// a huge folder (or a whole drive) can't stall the main process or return a giant payload.
// TASKS.csv #746 — provenance for fs-read-file, and no silent network-share access. fs-read-file reads a file only
// when its folder was listed by fs-list-dir this session (the Browser panel always lists before a click reads) or
// it lies under the bundled sample data folder. TASKS.csv #1076 (review #1016, security) — that stops a stray path, NOT a
// script in the window, which can list a folder first and then read it. So GeoStrix's own data folder (userData: the
// encrypted saved passwords, prefs) and the roaming AppData folder are refused outright by both handlers, checked on the
// real path (a junction cannot route around it). A UNC path (\\host\share) makes Windows open SMB to that host and
// offer NTLM, so the first touch of each host in a session asks the user in a native dialog the renderer cannot answer;
// namespaced paths (\\?\..., \\.\...: the dialog named their host "?" or ".") are refused.
const listedDirs = new Set();
const sampleRoots = new Set();
const dirKey = (p) => path.resolve(String(p || "")).toLowerCase();
const isUncPath = (p) => /^[\\/]{2}[^\\/]/.test(String(p || ""));
const isNamespacedPath = (p) => /^[\\/]{2}[?.][\\/]/.test(String(p || "")); // #1076
function protectedRoots() {
  const out = [];
  for (const k of ["userData", "appData"]) { try { out.push(dirKey(app.getPath(k))); } catch (_) { /* not available */ } }
  if (process.env.LOCALAPPDATA) out.push(dirKey(process.env.LOCALAPPDATA)); // TASKS.csv #1266 — browser profiles, WebCache: never project data
  return out;
}
// #1076 — true when the path (or what it really points to) is inside a protected folder
async function inProtectedFolder(p) {
  const roots = protectedRoots();
  let tmp = ""; try { tmp = dirKey(app.getPath("temp")); } catch (_) { /* not available */ } // inside LOCALAPPDATA, and where an unzipped download lands
  const hit = (q) => !(tmp && (q === tmp || q.startsWith(tmp + path.sep))) && roots.some((r) => q === r || q.startsWith(r + path.sep));
  if (/^ntuser/i.test(path.basename(p))) return true; // #1266 — the user's registry hive
  if (hit(dirKey(p))) return true;
  try { return hit(dirKey(await fs.promises.realpath(p))); } catch (_) { return false; }
}
async function realPathInSamples(p) {
  try { const real = dirKey(await fs.promises.realpath(p)); return [...sampleRoots].some((r) => real.startsWith(r + path.sep)); } catch (_) { return false; }
}
const approvedShareHosts = new Set();
async function allowNetworkPath(p) {
  if (!isUncPath(p)) return true;
  const host = String(p).replace(/^[\\/]+/, "").split(/[\\/]/)[0].toLowerCase();
  if (approvedShareHosts.has(host)) return true;
  // TASKS.csv #3995 — NATIVE ON PURPOSE: opening \\host may send the person's Windows sign-in details to that computer, so the question is an OS dialog that a page cannot draw or click for them
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: "question", buttons: ["Open", "Cancel"], defaultId: 1, cancelId: 1, noLink: true,
    title: "Network folder", message: `Open the network location \\\\${host}?`,
    detail: `GeoStrix was asked to read ${p}. Windows will connect to that computer and may send it your sign-in details. Open it only if you know this share.`,
  });
  if (response !== 0) return false;
  approvedShareHosts.add(host);
  return true;
}
ipcMain.handle("fs-list-dir", async (_e, { dirPath }) => {
  try {
    if (isNamespacedPath(dirPath)) return { ok: false, error: "GeoStrix does not open \\\\?\\ or \\\\.\\ paths: use the drive letter or \\\\server\\share." }; // #1076
    if (await inProtectedFolder(dirPath)) return { ok: false, error: "This folder holds GeoStrix's or other programs' settings and cannot be browsed." }; // #1076
    if (!(await allowNetworkPath(dirPath))) return { ok: false, error: "Network location not opened." }; // #746
    const names = await fs.promises.readdir(dirPath, { withFileTypes: true });
    listedDirs.add(dirKey(dirPath)); // #746
    const entries = names
      .filter((n) => !n.name.startsWith("."))
      .map((n) => {
        let isDir = n.isDirectory();
        // A directory symlink (junction) reports isDirectory()===false on some Windows setups —
        // resolve it explicitly rather than misclassifying it as a file.
        if (n.isSymbolicLink()) {
          try { isDir = fs.statSync(path.join(dirPath, n.name)).isDirectory(); } catch (_) { isDir = false; }
        }
        return { name: n.name, path: path.join(dirPath, n.name), isDir };
      })
      .sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1));
    return { ok: true, entries };
  } catch (err) {
    return { ok: false, error: err.code === "EACCES" || err.code === "EPERM" ? `Permission denied: ${dirPath}` : err.message };
  }
});

// Reads one file's raw bytes for the Browser panel's "click a file to import it" flow — the renderer
// wraps the base64 back into a Blob/File so it can be handed to the SAME parseVectorFile()/
// openImportModal() path the existing file-input Import buttons already use, rather than duplicating
// that parsing logic here. Deliberately a single whole-file read (no streaming) — import files here
// are collar/survey/lithology CSVs or small vector packages, not multi-GB data.
// TASKS.csv #346 — limited to the file types the app actually imports, and to a size an 8 GB laptop can
// hold: this handler used to read ANY path the renderer named (whole-disk exfiltration for any script that
// got into a window), whole, then base64 it (+33%) for the renderer to atob-loop back into bytes — a
// 500 MB mis-click held ~1.5 GB at once. The Buffer is now returned as-is (IPC delivers a Uint8Array).
// TASKS.csv #717 — .las logs (#492), .xlsx (#605) and .kml / .kmz (#424) import from their buttons but were missing here,
// so the Browser panel's click on them did nothing (test/browserImportExt717 pins the panel's list as a subset)
const READABLE_EXT = new Set([".csv", ".txt", ".tsv", ".xyz", ".dat", ".zip", ".shp", ".shx", ".dbf", ".prj", ".cpg",
  ".gpkg", ".tif", ".tiff", ".gxf", ".grd", ".dxf", ".omf", ".json", ".geojson", ".ply", ".obj", ".msh", ".den", ".sus", ".mod",
  ".las", ".xlsx", ".kml", ".kmz",
  ".tab", ".map", ".id", // TASKS.csv #818 / #819 — MapInfo TAB (.dat is above); the Perk-Rocky sample is MapInfo
  ".ers", // TASKS.csv #4066 — an ER Mapper header (text); its data file is allowed below (ersSides), as named by it
  ".str", // TASKS.csv #4081 — Surpac string file (text)
  ".dtm", // TASKS.csv #4620 — Surpac DTM (text); its string file is a .str, above
  ".vo", ".pl"]); // TASKS.csv #2725 — GOCAD Voxet header, GOCAD PLine (both text)
// TASKS.csv #4105 — the geophysics text files of the bundled GSQ samples (a Maxwell / SMARTem .tem, a Zonge station file .stn, a TQIPdb .esf): read only from the samples (below), so the Browser panel's list is not widened
const SAMPLE_ONLY_EXT = new Set([".tem", ".stn", ".esf"]);
// TASKS.csv #2725 — a Voxet's side files (PROP_FILE, often extension-less), allowed only as named by a .vo read below: voxetSideFiles.js
const voxetSides = require("./voxetSideFiles.js").createVoxetSideRegistry();
const ersSides = require("./voxetSideFiles.js").createErsSideRegistry(); // TASKS.csv #4066 — an ER Mapper header's data file (no extension): allowed only as that .ers names it, same rules
const READ_MAX_BYTES = 200 * 1024 * 1024;
// TASKS.csv #1351 — a GeoTIFF over the limit is not read here: fs-read-file answers { big: true, size } and the renderer reads it by byte
// ranges (only the header and the tiles a read needs, raster.js openTiff). Only a path fs-read-file has just passed, by every check
// above, may be read by range; each read is at most RANGE_MAX_BYTES.
const RANGE_EXT = new Set([".tif", ".tiff"]);
const rangeReadable = new Set();
const RANGE_MAX_BYTES = 64 * 1024 * 1024;
ipcMain.handle("fs-read-range", async (_e, { filePath, offset, length }) => {
  try {
    const full = path.resolve(String(filePath || ""));
    if (!rangeReadable.has(full)) return { ok: false, error: "Open the file from the Browser panel first." };
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 0 || length > RANGE_MAX_BYTES) return { ok: false, error: "Bad range." };
    const fh = await fs.promises.open(full, "r");
    try {
      const buf = Buffer.alloc(length);
      const { bytesRead } = await fh.read(buf, 0, length, offset);
      return { ok: true, data: bytesRead === length ? buf : buf.subarray(0, bytesRead) };
    } finally { await fh.close(); }
  } catch (err) {
    return { ok: false, error: err.message };
  }
});
ipcMain.handle("fs-read-file", async (_e, { filePath }) => {
  try {
    const ext = path.extname(String(filePath || "")).toLowerCase();
    const refused = !READABLE_EXT.has(ext) && !voxetSides.has(filePath) && !ersSides.has(filePath); // voxetSides: #2725
    if (refused && !SAMPLE_ONLY_EXT.has(ext)) return { ok: false, error: `GeoStrix doesn't import ${ext || "extension-less"} files.` };
    const full = dirKey(filePath); // #746 — its folder listed this session, or the bundled samples
    const inSamples = [...sampleRoots].some((r) => full.startsWith(r + path.sep));
    if (refused && !inSamples) return { ok: false, error: `GeoStrix doesn't import ${ext} files.` }; // #4105 — a sample-only type outside the samples
    if (!inSamples && !listedDirs.has(path.dirname(full))) return { ok: false, error: "Open the file's folder in the Browser panel first." };
    // TASKS.csv #1344 — an installed copy keeps its samples in %LOCALAPPDATA%\Programs\GeoStrix\resources, which #1266 protects, so from
    // v0.1.87 no sample opened. GeoStrix's own sample files are read; only when the real path is in the samples too, so a link cannot pass for one.
    const sampleFile = inSamples && (await realPathInSamples(filePath));
    if (refused && !sampleFile) return { ok: false, error: `GeoStrix doesn't import ${ext} files.` }; // #4105 — and only when the real path is in the samples too
    if (!sampleFile && (isNamespacedPath(filePath) || (await inProtectedFolder(filePath)))) return { ok: false, error: "GeoStrix does not read files from this location." }; // #1076
    if (!(await allowNetworkPath(filePath))) return { ok: false, error: "Network location not opened." };
    const st = await fs.promises.stat(filePath);
    if (!st.isFile()) return { ok: false, error: "Not a file." };
    if (st.size > READ_MAX_BYTES && RANGE_EXT.has(ext)) { rangeReadable.add(path.resolve(String(filePath))); return { ok: true, big: true, size: st.size, name: path.basename(filePath) }; } // #1351
    // #1351 — a big line-data file is not refused outright: Geophysics > Point survey reads it in pieces, keeping 1 reading in N
    if (st.size > READ_MAX_BYTES && [".csv", ".txt", ".xyz", ".dat"].includes(ext)) return { ok: false, error: `${path.basename(filePath)} is ${(st.size / 1048576).toFixed(0)} MB — more than the Browser panel reads at once. Import it with Geophysics > Point survey (or drop it on the Geophysics tab): big survey files are read in pieces there.` };
    if (st.size > READ_MAX_BYTES) return { ok: false, error: `${path.basename(filePath)} is ${(st.size / 1048576).toFixed(0)} MB — over the ${READ_MAX_BYTES / 1048576} MB import limit. Crop or thin it first.` };
    const buf = await fs.promises.readFile(filePath);
    if (ext === ".vo") await voxetSides.note(filePath, buf.toString("latin1")); // #2725 — the side files this header names
    if (ext === ".ers") await ersSides.note(filePath, buf.toString("latin1")); // #4066 — and an ER Mapper header's data file
    return { ok: true, data: buf, name: path.basename(filePath) };
  } catch (err) {
    return { ok: false, error: err.code === "EACCES" || err.code === "EPERM" ? `Permission denied: ${filePath}` : err.message };
  }
});

// TASKS.csv #5296 — core and RC photos: a narrow door (a granted folder, an id and a relative path; electron/corePhotos.js), with the same refusals as fs-read-file above
require("./corePhotos.js").register({ ipcMain, dialog, shell, getWindow: () => mainWindow, cacheDir: () => path.join(app.getPath("userData"), "photo-cache"), guards: { inProtectedFolder, isNamespacedPath, allowNetworkPath } });

// TASKS.csv #1716 — a big GeoPackage the user chose (its path comes from the File itself, through preload's webUtils, never a typed
// path) opened read-only here with Node's SQLite: the table list first, then only the rows near the project through each R-tree.
const gpkgReader = require("./gpkgReader.js");
async function gpkgPathRefusal(filePath) {
  if (!filePath || path.extname(String(filePath)).toLowerCase() !== ".gpkg") return "Not a GeoPackage (.gpkg).";
  if (isNamespacedPath(filePath) || (await inProtectedFolder(filePath))) return "GeoStrix does not read files from this location.";
  if (!(await allowNetworkPath(filePath))) return "Network location not opened.";
  const st = await fs.promises.stat(filePath);
  return st.isFile() ? null : "Not a file.";
}
ipcMain.handle("gpkg-index", async (_e, { filePath }) => {
  try {
    const refused = await gpkgPathRefusal(filePath);
    if (refused) return { ok: false, error: refused };
    return { ok: true, ...gpkgReader.indexGpkg(filePath) };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle("gpkg-read", async (_e, { filePath, table, bbox, max }) => {
  try {
    const refused = await gpkgPathRefusal(filePath);
    if (refused) return { ok: false, error: refused };
    return { ok: true, ...(await gpkgReader.readGpkgTable(filePath, { table: String(table), bbox, max: Math.min(200000, Math.max(1, Number(max) || 100000)) })) };
  } catch (err) { return { ok: false, error: err.message }; }
});

// TASKS.csv #1349 — a MapInfo .TAB of Type SHAPEFILE is only a wrapper: its data is the shapefile of the same name beside it (ARIS
// 41597Z's ZTEM lines, 42711Z's IP line paths). With the .TAB picked alone, its own folder's .shp / .shx / .dbf / .prj / .cpg of that
// base name are read here: only those five, beside a .TAB the user picked (the preload resolves the path from the picked File), the
// same location checks as a GeoPackage, 200 MB each.
ipcMain.handle("tab-sibling-shapefile", async (_e, { filePath }) => {
  try {
    if (!filePath || path.extname(String(filePath)).toLowerCase() !== ".tab") return { ok: false, error: "Not a MapInfo .TAB." };
    if (isNamespacedPath(filePath) || (await inProtectedFolder(filePath))) return { ok: false, error: "GeoStrix does not read files from this location." };
    if (!(await allowNetworkPath(filePath))) return { ok: false, error: "Network location not opened." };
    const dir = path.dirname(filePath), stem = path.basename(filePath, path.extname(filePath)).toLowerCase();
    const want = new Set([".shp", ".shx", ".dbf", ".prj", ".cpg"]);
    const out = {};
    for (const name of await fs.promises.readdir(dir)) {
      const ext = path.extname(name).toLowerCase();
      if (!want.has(ext) || path.basename(name, path.extname(name)).toLowerCase() !== stem) continue;
      const full = path.join(dir, name), st = await fs.promises.stat(full);
      if (!st.isFile() || st.size > 200 * 1024 * 1024) continue;
      out[ext.slice(1)] = await fs.promises.readFile(full);
    }
    return out.shp ? { ok: true, parts: out } : { ok: false, error: "No .shp of the same name beside it." };
  } catch (err) { return { ok: false, error: err.message }; }
});

// TASKS.csv #293 — where the bundled sample_data/ folder actually lives at runtime. In a packaged
// build it's shipped via electron-builder's extraResources (see package.json's build.extraResources),
// which lands it at <resources>/sample_data; in a dev run (`npm run dev`) there's no resources dir, so
// it's read straight out of the repo. The renderer only ever gets a PATH back from here and then reads
// individual files through the existing fs-read-file handler above — deliberately no separate
// "read the whole sample project" handler, so the sample load walks the exact same
// fsReadFile -> base64ToFile -> parseVectorFile path as the Browser panel's own file-click import.
function bundledSampleDir() {
  // #1344 — the CI smoke test runs a package's app.asar with the plain Electron binary (not "packaged"): its samples sit beside the asar
  const appPath = app.getAppPath();
  // TASKS.csv #3100 — GEOSTRIX_SAMPLE_DATA_DIR (unpackaged runs only): a folder standing in for an installer's sample_data, so a test run
  // sees the BC samples missing and goes through the download
  const forced = !app.isPackaged && process.env.GEOSTRIX_SAMPLE_DATA_DIR;
  const candidates = forced ? [forced] : app.isPackaged
    ? [path.join(process.resourcesPath || "", "sample_data")]
    : [path.join(__dirname, "..", "sample_data"), ...(/\.asar$/i.test(appPath) ? [path.join(path.dirname(appPath), "sample_data")] : [])];
  for (const dir of candidates) {
    try { if (fs.existsSync(dir)) { sampleRoots.add(dirKey(dir)); try { sampleRoots.add(dirKey(fs.realpathSync(dir))); } catch (_) {} return dir; } } catch (_) {} // #746
  }
  return null;
}
// TASKS.csv #3100 — the BC samples downloaded on request (not shipped: BC's terms) live in <userData>/sample_data; readable like the bundled ones
function userSampleDir() {
  const dir = path.join(app.getPath("userData"), "sample_data");
  sampleRoots.add(dirKey(dir));
  return dir;
}
ipcMain.handle("sample-data-path", async () => {
  const dir = bundledSampleDir(), userPath = userSampleDir();
  if (dir) return { ok: true, path: dir, userPath };
  return { ok: false, error: "The bundled sample data folder wasn't found in this install.", userPath };
});
// TASKS.csv #3100 — each BC sample: "bundled" (a dev run, or a build that still has it), "downloaded" or "missing"
function sampleStatus() {
  const b = bundledSampleDir(), u = userSampleDir(), out = {};
  for (const [id, dir] of Object.entries(sampleSources.BC_SAMPLES)) out[id] = sampleSources.sampleState(dir, b, u);
  return out;
}
ipcMain.handle("sample-status", async () => sampleStatus());
ipcMain.on("sample-status-sync", (e) => { try { e.returnValue = sampleStatus(); } catch (_) { e.returnValue = {}; } });
// download (the Province's public servers, and GitHub for Woodjam's prepared copy, #4322: every hop one of SAMPLE_HOSTS), then convert in a
// worker (a pinned SHA-256 is checked there before unzipping); progress as "sample-download-progress"
let sampleJob = null; // { id, ctrl, worker }
ipcMain.handle("sample-download", async (e, id) => {
  const src = sampleSources.SAMPLE_DOWNLOADS[id];
  if (!src) return { ok: false, error: "This sample cannot be downloaded." };
  if (sampleJob) return { ok: false, error: "A sample is already downloading." };
  const send = (d) => { try { e.sender.send("sample-download-progress", { id, ...d }); } catch (_) { /* window gone */ } };
  const ctrl = new AbortController(), job = (sampleJob = { id, ctrl, worker: null });
  const userRoot = userSampleDir(), zipPath = path.join(userRoot, "_downloads", `${id}.zip`);
  try {
    let last = 0;
    const res = await guardedFetch(src.url, { timeoutMs: 30 * 60 * 1000, maxBytes: 200 * 1024 * 1024, signal: ctrl.signal, allowHost: (h) => h.protocol === "https:" && sampleSources.SAMPLE_HOSTS.has(h.hostname),
      onProgress: (received, total) => { const now = Date.now(); if (now - last > 200) { last = now; send({ phase: "download", received, total: total || src.bytes }); } } });
    if (res.cancelled) return { ok: false, cancelled: true };
    // #4322 — offline, the name lookup fails first ("Could not resolve github.com (ENOTFOUND)", netGuard's checkUrl): that is offline too
    if (!res.ok) return { ok: false, offline: /^Network error|Timed out|^Could not resolve/.test(res.message || ""), error: res.message || `The server answered ${res.status}.` };
    fs.mkdirSync(path.dirname(zipPath), { recursive: true });
    fs.writeFileSync(zipPath, res.buffer);
    send({ phase: "convert" });
    const { Worker } = require("worker_threads");
    const r = await new Promise((resolve) => {
      const w = new Worker(path.join(__dirname, "sampleWorker.js"), { workerData: { id, zipPath, userRoot, tmpDir: path.join(userRoot, "_downloads") } });
      job.worker = w;
      w.once("message", resolve);
      w.once("error", (err) => resolve({ ok: false, workerFailed: true, error: err.message }));
      w.once("exit", (code) => resolve(ctrl.signal.aborted ? { ok: false, cancelled: true } : { ok: false, error: `The conversion stopped (${code}).` }));
    });
    // a worker that could not start (its script or a module inside the app's .asar): the same conversion here, the window waits for it
    const done = r.workerFailed && !ctrl.signal.aborted ? (() => { try { return { ok: true, ...sampleSources.convertDownload(id, fs.readFileSync(zipPath), userRoot, path.join(userRoot, "_downloads")) }; } catch (err2) { return { ok: false, error: err2.message }; } })() : r;
    if (done.ok) buildMenu(); // the File menu's sample entries
    return done;
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  } finally {
    sampleJob = null;
    try { fs.rmSync(zipPath, { force: true }); } catch (_) { /* gone */ }
  }
});
ipcMain.handle("sample-download-cancel", async () => { if (!sampleJob) return false; sampleJob.ctrl.abort(); sampleJob.worker?.terminate(); return true; });

// Drive roots (Windows: C:\, D:\, ... ; Linux: the home folder, /, and what is mounted for the user; elsewhere: just / — the Browser panel's tree root(s)).
// TASKS.csv #4092 — electron/platformPaths.js driveRoots; Windows unchanged.
ipcMain.handle("fs-list-drives", async () => {
  let user = ""; try { user = require("os").userInfo().username; } catch (_) { /* no passwd entry */ }
  return { ok: true, drives: driveRoots({ platform: process.platform, exists: fs.existsSync, readdir: fs.readdirSync, home: app.getPath("home"), user }) };
});

// TASKS.csv #786 / #788 — the native menu in the interface language (the renderer tells it which: set-language). Role items
// (Reload, Zoom, Quit...) keep Electron's own labels.
const MENU_TR = {
  es: { "GeoStrix Help": "Ayuda de GeoStrix", "Wallaby underground gold, WA (98 drillholes, upholes)": "Oro subterráneo de Wallaby, WA (98 sondajes, hacia arriba)", "User manual (online)": "Manual de usuario (en línea)", "Mine Design": "Diseño de mina", "StrixViewer": "StrixViewer", "Geological Mapping": "Mapeo geológico", "3D Modelling": "Modelado 3D", "Geochem": "Geoquímica", "Geophysics": "Geofísica", "Targeting": "Objetivos", "Maps": "Mapas", "Layout": "Lámina", "Save": "Guardar", "All Files": "Todos los archivos", "Open Sample Project": "Abrir proyecto de ejemplo", "Harry property (37 drillholes, assays)": "Propiedad Harry (37 sondajes, ensayes)", "Woodjam (19 drillholes, IP lines, ZTEM)": "Woodjam (19 sondajes, líneas IP, ZTEM)", "Perk-Rocky (geological mapping, no drillholes)": "Perk-Rocky (mapeo geológico, sin sondajes)", "Silvertip (9 deep drillholes, soils, streams)": "Silvertip (9 sondajes profundos, suelos, sedimentos)", "WA palaeochannel uranium (430 drillholes, gamma log)": "Uranio en paleocanal de Australia Occidental (430 sondajes, registro gamma)", "Mount Raymond (geological mapping, Yukon, no drillholes)": "Mount Raymond (cartografía geológica, Yukón, sin sondajes)", "WA bedded iron (147 drillholes, downhole logs, magnetics)": "Hierro estratificado de Australia Occidental (147 sondajes, registros de pozo, magnetometría)", "WA lead-silver-zinc (99 drillholes, assays)": "Plomo-plata-zinc de Australia Occidental (99 sondajes, ensayes)", "WA zinc-copper (32 drillholes, soils, streams)": "Zinc-cobre de Australia Occidental (32 sondajes, suelos, sedimentos de corriente)", "Edinburgh Park, Queensland (23 drillholes, soils, IP, magnetics)": "Edinburgh Park, Queensland (23 sondajes, suelos, IP, magnetometría)", "Cloncurry, Queensland (5 drillholes, soils, mapping, EM, IP)": "Cloncurry, Queensland (5 sondajes, suelos, mapeo, EM, IP)", "Altia South, Queensland (9 drillholes, downhole EM)": "Altia South, Queensland (9 sondajes, EM de sondaje)", "Black Mountain, Queensland (24 drillholes, IP, magnetics)": "Black Mountain, Queensland (24 sondajes, IP, magnetometría)", "Carbo Creek, Queensland (3 drillholes, IP, ground EM)": "Carbo Creek, Queensland (3 sondajes, IP, EM terrestre)", "WA lode gold (66 drillholes, oriented structures)": "Oro filoniano de Australia Occidental (66 sondajes, estructuras orientadas)", "Macpass zinc-lead-silver, Yukon (559 drillholes, assays, bulk density)": "Zinc-plomo-plata de Macpass, Yukón (559 sondajes, ensayes, densidad aparente)", "Central Lapland, Finland (bedrock map, rock geochemistry, no drillholes)": "Laponia Central, Finlandia (mapa del basamento, geoquímica de rocas, sin sondajes)", "Rouyn-Noranda, Quebec (geology, structures, 280 logged drillholes)": "Rouyn-Noranda, Quebec (geología, estructuras, 280 sondajes con registros)", "Century zinc-lead-silver, Queensland (37 drillholes, soils, magnetics)": "Zinc-plomo-plata de Century, Queensland (37 sondajes, suelos, magnetometría)", "Blake River gravity (7,810 stations, no drillholes)": "Gravimetría de Blake River (7.810 estaciones, sin sondajes)", "Osborne magnetics, Queensland (point survey and grid, no drillholes)": "Magnetometría de Osborne, Queensland (levantamiento de puntos y grilla, sin sondajes)", "GeoMet drillholes (118 holes, 18 elements, local grid)": "Sondajes GeoMet (118 sondajes, 18 elementos, grilla local)", "File": "Archivo", "New Project": "Nuevo proyecto", "Open Project…": "Abrir proyecto…", "Save Project": "Guardar proyecto", "Save Project As…": "Guardar proyecto como…", "Import CSV…": "Importar CSV…", "Import Assays…": "Importar ensayes…", "Import pXRF…": "Importar pXRF…", "Export PDF…": "Exportar PDF…", "Export Project as KMZ…": "Exportar proyecto como KMZ…", "Export Project as Geoscience ANALYST (.geoh5)…": "Exportar proyecto como Geoscience ANALYST (.geoh5)…", "Export Project as OMF (.omf)…": "Exportar proyecto como OMF (.omf)…", "Edit": "Editar", "Undo": "Deshacer", "Redo": "Rehacer", "View": "Ver", "Tools": "Herramientas", "Draw a cross-section": "Dibujar una sección", "Project CRS (Cartography)…": "SRC del proyecto (Cartografía)…", "Help": "Ayuda", "Keyboard Shortcuts": "Atajos de teclado", "Tasks…": "Tareas…", "Find a tool…": "Buscar una herramienta…", "Check for Updates at Startup": "Buscar actualizaciones al iniciar", "Check for Updates…": "Buscar actualizaciones…", "Report a Problem…": "Informar de un problema…", "Third-party Licences…": "Licencias de terceros…", "About GeoStrix": "Acerca de GeoStrix", "AI App Access…": "Acceso de aplicaciones de IA…", "Allow an AI app to read this project?": "¿Permitir que una aplicación de IA lea este proyecto?", "\"{client}\" wants to read the project open in GeoStrix.": "«{client}» quiere leer el proyecto abierto en GeoStrix.", "It can list holes, assays, logs and sections, and compute grade statistics and best intercepts. It cannot change the project, open files or use any password. What it reads goes to that app's own AI provider, under that provider's terms. You can stop it at any time from the status bar.": "Puede listar sondajes, ensayes, registros y secciones, y calcular estadísticas de ley y mejores intersecciones. No puede cambiar el proyecto, abrir archivos ni usar ninguna contraseña. Lo que lee va al proveedor de IA de esa aplicación, según los términos de ese proveedor. Puede detenerlo en cualquier momento desde la barra de estado.", "Allow once": "Permitir una vez", "Always allow this app": "Permitir siempre esta aplicación", "Don't allow": "No permitir", "Allow an AI app to read this project and make changes in it?": "¿Permitir que una aplicación de IA lea este proyecto y haga cambios en él?", "\"{client}\" wants to read the project open in GeoStrix and make changes in it.": "\"{client}\" quiere leer el proyecto abierto en GeoStrix y hacer cambios en él.", "Allow this AI app to make changes in the project?": "¿Permitir que esta aplicación de IA haga cambios en el proyecto?", "\"{client}\" already reads the project open in GeoStrix and now asks to make changes in it.": "\"{client}\" ya lee el proyecto abierto en GeoStrix y ahora pide hacer cambios en él.", "It can read holes, assays, logs and sections, and it can also colour the holes, show or hide layers, point the view, and add sections, best-intercept sets and Layout pages. Each change shows in GeoStrix and is one step of Undo. It cannot delete or overwrite anything, save the project, open files or use any password, and each download is asked for here, every time. What it reads goes to that app's own AI provider, under that provider's terms. You can stop it at any time from the status bar.": "Puede leer sondajes, ensayes, registros y secciones, y también colorear los sondajes, mostrar u ocultar capas, orientar la vista y agregar secciones, conjuntos de mejores intersecciones y láminas. Cada cambio se muestra en GeoStrix y es un paso de Deshacer. No puede borrar ni sobrescribir nada, guardar el proyecto, abrir archivos ni usar ninguna contraseña, y cada descarga se pregunta aquí, cada vez. Lo que lee va al proveedor de IA de esa aplicación, según los términos de ese proveedor. Puede detenerla en cualquier momento desde la barra de estado.", "Download for the AI app?": "¿Descargar para la aplicación de IA?", "\"{client}\" asks GeoStrix to download Copernicus GLO-30 terrain over the project area, from copernicus-dem-30m.s3.amazonaws.com.": "\"{client}\" pide a GeoStrix descargar el terreno Copernicus GLO-30 sobre el área del proyecto, desde copernicus-dem-30m.s3.amazonaws.com.", "\"{client}\" asks GeoStrix to download the latest clear Sentinel-2 satellite image over the project area, from earth-search.aws.element84.com and sentinel-cogs.s3.us-west-2.amazonaws.com.": "\"{client}\" pide a GeoStrix descargar la imagen satelital Sentinel-2 despejada más reciente sobre el área del proyecto, desde earth-search.aws.element84.com y sentinel-cogs.s3.us-west-2.amazonaws.com.", "Only the area's location is sent (its corners and the tiles that cover it), nothing else of the project. A download is asked for every time.": "Solo se envía la ubicación del área (sus esquinas y las teselas que la cubren), nada más del proyecto. Cada descarga se pregunta, cada vez.", "Download": "Descargar", "Don't download": "No descargar" /* #3932 */, "Background colour…": "Color de fondo…", "Text size": "Tamaño del texto", "Normal": "Normal", "Large": "Grande", "Larger": "Más grande" /* #3900 */ },
  pt: { "GeoStrix Help": "Ajuda do GeoStrix", "Wallaby underground gold, WA (98 drillholes, upholes)": "Ouro subterrâneo de Wallaby, WA (98 furos, ascendentes)", "User manual (online)": "Manual do usuário (online)", "Mine Design": "Projeto de mina", "StrixViewer": "StrixViewer", "Geological Mapping": "Mapeamento geológico", "3D Modelling": "Modelagem 3D", "Geochem": "Geoquímica", "Geophysics": "Geofísica", "Targeting": "Alvos", "Maps": "Mapas", "Layout": "Prancha", "Save": "Salvar", "All Files": "Todos os arquivos", "Open Sample Project": "Abrir projeto de exemplo", "Harry property (37 drillholes, assays)": "Propriedade Harry (37 furos, análises)", "Woodjam (19 drillholes, IP lines, ZTEM)": "Woodjam (19 furos, linhas de IP, ZTEM)", "Perk-Rocky (geological mapping, no drillholes)": "Perk-Rocky (mapeamento geológico, sem furos)", "Silvertip (9 deep drillholes, soils, streams)": "Silvertip (9 furos profundos, solos, sedimentos)", "WA palaeochannel uranium (430 drillholes, gamma log)": "Urânio em paleocanal da Austrália Ocidental (430 furos, perfil gama)", "Mount Raymond (geological mapping, Yukon, no drillholes)": "Mount Raymond (mapeamento geológico, Yukon, sem furos)", "WA bedded iron (147 drillholes, downhole logs, magnetics)": "Ferro acamadado da Austrália Ocidental (147 furos, perfis de poço, magnetometria)", "WA lead-silver-zinc (99 drillholes, assays)": "Chumbo-prata-zinco da Austrália Ocidental (99 furos, análises)", "WA zinc-copper (32 drillholes, soils, streams)": "Zinco-cobre da Austrália Ocidental (32 furos, solos, sedimentos de corrente)", "Edinburgh Park, Queensland (23 drillholes, soils, IP, magnetics)": "Edinburgh Park, Queensland (23 furos, solos, IP, magnetometria)", "Cloncurry, Queensland (5 drillholes, soils, mapping, EM, IP)": "Cloncurry, Queensland (5 furos, solos, mapeamento, EM, IP)", "Altia South, Queensland (9 drillholes, downhole EM)": "Altia South, Queensland (9 furos, EM de furo)", "Black Mountain, Queensland (24 drillholes, IP, magnetics)": "Black Mountain, Queensland (24 furos, IP, magnetometria)", "Carbo Creek, Queensland (3 drillholes, IP, ground EM)": "Carbo Creek, Queensland (3 furos, IP, EM terrestre)", "WA lode gold (66 drillholes, oriented structures)": "Ouro filoniano da Austrália Ocidental (66 furos, estruturas orientadas)", "Macpass zinc-lead-silver, Yukon (559 drillholes, assays, bulk density)": "Zinco-chumbo-prata de Macpass, Yukon (559 furos, análises, densidade aparente)", "Central Lapland, Finland (bedrock map, rock geochemistry, no drillholes)": "Lapônia Central, Finlândia (mapa do embasamento, geoquímica de rochas, sem furos)", "Rouyn-Noranda, Quebec (geology, structures, 280 logged drillholes)": "Rouyn-Noranda, Quebec (geologia, estruturas, 280 furos descritos)", "Century zinc-lead-silver, Queensland (37 drillholes, soils, magnetics)": "Zinco-chumbo-prata de Century, Queensland (37 furos, solos, magnetometria)", "Blake River gravity (7,810 stations, no drillholes)": "Gravimetria de Blake River (7.810 estações, sem furos)", "Osborne magnetics, Queensland (point survey and grid, no drillholes)": "Magnetometria de Osborne, Queensland (levantamento de pontos e malha, sem furos)", "GeoMet drillholes (118 holes, 18 elements, local grid)": "Furos GeoMet (118 furos, 18 elementos, malha local)", "File": "Arquivo", "New Project": "Novo projeto", "Open Project…": "Abrir projeto…", "Save Project": "Salvar projeto", "Save Project As…": "Salvar projeto como…", "Import CSV…": "Importar CSV…", "Import Assays…": "Importar análises…", "Import pXRF…": "Importar pXRF…", "Export PDF…": "Exportar PDF…", "Export Project as KMZ…": "Exportar projeto como KMZ…", "Export Project as Geoscience ANALYST (.geoh5)…": "Exportar projeto como Geoscience ANALYST (.geoh5)…", "Export Project as OMF (.omf)…": "Exportar projeto como OMF (.omf)…", "Edit": "Editar", "Undo": "Desfazer", "Redo": "Refazer", "View": "Exibir", "Tools": "Ferramentas", "Draw a cross-section": "Desenhar uma seção", "Project CRS (Cartography)…": "SRC do projeto (Cartografia)…", "Help": "Ajuda", "Keyboard Shortcuts": "Atalhos de teclado", "Tasks…": "Tarefas…", "Find a tool…": "Procurar uma ferramenta…", "Check for Updates at Startup": "Procurar atualizações ao iniciar", "Check for Updates…": "Procurar atualizações…", "Report a Problem…": "Relatar um problema…", "Third-party Licences…": "Licenças de terceiros…", "About GeoStrix": "Sobre o GeoStrix", "AI App Access…": "Acesso de aplicativos de IA…", "Allow an AI app to read this project?": "Permitir que um aplicativo de IA leia este projeto?", "\"{client}\" wants to read the project open in GeoStrix.": "«{client}» quer ler o projeto aberto no GeoStrix.", "It can list holes, assays, logs and sections, and compute grade statistics and best intercepts. It cannot change the project, open files or use any password. What it reads goes to that app's own AI provider, under that provider's terms. You can stop it at any time from the status bar.": "Pode listar furos, análises, registros e seções, e calcular estatísticas de teor e melhores interseções. Não pode alterar o projeto, abrir arquivos nem usar nenhuma senha. O que ele lê vai para o provedor de IA desse aplicativo, sob os termos desse provedor. Você pode interrompê-lo a qualquer momento pela barra de status.", "Allow once": "Permitir uma vez", "Always allow this app": "Permitir sempre este aplicativo", "Don't allow": "Não permitir", "Allow an AI app to read this project and make changes in it?": "Permitir que um aplicativo de IA leia este projeto e faça alterações nele?", "\"{client}\" wants to read the project open in GeoStrix and make changes in it.": "\"{client}\" quer ler o projeto aberto no GeoStrix e fazer alterações nele.", "Allow this AI app to make changes in the project?": "Permitir que este aplicativo de IA faça alterações no projeto?", "\"{client}\" already reads the project open in GeoStrix and now asks to make changes in it.": "\"{client}\" já lê o projeto aberto no GeoStrix e agora pede para fazer alterações nele.", "It can read holes, assays, logs and sections, and it can also colour the holes, show or hide layers, point the view, and add sections, best-intercept sets and Layout pages. Each change shows in GeoStrix and is one step of Undo. It cannot delete or overwrite anything, save the project, open files or use any password, and each download is asked for here, every time. What it reads goes to that app's own AI provider, under that provider's terms. You can stop it at any time from the status bar.": "Pode ler furos, análises, registros e seções, e também colorir os furos, mostrar ou ocultar camadas, apontar a vista e adicionar seções, conjuntos de melhores interseções e pranchas. Cada alteração aparece no GeoStrix e é um passo de Desfazer. Não pode apagar nem sobrescrever nada, salvar o projeto, abrir arquivos nem usar nenhuma senha, e cada download é perguntado aqui, todas as vezes. O que ele lê vai para o provedor de IA desse aplicativo, sob os termos desse provedor. Você pode interrompê-lo a qualquer momento pela barra de status.", "Download for the AI app?": "Baixar para o aplicativo de IA?", "\"{client}\" asks GeoStrix to download Copernicus GLO-30 terrain over the project area, from copernicus-dem-30m.s3.amazonaws.com.": "\"{client}\" pede ao GeoStrix para baixar o terreno Copernicus GLO-30 sobre a área do projeto, de copernicus-dem-30m.s3.amazonaws.com.", "\"{client}\" asks GeoStrix to download the latest clear Sentinel-2 satellite image over the project area, from earth-search.aws.element84.com and sentinel-cogs.s3.us-west-2.amazonaws.com.": "\"{client}\" pede ao GeoStrix para baixar a imagem de satélite Sentinel-2 sem nuvens mais recente sobre a área do projeto, de earth-search.aws.element84.com e sentinel-cogs.s3.us-west-2.amazonaws.com.", "Only the area's location is sent (its corners and the tiles that cover it), nothing else of the project. A download is asked for every time.": "Só a localização da área é enviada (seus cantos e os blocos que a cobrem), nada mais do projeto. Cada download é perguntado, todas as vezes.", "Download": "Baixar", "Don't download": "Não baixar" /* #3932 */, "Background colour…": "Cor de fundo…", "Text size": "Tamanho do texto", "Normal": "Normal", "Large": "Grande", "Larger": "Maior" /* #3900 */ },
  fr: { "GeoStrix Help": "Aide de GeoStrix", "Wallaby underground gold, WA (98 drillholes, upholes)": "Or souterrain de Wallaby, WA (98 sondages, montants)", "User manual (online)": "Manuel d'utilisation (en ligne)", "Mine Design": "Conception minière", "StrixViewer": "StrixViewer", "Geological Mapping": "Cartographie géologique", "3D Modelling": "Modélisation 3D", "Geochem": "Géochimie", "Geophysics": "Géophysique", "Targeting": "Ciblage", "Maps": "Cartes", "Layout": "Mise en page", "Save": "Enregistrer", "All Files": "Tous les fichiers", "Open Sample Project": "Ouvrir un projet exemple", "Harry property (37 drillholes, assays)": "Propriété Harry (37 sondages, teneurs)", "Woodjam (19 drillholes, IP lines, ZTEM)": "Woodjam (19 sondages, lignes PP, ZTEM)", "Perk-Rocky (geological mapping, no drillholes)": "Perk-Rocky (cartographie géologique, sans sondages)", "Silvertip (9 deep drillholes, soils, streams)": "Silvertip (9 sondages profonds, sols, sédiments)", "WA palaeochannel uranium (430 drillholes, gamma log)": "Uranium de paléochenal, Australie-Occidentale (430 sondages, diagraphie gamma)", "Mount Raymond (geological mapping, Yukon, no drillholes)": "Mount Raymond (cartographie géologique, Yukon, sans sondages)", "WA bedded iron (147 drillholes, downhole logs, magnetics)": "Fer stratifié d'Australie-Occidentale (147 sondages, diagraphies, magnétisme)", "WA lead-silver-zinc (99 drillholes, assays)": "Plomb-argent-zinc d'Australie-Occidentale (99 sondages, analyses)", "WA zinc-copper (32 drillholes, soils, streams)": "Zinc-cuivre d'Australie-Occidentale (32 sondages, sols, sédiments de ruisseau)", "Edinburgh Park, Queensland (23 drillholes, soils, IP, magnetics)": "Edinburgh Park, Queensland (23 sondages, sols, PP, magnétisme)", "Cloncurry, Queensland (5 drillholes, soils, mapping, EM, IP)": "Cloncurry, Queensland (5 sondages, sols, cartographie, EM, PP)", "Altia South, Queensland (9 drillholes, downhole EM)": "Altia South, Queensland (9 sondages, EM en sondage)", "Black Mountain, Queensland (24 drillholes, IP, magnetics)": "Black Mountain, Queensland (24 sondages, PP, magnétisme)", "Carbo Creek, Queensland (3 drillholes, IP, ground EM)": "Carbo Creek, Queensland (3 sondages, PP, EM au sol)", "WA lode gold (66 drillholes, oriented structures)": "Or filonien d'Australie-Occidentale (66 sondages, structures orientées)", "Macpass zinc-lead-silver, Yukon (559 drillholes, assays, bulk density)": "Zinc-plomb-argent de Macpass, Yukon (559 sondages, analyses, masse volumique apparente)", "Central Lapland, Finland (bedrock map, rock geochemistry, no drillholes)": "Laponie centrale, Finlande (carte du substratum, géochimie des roches, sans sondages)", "Rouyn-Noranda, Quebec (geology, structures, 280 logged drillholes)": "Rouyn-Noranda, Québec (géologie, structures, 280 forages avec logs)", "Century zinc-lead-silver, Queensland (37 drillholes, soils, magnetics)": "Zinc-plomb-argent de Century, Queensland (37 sondages, sols, magnétisme)", "Blake River gravity (7,810 stations, no drillholes)": "Gravimétrie de Blake River (7 810 stations, sans sondages)", "Osborne magnetics, Queensland (point survey and grid, no drillholes)": "Magnétisme de la mine Osborne, Queensland (levé de points et grille, sans sondages)", "GeoMet drillholes (118 holes, 18 elements, local grid)": "Sondages GeoMet (118 sondages, 18 éléments, carroyage local)","File": "Fichier", "New Project": "Nouveau projet", "Open Project…": "Ouvrir un projet…", "Save Project": "Enregistrer le projet", "Save Project As…": "Enregistrer le projet sous…", "Import CSV…": "Importer un CSV…", "Import Assays…": "Importer des analyses…", "Import pXRF…": "Importer du pXRF…", "Export PDF…": "Exporter en PDF…", "Export Project as KMZ…": "Exporter le projet en KMZ…", "Export Project as Geoscience ANALYST (.geoh5)…": "Exporter le projet au format Geoscience ANALYST (.geoh5)…", "Export Project as OMF (.omf)…": "Exporter le projet au format OMF (.omf)…", "Edit": "Édition", "Undo": "Annuler", "Redo": "Rétablir", "View": "Affichage", "Tools": "Outils", "Draw a cross-section": "Tracer une coupe", "Project CRS (Cartography)…": "SCR du projet (cartographie)…", "Help": "Aide", "Keyboard Shortcuts": "Raccourcis clavier", "Tasks…": "Tâches…", "Find a tool…": "Chercher un outil…", "Check for Updates at Startup": "Rechercher les mises à jour au démarrage", "Check for Updates…": "Rechercher les mises à jour…", "Report a Problem…": "Signaler un problème…", "Third-party Licences…": "Licences tierces…", "About GeoStrix": "À propos de GeoStrix", "AI App Access…": "Accès des applications d'IA…", "Allow an AI app to read this project?": "Autoriser une application d'IA à lire ce projet ?", "\"{client}\" wants to read the project open in GeoStrix.": "« {client} » veut lire le projet ouvert dans GeoStrix.", "It can list holes, assays, logs and sections, and compute grade statistics and best intercepts. It cannot change the project, open files or use any password. What it reads goes to that app's own AI provider, under that provider's terms. You can stop it at any time from the status bar.": "Elle peut lister les sondages, les analyses, les logs et les coupes, et calculer des statistiques de teneur et les meilleures intersections. Elle ne peut pas modifier le projet, ouvrir des fichiers ni utiliser un mot de passe. Ce qu'elle lit part chez le fournisseur d'IA de cette application, selon les conditions de ce fournisseur. Vous pouvez l'arrêter à tout moment depuis la barre d'état.", "Allow once": "Autoriser une fois", "Always allow this app": "Toujours autoriser cette application", "Don't allow": "Ne pas autoriser", "Allow an AI app to read this project and make changes in it?": "Autoriser une application d'IA à lire ce projet et à y apporter des modifications ?", "\"{client}\" wants to read the project open in GeoStrix and make changes in it.": "« {client} » veut lire le projet ouvert dans GeoStrix et y apporter des modifications.", "Allow this AI app to make changes in the project?": "Autoriser cette application d'IA à modifier le projet ?", "\"{client}\" already reads the project open in GeoStrix and now asks to make changes in it.": "« {client} » lit déjà le projet ouvert dans GeoStrix et demande maintenant à y apporter des modifications.", "It can read holes, assays, logs and sections, and it can also colour the holes, show or hide layers, point the view, and add sections, best-intercept sets and Layout pages. Each change shows in GeoStrix and is one step of Undo. It cannot delete or overwrite anything, save the project, open files or use any password, and each download is asked for here, every time. What it reads goes to that app's own AI provider, under that provider's terms. You can stop it at any time from the status bar.": "Elle peut lire les sondages, les analyses, les logs et les coupes, et aussi colorer les sondages, afficher ou masquer des couches, orienter la vue, et ajouter des coupes, des jeux de meilleures intersections et des pages de mise en page. Chaque modification s'affiche dans GeoStrix et correspond à une étape d'Annuler. Elle ne peut rien supprimer ni écraser, ni enregistrer le projet, ouvrir des fichiers ou utiliser un mot de passe, et chaque téléchargement est demandé ici, à chaque fois. Ce qu'elle lit part chez le fournisseur d'IA de cette application, selon les conditions de ce fournisseur. Vous pouvez l'arrêter à tout moment depuis la barre d'état.", "Download for the AI app?": "Télécharger pour l'application d'IA ?", "\"{client}\" asks GeoStrix to download Copernicus GLO-30 terrain over the project area, from copernicus-dem-30m.s3.amazonaws.com.": "« {client} » demande à GeoStrix de télécharger le terrain Copernicus GLO-30 sur la zone du projet, depuis copernicus-dem-30m.s3.amazonaws.com.", "\"{client}\" asks GeoStrix to download the latest clear Sentinel-2 satellite image over the project area, from earth-search.aws.element84.com and sentinel-cogs.s3.us-west-2.amazonaws.com.": "« {client} » demande à GeoStrix de télécharger la plus récente image satellite Sentinel-2 dégagée sur la zone du projet, depuis earth-search.aws.element84.com et sentinel-cogs.s3.us-west-2.amazonaws.com.", "Only the area's location is sent (its corners and the tiles that cover it), nothing else of the project. A download is asked for every time.": "Seul l'emplacement de la zone est envoyé (ses coins et les tuiles qui la couvrent), rien d'autre du projet. Chaque téléchargement est demandé, à chaque fois.", "Download": "Télécharger", "Don't download": "Ne pas télécharger" /* #3932 */, "Background colour…": "Couleur de fond…", "Text size": "Taille du texte", "Normal": "Normal", "Large": "Grand", "Larger": "Plus grand" /* #3900 */ },
  ar: { "GeoStrix Help": "مساعدة GeoStrix", "Wallaby underground gold, WA (98 drillholes, upholes)": "ذهب تحت الأرض في Wallaby، WA (98 ثقبًا، صاعدة)", "User manual (online)": "دليل المستخدم (على الإنترنت)", "Mine Design": "تصميم المنجم", "StrixViewer": "StrixViewer", "Geological Mapping": "رسم الخرائط الجيولوجية", "3D Modelling": "النمذجة ثلاثية الأبعاد", "Geochem": "الجيوكيمياء", "Geophysics": "الجيوفيزياء", "Targeting": "الاستهداف", "Maps": "الخرائط", "Layout": "التخطيط", "Save": "حفظ", "All Files": "كل الملفات", "Open Sample Project": "فتح مشروع نموذجي", "Harry property (37 drillholes, assays)": "ملكية هاري (37 ثقب حفر، تحاليل)", "Woodjam (19 drillholes, IP lines, ZTEM)": "وودجام (19 ثقب حفر، خطوط IP، ZTEM)", "Perk-Rocky (geological mapping, no drillholes)": "بيرك-روكي (رسم خرائط جيولوجية، بلا ثقوب)", "Silvertip (9 deep drillholes, soils, streams)": "سيلفرتيب (9 ثقوب عميقة، تربة، رواسب)", "WA palaeochannel uranium (430 drillholes, gamma log)": "يورانيوم القناة القديمة، أستراليا الغربية (430 ثقباً، تسجيل غاما)", "Mount Raymond (geological mapping, Yukon, no drillholes)": "Mount Raymond (خريطة جيولوجية، يوكون، بلا ثقوب حفر)", "WA bedded iron (147 drillholes, downhole logs, magnetics)": "حديد طبقي، أستراليا الغربية (147 ثقباً، تسجيلات آبار، مغناطيسية)", "WA lead-silver-zinc (99 drillholes, assays)": "رصاص-فضة-زنك، أستراليا الغربية (99 ثقباً، تحاليل)", "WA zinc-copper (32 drillholes, soils, streams)": "زنك-نحاس، أستراليا الغربية (32 ثقباً، تربة، رواسب مجارٍ)", "Edinburgh Park, Queensland (23 drillholes, soils, IP, magnetics)": "إدنبرة بارك، كوينزلاند (23 ثقب حفر، تربة، IP، مغناطيسية)", "Cloncurry, Queensland (5 drillholes, soils, mapping, EM, IP)": "كلونكوري، كوينزلاند (5 ثقوب حفر، تربة، خرائط، EM، IP)", "Altia South, Queensland (9 drillholes, downhole EM)": "ألتيا ساوث، كوينزلاند (9 ثقوب حفر، EM داخل الثقب)", "Black Mountain, Queensland (24 drillholes, IP, magnetics)": "بلاك ماونتن، كوينزلاند (24 ثقب حفر، IP، مغناطيسية)", "Carbo Creek, Queensland (3 drillholes, IP, ground EM)": "كارْبو كريك، كوينزلاند (3 ثقوب حفر، IP، EM أرضي)", "WA lode gold (66 drillholes, oriented structures)": "ذهب عرقي، أستراليا الغربية (66 ثقباً، بُنى موجّهة)", "Macpass zinc-lead-silver, Yukon (559 drillholes, assays, bulk density)": "زنك-رصاص-فضة ماكباس، يوكون (559 ثقباً، تحاليل، كثافة ظاهرية)", "Central Lapland, Finland (bedrock map, rock geochemistry, no drillholes)": "لابلاند الوسطى، فنلندا (خريطة صخور الأساس، جيوكيمياء الصخور، بلا ثقوب حفر)", "Rouyn-Noranda, Quebec (geology, structures, 280 logged drillholes)": "Rouyn-Noranda، كيبيك (جيولوجيا، بُنى، 280 ثقب حفر بسجلاته)", "Century zinc-lead-silver, Queensland (37 drillholes, soils, magnetics)": "زنك-رصاص-فضة Century، كوينزلاند (37 ثقباً، تربة، مغناطيسية)", "Blake River gravity (7,810 stations, no drillholes)": "جاذبية Blake River (7,810 محطة، بلا ثقوب حفر)", "Osborne magnetics, Queensland (point survey and grid, no drillholes)": "مغناطيسية أوزبورن، كوينزلاند (مسح نقاط وشبكة، بلا ثقوب حفر)", "GeoMet drillholes (118 holes, 18 elements, local grid)": "ثقوب GeoMet (118 ثقبًا، 18 عنصرًا، شبكة محلية)","File": "ملف", "New Project": "مشروع جديد", "Open Project…": "فتح مشروع…", "Save Project": "حفظ المشروع", "Save Project As…": "حفظ المشروع باسم…", "Import CSV…": "استيراد CSV…", "Import Assays…": "استيراد التحاليل…", "Import pXRF…": "استيراد pXRF…", "Export PDF…": "تصدير PDF…", "Export Project as KMZ…": "تصدير المشروع بصيغة KMZ…", "Export Project as Geoscience ANALYST (.geoh5)…": "تصدير المشروع بصيغة Geoscience ANALYST (.geoh5)…", "Export Project as OMF (.omf)…": "تصدير المشروع بصيغة OMF (.omf)…", "Edit": "تحرير", "Undo": "تراجع", "Redo": "إعادة", "View": "عرض", "Tools": "أدوات", "Draw a cross-section": "رسم مقطع عرضي", "Project CRS (Cartography)…": "نظام إحداثيات المشروع (الخرائط)…", "Help": "مساعدة", "Keyboard Shortcuts": "اختصارات لوحة المفاتيح", "Tasks…": "المهام…", "Find a tool…": "البحث عن أداة…", "Check for Updates at Startup": "التحقق من التحديثات عند بدء التشغيل", "Check for Updates…": "التحقق من التحديثات…", "Report a Problem…": "الإبلاغ عن مشكلة…", "Third-party Licences…": "تراخيص الجهات الخارجية…", "About GeoStrix": "حول GeoStrix", "AI App Access…": "وصول تطبيقات الذكاء الاصطناعي…", "Allow an AI app to read this project?": "هل تسمح لتطبيق ذكاء اصطناعي بقراءة هذا المشروع؟", "\"{client}\" wants to read the project open in GeoStrix.": "يريد «{client}» قراءة المشروع المفتوح في GeoStrix.", "It can list holes, assays, logs and sections, and compute grade statistics and best intercepts. It cannot change the project, open files or use any password. What it reads goes to that app's own AI provider, under that provider's terms. You can stop it at any time from the status bar.": "يمكنه سرد الثقوب والتحاليل والسجلات والمقاطع، وحساب إحصاءات العيار وأفضل التقاطعات. لا يمكنه تغيير المشروع أو فتح الملفات أو استخدام أي كلمة مرور. ما يقرؤه يذهب إلى مزوّد الذكاء الاصطناعي الخاص بذلك التطبيق وفق شروط ذلك المزوّد. يمكنك إيقافه في أي وقت من شريط الحالة.", "Allow once": "السماح مرة واحدة", "Always allow this app": "السماح دائمًا لهذا التطبيق", "Don't allow": "عدم السماح", "Allow an AI app to read this project and make changes in it?": "هل تسمح لتطبيق ذكاء اصطناعي بقراءة هذا المشروع وإجراء تغييرات فيه؟", "\"{client}\" wants to read the project open in GeoStrix and make changes in it.": "يريد \"{client}\" قراءة المشروع المفتوح في GeoStrix وإجراء تغييرات فيه.", "Allow this AI app to make changes in the project?": "هل تسمح لهذا التطبيق بإجراء تغييرات في المشروع؟", "\"{client}\" already reads the project open in GeoStrix and now asks to make changes in it.": "يقرأ \"{client}\" المشروع المفتوح في GeoStrix بالفعل ويطلب الآن إجراء تغييرات فيه.", "It can read holes, assays, logs and sections, and it can also colour the holes, show or hide layers, point the view, and add sections, best-intercept sets and Layout pages. Each change shows in GeoStrix and is one step of Undo. It cannot delete or overwrite anything, save the project, open files or use any password, and each download is asked for here, every time. What it reads goes to that app's own AI provider, under that provider's terms. You can stop it at any time from the status bar.": "يمكنه قراءة الثقوب والتحاليل والسجلات والمقاطع، ويمكنه أيضًا تلوين الثقوب وإظهار الطبقات أو إخفاؤها وتوجيه العرض وإضافة مقاطع ومجموعات أفضل التقاطعات وصفحات التخطيط. يظهر كل تغيير في GeoStrix ويمثّل خطوة تراجع واحدة. لا يمكنه حذف أي شيء أو الكتابة فوقه أو حفظ المشروع أو فتح الملفات أو استخدام أي كلمة مرور، ويُطلب إذنك هنا لكل تنزيل في كل مرة. ما يقرؤه يذهب إلى مزوّد الذكاء الاصطناعي الخاص بذلك التطبيق وفق شروط ذلك المزوّد. يمكنك إيقافه في أي وقت من شريط الحالة.", "Download for the AI app?": "هل تريد التنزيل لتطبيق الذكاء الاصطناعي؟", "\"{client}\" asks GeoStrix to download Copernicus GLO-30 terrain over the project area, from copernicus-dem-30m.s3.amazonaws.com.": "يطلب \"{client}\" من GeoStrix تنزيل تضاريس Copernicus GLO-30 فوق منطقة المشروع من copernicus-dem-30m.s3.amazonaws.com.", "\"{client}\" asks GeoStrix to download the latest clear Sentinel-2 satellite image over the project area, from earth-search.aws.element84.com and sentinel-cogs.s3.us-west-2.amazonaws.com.": "يطلب \"{client}\" من GeoStrix تنزيل أحدث صورة صافية من القمر الصناعي Sentinel-2 فوق منطقة المشروع من earth-search.aws.element84.com وsentinel-cogs.s3.us-west-2.amazonaws.com.", "Only the area's location is sent (its corners and the tiles that cover it), nothing else of the project. A download is asked for every time.": "لا يُرسل إلا موقع المنطقة (زواياها والبلاطات التي تغطيها)، ولا شيء آخر من المشروع. يُطلب إذنك لكل تنزيل في كل مرة.", "Download": "تنزيل", "Don't download": "عدم التنزيل" /* #3932 */, "Background colour…": "لون الخلفية…", "Text size": "حجم النص", "Normal": "عادي", "Large": "كبير", "Larger": "أكبر" /* #3900 */ },
};
let menuLang = null;
const MANUAL_DIRS = { es: "es/", pt: "pt-br/", fr: "fr/", ar: "ar/" }; // TASKS.csv #4321 — the language's folder on the site (English is the root)
const L = (text) => MENU_TR[menuLang ?? (menuLang = readPrefs().language || "en")]?.[text] || text;
// TASKS.csv #3900 — the View menu's Text size items show the renderer's setting (lib/textSize.js tells it at start and on every change); a click
// sends it back as "text-size:<id>", so the setting itself lives in one place, the renderer's local storage
let menuTextSize = "large";
ipcMain.on("set-text-size", (_e, size) => {
  if (!["normal", "large", "larger"].includes(size) || size === menuTextSize) return;
  menuTextSize = size;
  buildMenu();
});
ipcMain.on("set-language", (_e, code) => {
  if (!["en", "es", "pt", "fr", "ar"].includes(code) || code === menuLang) return;
  menuLang = code;
  writePrefs({ language: code });
  buildMenu();
});

function buildMenu() {
  const template = [
    {
      label: L("File"),
      submenu: [
        { label: L("New Project"), accelerator: "CmdOrCtrl+N", click: () => mainWindow?.webContents.send("menu", "new-project") },
        { label: L("Open Project…"), accelerator: "CmdOrCtrl+O", click: () => mainWindow?.webContents.send("menu", "open-project") },
        // TASKS.csv #1120 — the bundled samples were reachable only from an empty project's 3D View card
        // TASKS.csv #3100 — the BC samples are not shipped: one not on this computer opens with "…" (it asks to download it first);
        // #4322 — Woodjam too, from the copy GeoStrix hosts (it was listed only where bundled: its ARIS package is 1.94 GB)
        { label: L("Open Sample Project"), submenu: ((st) => [
          { label: L("WA lode gold (66 drillholes, oriented structures)"), click: () => mainWindow?.webContents.send("menu", "sample:wa_gold") }, // TASKS.csv #3107
          { label: L("Macpass zinc-lead-silver, Yukon (559 drillholes, assays, bulk density)"), click: () => mainWindow?.webContents.send("menu", "sample:yk_macpass") }, // TASKS.csv #3496
          { label: L("Century zinc-lead-silver, Queensland (37 drillholes, soils, magnetics)"), click: () => mainWindow?.webContents.send("menu", "sample:qld_century") }, // TASKS.csv #3107
          { label: L("WA bedded iron (147 drillholes, downhole logs, magnetics)"), click: () => mainWindow?.webContents.send("menu", "sample:wa_iron") }, // TASKS.csv #3107
          { label: L("WA zinc-copper (32 drillholes, soils, streams)"), click: () => mainWindow?.webContents.send("menu", "sample:wa_zinc_copper") }, // TASKS.csv #3107
          { label: L("Wallaby underground gold, WA (98 drillholes, upholes)"), click: () => mainWindow?.webContents.send("menu", "sample:wa_wallaby") }, // TASKS.csv #5457
          { label: L("Edinburgh Park, Queensland (23 drillholes, soils, IP, magnetics)"), click: () => mainWindow?.webContents.send("menu", "sample:gsq_edinburgh_park") }, // TASKS.csv #4056
          { label: L("Cloncurry, Queensland (5 drillholes, soils, mapping, EM, IP)"), click: () => mainWindow?.webContents.send("menu", "sample:gsq_cloncurry") }, // TASKS.csv #4056
          { label: L("Altia South, Queensland (9 drillholes, downhole EM)"), click: () => mainWindow?.webContents.send("menu", "sample:gsq_altia_south") }, // TASKS.csv #4056
          { label: L("Black Mountain, Queensland (24 drillholes, IP, magnetics)"), click: () => mainWindow?.webContents.send("menu", "sample:gsq_black_mountain") }, // TASKS.csv #4056
          { label: L("Carbo Creek, Queensland (3 drillholes, IP, ground EM)"), click: () => mainWindow?.webContents.send("menu", "sample:gsq_carbo_creek") }, // TASKS.csv #4056
          { label: L("Silvertip (9 deep drillholes, soils, streams)") + (st.silvertip === "missing" ? "…" : ""), click: () => mainWindow?.webContents.send("menu", "sample:silvertip") }, // TASKS.csv #1346
          { label: L("Harry property (37 drillholes, assays)") + (st.harry === "missing" ? "…" : ""), click: () => mainWindow?.webContents.send("menu", "sample:harry") },
          { label: L("Woodjam (19 drillholes, IP lines, ZTEM)") + (st.woodjam === "missing" ? "…" : ""), click: () => mainWindow?.webContents.send("menu", "sample:woodjam") },
          { label: L("Rouyn-Noranda, Quebec (geology, structures, 280 logged drillholes)"), click: () => mainWindow?.webContents.send("menu", "sample:qc_rouyn_noranda") }, // TASKS.csv #3107
          { label: L("WA lead-silver-zinc (99 drillholes, assays)"), click: () => mainWindow?.webContents.send("menu", "sample:wa_lead_zinc") }, // TASKS.csv #3107
          { label: L("WA palaeochannel uranium (430 drillholes, gamma log)"), click: () => mainWindow?.webContents.send("menu", "sample:wa_uranium") }, // TASKS.csv #2168
          { label: L("Mount Raymond (geological mapping, Yukon, no drillholes)"), click: () => mainWindow?.webContents.send("menu", "sample:mount_raymond") }, // TASKS.csv #3107
          { label: L("Perk-Rocky (geological mapping, no drillholes)") + (st.perk === "missing" ? "…" : ""), click: () => mainWindow?.webContents.send("menu", "sample:perk") },
          { label: L("Central Lapland, Finland (bedrock map, rock geochemistry, no drillholes)"), click: () => mainWindow?.webContents.send("menu", "sample:fi_lapland") }, // TASKS.csv #3107
          { label: L("Blake River gravity (7,810 stations, no drillholes)"), click: () => mainWindow?.webContents.send("menu", "sample:blake") }, // TASKS.csv #2829
          { label: L("Osborne magnetics, Queensland (point survey and grid, no drillholes)"), click: () => mainWindow?.webContents.send("menu", "sample:osborne") }, // TASKS.csv #2006
          { label: L("GeoMet drillholes (118 holes, 18 elements, local grid)"), click: () => mainWindow?.webContents.send("menu", "sample:geomet") }, // TASKS.csv #2006
        ])((() => { try { return sampleStatus(); } catch (_) { return {}; } })()) },
        { label: L("Save Project"), accelerator: "CmdOrCtrl+S", click: () => mainWindow?.webContents.send("menu", "save-project") }, // #553 — to its own file
        { label: L("Save Project As…"), accelerator: "CmdOrCtrl+Shift+S", click: () => mainWindow?.webContents.send("menu", "save-project-as") },
        { type: "separator" },
        { label: L("Import CSV…"), accelerator: "CmdOrCtrl+I", click: () => sendMenuWithGesture("import-csv") }, // #565 — the current tab's import
        { label: L("Import Assays…"), click: () => sendMenuWithGesture("import-assays") },
        { label: L("Import pXRF…"), click: () => sendMenuWithGesture("import-pxrf") },
        { type: "separator" },
        { label: L("Export PDF…"), accelerator: "CmdOrCtrl+P", click: () => mainWindow?.webContents.send("menu", "export-pdf") },
        { label: L("Export Project as KMZ…"), click: () => sendMenuWithGesture("export-kmz") }, // TASKS.csv #3068 — opens a save dialog
        { label: L("Export Project as Geoscience ANALYST (.geoh5)…"), click: () => sendMenuWithGesture("export-geoh5") }, // TASKS.csv #1993 (export step)
        { label: L("Export Project as OMF (.omf)…"), click: () => sendMenuWithGesture("export-omf") }, // TASKS.csv #3617
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      // TASKS.csv #31 — deliberately NO keyboard accelerator on these two. Electron menu accelerators
      // are global-to-the-window and would win over a focused <input>'s own native Ctrl+Z text-undo
      // (of which this app has many — search fields, name fields, the layout text tool, etc.), which
      // would be a much worse regression than not having a menu shortcut for app-level undo. The real
      // Ctrl+Z/Ctrl+Shift+Z handling lives in App.jsx's own keydown listener instead, which can check
      // document.activeElement and defer to native text-undo when a text field has focus — something
      // a Menu accelerator has no way to do. These items exist for menu discoverability/mouse use only.
      label: L("Edit"),
      submenu: [
        // TASKS.csv #1087 — the shortcut shown in the menu, but not registered (registerAccelerator: false), so a text
        // field keeps its own Ctrl+Z (#31)
        { label: L("Undo"), accelerator: "CmdOrCtrl+Z", registerAccelerator: false, click: () => mainWindow?.webContents.send("menu", "undo") },
        { label: L("Redo"), accelerator: "CmdOrCtrl+Shift+Z", registerAccelerator: false, click: () => mainWindow?.webContents.send("menu", "redo") },
        { type: "separator" },
        // TASKS.csv #3966 — the 3D view's background (white by default); the view's right-click menu has it too
        { label: L("Background colour…"), click: () => mainWindow?.webContents.send("menu", "background-colour") },
      ],
    },
    {
      label: L("View"),
      submenu: [
        // TASKS.csv #32 — module-switch accelerators (Ctrl/Cmd+1..4). Previously these four had no
        // keyboard shortcut at all despite being the most-used navigation in the app; added now partly
        // because a "keyboard shortcuts reference" that only had 5 shortcuts to list would barely be
        // worth its own menu entry — these round it out into something actually useful to reference.
        // TASKS.csv #565 — Ctrl+1..9 in the TAB STRIP's order (was 4 of 8 tabs, and Ctrl+2 was the third tab). TASKS.csv #3890: the Basic
        // tabs first (StrixViewer, Maps, Layout), then the Advanced ones, as App.jsx draws them (src/lib/moduleTiers.js); test/menu pins the match
        ...[["StrixViewer", "viewer"], ["Maps", "maps"], ["Layout", "layout"], ["Geological Mapping", "surface"] /* #820 */, ["3D Modelling", "modelling"], ["Geochem", "geochem"], ["Geophysics", "geophysics"], ["Targeting", "targeting"], ["Mine Design", "minedesign"] /* TASKS.csv #1341 */]
          .filter(([, id]) => id !== "minedesign" || FEATURES.mineDesign === true) // TASKS.csv #3897 — Mine Design switched off (electron/features.json)
          .map(([label, id], i) => ({ label: L(label), accelerator: `CmdOrCtrl+${i + 1}`, /* L(): #1119 */ click: () => mainWindow?.webContents.send("menu", `module-${id}`) })),
        { label: L("Tasks…"), click: () => mainWindow?.webContents.send("menu", "tasks") }, // TASKS.csv #5213 — the Tasks list
        { label: L("Find a tool…"), accelerator: "CmdOrCtrl+K", click: () => mainWindow?.webContents.send("menu", "find") }, // TASKS.csv #5214 — the command search
        { type: "separator" },
        // TASKS.csv #464 — development builds only. In the installed app Ctrl+R reloaded the renderer with
        // no prompt (a reload never fires the window close guard): every open workspace tab was thrown
        // away, and a running SimPEG job was orphaned in the sidecar (its poller lived in the page) while
        // new jobs got 409. Nothing a user needs, so they are simply not in the packaged menu.
        ...(app.isPackaged ? [] : [{ role: "reload" }, { role: "toggledevtools" }, { type: "separator" }]),
        { role: "resetzoom" }, { role: "zoomin" }, { role: "zoomout" },
        { type: "separator" },
        { label: L("Text size"), submenu: [["Normal", "normal"], ["Large", "large"], ["Larger", "larger"]].map(([label, id]) => ( // TASKS.csv #3900
          { label: L(label), type: "radio", checked: menuTextSize === id, click: () => mainWindow?.webContents.send("menu", `text-size:${id}`) })) },
      ],
    },
    {
      label: L("Tools"),
      submenu: [
        { label: L("Draw a cross-section"), accelerator: "CmdOrCtrl+Shift+C", click: () => mainWindow?.webContents.send("menu", "cross-section") }, // #565 — starts Draw section
        { label: L("Project CRS (Cartography)…"), click: () => mainWindow?.webContents.send("menu", "set-epsg") },
        { label: L("AI App Access…"), click: () => mainWindow?.webContents.send("menu", "ai-access") }, // TASKS.csv #3190
      ],
    },
    {
      label: L("Help"),
      submenu: [
        { label: L("GeoStrix Help"), accelerator: "F1", click: () => mainWindow?.webContents.send("menu", "help") }, // TASKS.csv #1966 — offline help pages
        { label: L("User manual (online)"), click: () => shell.openExternal(`https://geostrix.com/${MANUAL_DIRS[menuLang ?? "en"] || ""}help/`) }, // TASKS.csv #4321 — website/help; MANUAL_DIRS as src/components/ManualLink.jsx
        { label: L("Keyboard Shortcuts"), accelerator: "CmdOrCtrl+/", click: () => mainWindow?.webContents.send("menu", "shortcuts") },
        // TASKS.csv #591 — the startup check is network contact the user didn't start (camp satellite links,
        // firewalled laptops, "offline and private"): it can be switched off; the manual check stays
        { label: L("Check for Updates at Startup"), type: "checkbox", checked: readPrefs().checkUpdatesAtStartup !== false, click: (item) => writePrefs({ checkUpdatesAtStartup: item.checked }) },
        { label: L("Check for Updates…"), click: () => { if (!updateSupport(process.platform).checks) { mainWindow?.webContents.send("updater-event", { event: "error", message: updateSupport(process.platform).message, manual: true }); return; } manualCheckInFlight = true; autoUpdater.checkForUpdates().catch((err) => { manualCheckInFlight = false; mainWindow?.webContents.send("updater-event", { event: "error", message: err.message, manual: true }); }); } },
        // Bug fix while touching this menu: "About GeoStrix" sent a "menu"/"about" action that nothing
        // on the renderer side ever handled — clicking it silently did nothing. Now shares the same
        // modal as the new Keyboard Shortcuts entry (see ShortcutsModal in App.jsx), just opened to a
        // different tab.
        { type: "separator" },
        { label: L("Report a Problem…"), click: () => mainWindow?.webContents.send("menu", "report-problem") }, // TASKS.csv #598
        { label: L("Third-party Licences…"), click: () => mainWindow?.webContents.send("menu", "licenses") }, // TASKS.csv #639
        { label: L("About GeoStrix"), click: () => mainWindow?.webContents.send("menu", "about") },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// TASKS.csv #300 — OpenStreetMap started returning 403 "Access blocked — App is not following the tile
// usage policy" for every basemap tile. One of the three causes was that this app identified itself as
// nothing: Electron sends a default Chrome-like User-Agent, and OSM's tile usage policy requires an
// application to identify itself so they can contact whoever is generating load. An unidentified client
// presenting as a browser is exactly the profile that gets blocked.
//
// This has to happen in the MAIN process. User-Agent is a forbidden header for renderer fetch(), and
// <img> tags — which is how tiles are actually drawn — cannot set headers at all. Consequence worth
// knowing: this only takes effect in the packaged/dev Electron app, NOT in the browser-only vite
// preview, so a plain `npx vite` session still presents as the bare browser.
//
// Scoped to tile hosts rather than set globally via app.userAgentFallback: overriding the UA for every
// request would also change what GitHub's update check and the SRTM proxy send, which nothing asked for.
function setTileUserAgent() {
  const version = app.getVersion();
  const ua = `GeoStrix/${version} (+https://github.com/Matt-Mendes-ai/geostrix)`;
  const filter = {
    urls: [
      "https://tile.openstreetmap.org/*",
      "https://*.tile.openstreetmap.org/*",
      "https://tile.tracestrack.com/*",
      "https://tiles.maps.eox.at/*",
    ],
  };
  session.defaultSession.webRequest.onBeforeSendHeaders(filter, (details, callback) => {
    callback({ requestHeaders: { ...details.requestHeaders, "User-Agent": ua } });
  });
}

// TASKS.csv #556 — one GeoStrix at a time. A second launch (double-click, nothing seems to happen on a slow
// laptop, double-click again) used to start a full second app: both wrote the same userData autosave (the
// last writer won, and either one's autosaveClear deleted the other's only recovery copy), and the second
// one's Python engine could not bind its port, so #353 blamed "another program". Now the second launch just
// brings the first window forward and exits; several projects already live side by side as workspace tabs.
const gotSingleInstanceLock = isDev ? true : app.requestSingleInstanceLock(); // dev: a dev window must start beside an installed GeoStrix
if (!gotSingleInstanceLock) app.quit();
// TASKS.csv #914 — a project file opened from Explorer (double-click, "Open with", a file dropped on the shortcut):
// Windows starts GeoStrix with the file's path on the command line - or, when GeoStrix is already running, hands that
// command line to the running copy through second-instance - and both were ignored, so GeoStrix came up empty. The
// first .json argument that is an existing file is kept here until the window takes it (take-launch-file below).
// TASKS.csv #983 — a queue, not one slot: two files opened together in Explorer (two processes within a second), or a file
// handed over while the window is still starting, were dropped silently
const pendingLaunchFiles = [];
function launchFileFromArgv(argv) {
  for (const a of (argv || []).slice(1)) {
    if (!a || a.startsWith("-") || !/\.json$/i.test(a)) continue;
    try { const p = path.resolve(a); if (fs.statSync(p).isFile()) return p; } catch { /* not a file */ }
  }
  return null;
}
{ const f = launchFileFromArgv(process.argv); if (f) pendingLaunchFiles.push(f); }
app.on("second-instance", (_e, argv) => {
  const file = launchFileFromArgv(argv); // #914; queued before the window check (#983): the window takes it when ready
  if (file && !pendingLaunchFiles.includes(file)) pendingLaunchFiles.push(file);
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (file) mainWindow.webContents.send("launch-file");
});
// TASKS.csv #5763 — the .bak beside a project this window opened, for the one check an open makes (src/lib/openFindings.js). Read only; a very
// large one is left alone
const MAX_BACKUP_BYTES = 128 * 1024 * 1024;
ipcMain.handle("read-project-backup", async (ev, { filePath, kept }) => { // kept: filePath is a copy a save just kept (#6056)
  try {
    if (kept ? !keptCopies.has(filePath) : !seenFiles.known(seenKey(ev, filePath))) return { ok: false };
    const bak = kept ? filePath : `${filePath}.bak`;
    if ((await fs.promises.stat(bak)).size > MAX_BACKUP_BYTES) return { ok: false };
    return { ok: true, content: await fs.promises.readFile(bak, "utf8") };
  } catch (_) { return { ok: false }; }
});
// #914 — the window asks once it is ready (and again on "launch-file"); the path counts as one the user chose, so
// Save writes back to it, as after File > Open (#553)
ipcMain.handle("take-launch-file", async (ev) => {
  const file = pendingLaunchFiles.shift(); // #983 — one per call; `more` says another is waiting
  if (!file) return { ok: false };
  const more = pendingLaunchFiles.length > 0;
  try {
    const { size } = await fs.promises.stat(file);
    if (size > MAX_OPEN_BYTES) return { ok: false, more, error: `That file is ${Math.round(size / 1048576)} MB — larger than GeoStrix opens (512 MB).` };
    const stamp = await fs.promises.stat(file), bytes = await fs.promises.readFile(file);
    const content = bytes.toString("utf8");
    const version = seenFiles.hold(seenKey(ev, file), file, bytes, stamp); // #5319, #6002
    userChosenPaths.add(pathKey(file));
    return { ok: true, more, filePath: file, content, name: path.basename(file), version };
  } catch (err) { return { ok: false, more, error: err.message }; }
});

// TASKS.csv #1487 — Layout templates kept on this computer for every project (a company title block, logo and furniture):
// one JSON array in userData, never in a project file. The renderer validates each template as it reads it
// (layoutTitleBlock.parseTemplateFile); here only the size, that it is a JSON array, and a write that cannot leave half a file.
const COMPUTER_TEMPLATES_PATH = () => path.join(app.getPath("userData"), "layout-templates.json");
const COMPUTER_TEMPLATES_MAX = 50 * 1024 * 1024;
ipcMain.handle("computer-templates-read", async () => {
  try {
    const st = await fs.promises.stat(COMPUTER_TEMPLATES_PATH());
    if (st.size > COMPUTER_TEMPLATES_MAX) return { ok: false, error: "The templates file on this computer is too large to read." };
    return { ok: true, content: await fs.promises.readFile(COMPUTER_TEMPLATES_PATH(), "utf8") };
  } catch (err) { return err.code === "ENOENT" ? { ok: true, content: "[]" } : { ok: false, error: err.message }; }
});
ipcMain.handle("computer-templates-write", async (_e, content) => {
  if (typeof content !== "string" || content.length > COMPUTER_TEMPLATES_MAX) return { ok: false, error: "Those templates are too large to keep on this computer (50 MB)." };
  try { if (!Array.isArray(JSON.parse(content))) throw new Error("not a list"); } catch { return { ok: false, error: "Not a list of layout templates." }; }
  const tmp = COMPUTER_TEMPLATES_PATH() + ".tmp";
  try { await fs.promises.writeFile(tmp, content, "utf8"); await fs.promises.rename(tmp, COMPUTER_TEMPLATES_PATH()); return { ok: true }; }
  catch (err) { return { ok: false, error: err.message }; }
});

// TASKS.csv #591 — small app preferences that the main process needs before any window exists (userData/prefs.json)
function prefsPath() { return path.join(app.getPath("userData"), "prefs.json"); }
function readPrefs() { try { return JSON.parse(fs.readFileSync(prefsPath(), "utf8")) || {}; } catch { return {}; } }
function writePrefs(patch) { try { fs.writeFileSync(prefsPath(), JSON.stringify({ ...readPrefs(), ...patch }, null, 2)); } catch { /* a read-only profile: the choice lasts this session */ } }

// TASKS.csv #3190 (Matt's decisions, 2026-11-17) — AI App Access: an optional, local, read-only Model Context Protocol server (electron/mcpHost.js), off until the user switches it on, with a
// per-launch token on a named pipe / Unix socket (no TCP port) and the first connection of each AI app asked here, in a native box the window cannot answer.
// TASKS.csv #3995 — the two questions below (allow an AI app to read / change the project, allow its download) are asked in an OS box ON PURPOSE, not the in-app dialog: they are security questions,
// and an OS dialog cannot be drawn, clicked or answered by page content or by a script running in the renderer, which is the whole point of asking there.
let mcpHost = null, mcpAsk = Promise.resolve();
function mcp() {
  if (mcpHost) return mcpHost;
  mcpHost = require("./mcpHost.js").createHost({
    userDataDir: app.getPath("userData"), getWindow: () => mainWindow, readPrefs, writePrefs,
    onStatus: (s) => { try { mainWindow?.webContents.send("mcp-status", s); } catch (_) { /* the window is closing */ } },
    askAllow: (client, opts = {}) => { // one question at a time; the default button is the safe one
      // TASKS.csv #3932 — with 'Allow AI apps to make changes' on, the question says the app may also make changes (opts.changes); an app already reading is asked once more (opts.again)
      const changeText = "\n\n" + L("It can read holes, assays, logs and sections, and it can also colour the holes, show or hide layers, point the view, and add sections, best-intercept sets and Layout pages. Each change shows in GeoStrix and is one step of Undo. It cannot delete or overwrite anything, save the project, open files or use any password, and each download is asked for here, every time. What it reads goes to that app's own AI provider, under that provider's terms. You can stop it at any time from the status bar.");
      const [message, detail] = opts.again ? [L("Allow this AI app to make changes in the project?"), L("\"{client}\" already reads the project open in GeoStrix and now asks to make changes in it.").replace("{client}", client) + changeText]
        : opts.changes ? [L("Allow an AI app to read this project and make changes in it?"), L("\"{client}\" wants to read the project open in GeoStrix and make changes in it.").replace("{client}", client) + changeText]
        : [L("Allow an AI app to read this project?"), L("\"{client}\" wants to read the project open in GeoStrix.").replace("{client}", client) + "\n\n" + L("It can list holes, assays, logs and sections, and compute grade statistics and best intercepts. It cannot change the project, open files or use any password. What it reads goes to that app's own AI provider, under that provider's terms. You can stop it at any time from the status bar.")];
      const run = async () => {
        const r = await dialog.showMessageBox(mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined, { type: "question", title: "GeoStrix", message, detail, buttons: [L("Allow once"), L("Always allow this app"), L("Don't allow")], defaultId: 2, cancelId: 2, noLink: true });
        return r.response === 0 ? "once" : r.response === 1 ? "always" : "refuse";
      };
      mcpAsk = mcpAsk.then(run, run);
      return mcpAsk;
    },
    // TASKS.csv #3932 — a change tool that downloads: asked here every time (no 'always': a download sends the project's location), the safe answer the default
    askNetwork: (client, tool) => {
      const what = tool === "fetch_terrain"
        ? L("\"{client}\" asks GeoStrix to download Copernicus GLO-30 terrain over the project area, from copernicus-dem-30m.s3.amazonaws.com.")
        : L("\"{client}\" asks GeoStrix to download the latest clear Sentinel-2 satellite image over the project area, from earth-search.aws.element84.com and sentinel-cogs.s3.us-west-2.amazonaws.com.");
      const run = async () => {
        const r = await dialog.showMessageBox(mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined, { type: "question", title: "GeoStrix", message: L("Download for the AI app?"), detail: what.replace("{client}", client) + "\n\n" + L("Only the area's location is sent (its corners and the tiles that cover it), nothing else of the project. A download is asked for every time."), buttons: [L("Download"), L("Don't download")], defaultId: 1, cancelId: 1, noLink: true });
        return r.response === 0;
      };
      mcpAsk = mcpAsk.then(run, run);
      return mcpAsk;
    },
    isOnline: () => { try { return require("electron").net.isOnline(); } catch (_) { return true; } },
  });
  return mcpHost;
}
const fromMainWindow = (e) => !!mainWindow && !mainWindow.isDestroyed() && e.sender === mainWindow.webContents; // not a section window
ipcMain.handle("mcp-status", (e) => (fromMainWindow(e) ? mcp().status() : null));
ipcMain.handle("mcp-set-enabled", (e, req) => (fromMainWindow(e) ? mcp().setEnabled(!!req?.on, !!req?.remember) : { ok: false, error: "Not allowed." }));
ipcMain.handle("mcp-stop", (e) => (fromMainWindow(e) ? mcp().setEnabled(false, !!readPrefs().mcp?.remember) : { ok: false, error: "Not allowed." }));
ipcMain.handle("mcp-set-changes", (e, req) => (fromMainWindow(e) ? mcp().setChanges(!!req?.on) : { ok: false, error: "Not allowed." })); // TASKS.csv #3932 — 'Allow AI apps to make changes'
ipcMain.handle("mcp-forget-clients", (e) => (fromMainWindow(e) ? mcp().forgetClients() : { ok: false, error: "Not allowed." }));
ipcMain.on("mcp-respond", (e, msg) => { if (fromMainWindow(e) && mcpHost && Number.isInteger(msg?.id)) mcpHost.respond(msg.id, msg.payload); });
ipcMain.handle("mcp-config", (e) => { // the entry an AI app's config takes (Claude Desktop: claude_desktop_config.json)
  if (!fromMainWindow(e)) return null;
  // TASKS.csv #3925 — on Windows the bridge is the bundled resources\mcp-bridge.ps1 run by Windows PowerShell: the entry used to run this executable as Node
  // (ELECTRON_RUN_AS_NODE), and the packaged build's RunAsNode fuse is OFF (kept off, package.json electronFuses), so the exe booted as a second GUI app and
  // never spoke MCP. The script relays stdin / stdout to the running app's pipe (endpoint.json), byte for byte, and never starts GeoStrix.
  // TASKS.csv #4092 — an installed LINUX copy has the same fuse off, so it gets the plain-Node bridge from a stable folder (electron/platformPaths.js mcpConfigEntry);
  // Windows and a development run are exactly as before
  const { command, args, env, copy } = mcpConfigEntry({ platform: process.platform, packaged: app.isPackaged, resourcesPath: process.resourcesPath, appPath: app.getAppPath(), userData: app.getPath("userData"), execPath: process.execPath });
  for (const [from, to] of copy) { try { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); } catch (err) { console.error("[mcp] could not place the bridge:", err.message); } }
  return { command, args, env, text: JSON.stringify({ mcpServers: { geostrix: { command, args, env } } }, null, 2) };
});

// TASKS.csv #589 — Electron grants every web permission by default (camera, microphone, screen capture,
// geolocation, notifications, clipboard, HID / serial / USB pickers). GeoStrix uses none of them: ALL are refused,
// so a compromised renderer or a hostile page loaded by mistake can't ask for them. The one clipboard use ("Copy
// details") goes through the copy-text IPC below — navigator.clipboard.writeText reaches Electron as a
// "clipboard-read" request, and allowing that would also let a page READ the clipboard.
const ALLOWED_PERMISSIONS = new Set();
ipcMain.handle("copy-text", (_e, text) => { clipboard.writeText(String(text ?? "").slice(0, 1_000_000)); return { ok: true }; });
function lockDownPermissions() {
  const s = session.defaultSession;
  s.setPermissionRequestHandler((_wc, permission, callback) => callback(ALLOWED_PERMISSIONS.has(permission)));
  s.setPermissionCheckHandler((_wc, permission) => ALLOWED_PERMISSIONS.has(permission));
  s.setDevicePermissionHandler(() => false);
}

app.whenReady().then(async () => {
  if (!gotSingleInstanceLock) return; // #556 — quitting; never open a second window
  lockDownPermissions(); // #589
  markRunning(); // TASKS.csv #598 — did the last session end normally?
  setTileUserAgent(); // TASKS.csv #300 — before any window exists, so the first tile request carries it
  if (!isDev) registerAppProtocol(); // #562
  createMainWindow();
  { const m = readPrefs().mcp; if (m?.remember && m?.enabled) mcp().resumeIfRemembered(); } // TASKS.csv #3190 — AI App Access, on again only when it was left on with 'remember'
  // TASKS.csv #440 — the Python sidecar is started on first use (see startPythonSidecar), not here.
  setupAutoUpdater();
  // A short delay so the startup update check doesn't compete with the app's own initial render/
  // autosave-recovery-prompt work for network priority on a slow connection — same reasoning as any
  // other "let the app feel responsive first" deferred background task.
  if (app.isPackaged && updateSupport(process.platform).checks && readPrefs().checkUpdatesAtStartup !== false) setTimeout(() => autoUpdater.checkForUpdates().catch(() => {}), 5000); // #591 — unless switched off
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createMainWindow(); });
app.on("will-quit", () => { try { mcpHost?.stop(); } catch (_) { /* never started */ } }); // TASKS.csv #3190 — the pipe and its endpoint file go with the app
app.on("will-quit", stopPythonSidecar); // #468 — was before-quit: a cancelled quit had already killed a running GemPy / SimPEG job
