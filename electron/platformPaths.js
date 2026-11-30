"use strict";
// TASKS.csv #4092 (Linux, phase 1) — the few places the app's main process chooses by operating system, as pure functions so a test can run each branch on
// any machine. Windows answers are exactly what main.js gave before; only Linux gets something new.
const path = require("path");

// The frozen Python engine to start (electron/main.js startPythonSidecarOn). An installed copy keeps it in <resources>/python-sidecar/geostrix-sidecar/.
// override: a DEVELOPMENT run (not packaged) may name another frozen engine, so the Linux CI can drive the app's own start-on-first-use path against the
// engine built for the AppImage; an installed GeoStrix ignores it (an environment variable must never choose a program an installed copy spawns, #744).
function frozenSidecarPath({ platform = process.platform, resourcesPath = "", packaged = false, override = "", exists = () => false } = {}) {
  const name = platform === "win32" ? "geostrix-sidecar.exe" : "geostrix-sidecar";
  if (!packaged && override) return { path: override, use: exists(override) };
  const p = path.join(resourcesPath || "", "python-sidecar", "geostrix-sidecar", name);
  return { path: p, use: !!packaged && exists(p) };
}

// The Browser panel's "This computer" roots. Windows: the drive letters that exist (unchanged). Linux: the home folder first (where projects live), then
// "/", then what is mounted for the user under /media, /run/media and /mnt (a USB stick or a second disk). Anything else: "/".
function driveRoots({ platform = process.platform, exists = () => false, readdir = () => [], home = "", user = "" } = {}) {
  if (platform === "win32") {
    const drives = [];
    for (const code of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
      const drive = `${code}:\\`;
      try { if (exists(drive)) drives.push(drive); } catch (_) { /* skip */ }
    }
    return drives.length ? drives : ["C:\\"];
  }
  if (platform !== "linux") return ["/"];
  const out = [];
  const add = (p) => { if (p && !out.includes(p)) out.push(p); };
  if (home && home !== "/") { try { if (exists(home)) add(home); } catch (_) { /* skip */ } }
  add("/");
  for (const base of [user ? `/media/${user}` : "", user ? `/run/media/${user}` : "", "/mnt"]) {
    if (!base) continue;
    let names = [];
    try { names = readdir(base) || []; } catch (_) { continue; }
    for (const n of names.slice().sort()) { if (n && !n.startsWith(".")) add(`${base}/${n}`); }
  }
  return out;
}

// The entry an AI app's config takes (main.js "mcp-config"). Windows (and a development run anywhere): as before. An installed Linux copy has the RunAsNode fuse
// OFF (package.json electronFuses), so the entry that ran the executable as Node would boot a second GUI app and never speak MCP. There the bridge is plain Node
// (mcpBridge.js / mcpBridgeCli.js, core modules only) run by the user's own `node`, from copies kept in <userData>/mcp-bridge: the AppImage's own folder
// is a temporary mount that changes at every start, so a config pointing into it would break. `copy` lists what the caller puts there.
function mcpConfigEntry({ platform = process.platform, packaged = false, resourcesPath = "", appPath = "", userData = "", execPath = "" } = {}) {
  const join = platform === "win32" ? path.win32.join : path.posix.join;
  if (platform === "win32") {
    const script = packaged ? join(resourcesPath, "mcp-bridge.ps1") : join(appPath, "electron", "mcp-bridge.ps1");
    return { command: "powershell.exe", args: ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script], env: { GEOSTRIX_USER_DATA: userData }, copy: [] };
  }
  if (platform === "linux" && packaged) {
    const dir = join(userData, "mcp-bridge");
    return {
      command: "node", args: [join(dir, "mcpBridgeCli.js")], env: { GEOSTRIX_USER_DATA: userData },
      copy: ["mcpBridge.js", "mcpBridgeCli.js"].map((f) => [join(appPath, "electron", f), join(dir, f)]),
    };
  }
  return { command: execPath, args: [join(appPath, "electron", "mcpBridgeCli.js")], env: { ELECTRON_RUN_AS_NODE: "1", GEOSTRIX_USER_DATA: userData }, copy: [] };
}

// TASKS.csv #4092 phase 2 — the Linux beta has no update feed (no latest-linux.yml is published), so it does not look for one: the startup check is skipped and "Check for
// Updates" says where a new version comes from instead of showing a 404. Windows (and anything else) is unchanged: { checks: true }.
function updateSupport(platform) {
  if (platform === "linux") return { checks: false, message: "Updates on Linux are manual in the beta: download the new version from the release page on GitHub." };
  return { checks: true, message: "" };
}

// TASKS.csv #4092 phase 3 (an EXPERIMENT, linux-ci-6) — Chromium tries the user-namespace sandbox first. Where the kernel lets an ordinary user CREATE a user namespace but
// grants it no capabilities inside (AppArmor's restriction on Ubuntu 24.04+, and 22.04's HWE kernel with the setting raised), that sandbox dies at start with
// "credentials.cc: Permission denied" and Chromium never falls back to the setuid helper even though the .deb made one. When the helper IS there (setuid root, next to the
// program) and the namespace probe fails, the answer is to tell Chromium to skip the namespace sandbox. `statSync` / `spawnSync` are injected so this runs anywhere.
function namespaceSandboxUnusable({ platform, execPath, statSync, spawnSync }) {
  if (platform !== "linux") return false;
  try {
    const st = statSync(path.join(path.dirname(execPath), "chrome-sandbox"));
    if (!(st.mode & 0o4000) || st.uid !== 0) return false; // no setuid helper to fall back on: leave Chromium to decide
  } catch (_) { return false; }
  const r = spawnSync("unshare", ["--user", "--map-root-user", "--mount", "--net", "--pid", "--fork", "true"], { stdio: "ignore", timeout: 3000 });
  return !r.error && r.status !== 0; // `unshare` missing or not runnable: do not decide
}

module.exports = { frozenSidecarPath, driveRoots, mcpConfigEntry, updateSupport, namespaceSandboxUnusable };
