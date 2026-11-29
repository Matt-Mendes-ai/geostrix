// TASKS.csv #4092 — a Linux version, phase 1: the app-side choices that differ by operating system (electron/platformPaths.js, the add-on platform gate), and the
// plumbing that builds and checks it on GitHub (.github/workflows/linux.yml, scripts/smoke-linux.mjs). Windows answers stay exactly what they were.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { frozenSidecarPath, driveRoots, mcpConfigEntry } = require("../electron/platformPaths.js");
const { createAddonManager, supportsPlatform } = require("../electron/addons.js");
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the frozen engine: .exe on Windows, none elsewhere; an override only in a development run", () => {
  const exists = (p) => p.endsWith("geostrix-sidecar.exe") || p.endsWith("geostrix-sidecar") || p === "/dev/engine";
  const win = frozenSidecarPath({ platform: "win32", resourcesPath: "C:\\App\\resources", packaged: true, exists });
  assert.match(win.path, /geostrix-sidecar[\\/]geostrix-sidecar\.exe$/); assert.equal(win.use, true);
  const lin = frozenSidecarPath({ platform: "linux", resourcesPath: "/opt/GeoStrix/resources", packaged: true, exists });
  assert.equal(lin.path, path.join("/opt/GeoStrix/resources", "python-sidecar", "geostrix-sidecar", "geostrix-sidecar")); assert.equal(lin.use, true);
  assert.equal(frozenSidecarPath({ platform: "linux", resourcesPath: "/opt/x", packaged: true, exists: () => false }).use, false, "a packaged build without the engine falls back to Python");
  assert.equal(frozenSidecarPath({ platform: "linux", resourcesPath: "/opt/x", packaged: false, exists }).use, false, "a development run without an override starts it from source");
  assert.deepEqual(frozenSidecarPath({ platform: "linux", resourcesPath: "/x", packaged: false, override: "/dev/engine", exists }), { path: "/dev/engine", use: true });
  assert.equal(frozenSidecarPath({ platform: "linux", resourcesPath: "/opt/x", packaged: false, override: "/dev/missing", exists: (p) => p === "/dev/engine" }).use, false, "an override that is not there is not used");
  const installed = frozenSidecarPath({ platform: "linux", resourcesPath: "/opt/x", packaged: true, override: "/dev/engine", exists });
  assert.equal(installed.path.startsWith("/dev/"), false, "an installed copy ignores the environment");
});

test("the Browser panel's roots: Windows drive letters as before; Linux home, /, then what is mounted", () => {
  assert.deepEqual(driveRoots({ platform: "win32", exists: (d) => d === "C:\\" || d === "E:\\" }), ["C:\\", "E:\\"]);
  assert.deepEqual(driveRoots({ platform: "win32", exists: () => false }), ["C:\\"]);
  assert.deepEqual(driveRoots({ platform: "darwin" }), ["/"]);
  const fs2 = { "/media/ana": ["STICK", ".hidden", "DATA"], "/mnt": ["disk2"] };
  const roots = driveRoots({ platform: "linux", home: "/home/ana", user: "ana", exists: (p) => p === "/home/ana", readdir: (d) => { if (!fs2[d]) throw new Error("ENOENT"); return fs2[d]; } });
  assert.deepEqual(roots, ["/home/ana", "/", "/media/ana/DATA", "/media/ana/STICK", "/mnt/disk2"]);
  assert.deepEqual(driveRoots({ platform: "linux", home: "/", user: "", exists: () => true, readdir: () => { throw new Error("no"); } }), ["/"], "a missing home or mount folder just drops out");
  assert.deepEqual(driveRoots({ platform: "linux", home: "/home/gone", user: "x", exists: () => false, readdir: () => [] }), ["/"]);
});

test("the AI-app entry: Windows unchanged; an installed Linux copy gets the plain-Node bridge in a stable folder; everything else as before", () => {
  const w = mcpConfigEntry({ platform: "win32", packaged: true, resourcesPath: "C:\\App\\resources", appPath: "C:\\App\\resources\\app.asar", userData: "C:\\U", execPath: "C:\\App\\GeoStrix.exe" });
  assert.deepEqual(w, { command: "powershell.exe", args: ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "C:\\App\\resources\\mcp-bridge.ps1"], env: { GEOSTRIX_USER_DATA: "C:\\U" }, copy: [] });
  const l = mcpConfigEntry({ platform: "linux", packaged: true, resourcesPath: "/tmp/.mount_x/resources", appPath: "/tmp/.mount_x/resources/app.asar", userData: "/home/ana/.config/GeoStrix", execPath: "/tmp/.mount_x/geostrix" });
  assert.equal(l.command, "node"); assert.deepEqual(l.args, ["/home/ana/.config/GeoStrix/mcp-bridge/mcpBridgeCli.js"]);
  assert.deepEqual(l.env, { GEOSTRIX_USER_DATA: "/home/ana/.config/GeoStrix" });
  assert.doesNotMatch(JSON.stringify(l), /ELECTRON_RUN_AS_NODE|\.mount_x\/geostrix"/, "the fuse is off in an installed copy: nothing asks the executable to run as Node");
  assert.deepEqual(l.copy.map(([, to]) => path.posix.basename(to)), ["mcpBridge.js", "mcpBridgeCli.js"]);
  assert.ok(l.copy.every(([from]) => from.startsWith("/tmp/.mount_x/resources/app.asar/electron/")));
  const dev = mcpConfigEntry({ platform: "linux", packaged: false, appPath: "/src/GeoStrix", userData: "/u", execPath: "/src/node_modules/electron/dist/electron" });
  assert.deepEqual(dev, { command: "/src/node_modules/electron/dist/electron", args: ["/src/GeoStrix/electron/mcpBridgeCli.js"], env: { ELECTRON_RUN_AS_NODE: "1", GEOSTRIX_USER_DATA: "/u" }, copy: [] });
});

test("the two bridge files copied alone still answer an AI app (core modules only), and say GeoStrix is not running", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gs-bridge-4092-"));
  try {
    for (const f of ["mcpBridge.js", "mcpBridgeCli.js"]) fs.copyFileSync(new URL(`../electron/${f}`, import.meta.url), path.join(dir, f));
    const empty = fs.mkdtempSync(path.join(dir, "userdata-"));
    const p = spawn(process.execPath, [path.join(dir, "mcpBridgeCli.js")], { env: { ...process.env, GEOSTRIX_USER_DATA: empty }, stdio: ["pipe", "pipe", "pipe"] });
    let out = ""; p.stdout.on("data", (d) => { out += d; });
    p.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" })}\n`);
    await new Promise((r) => setTimeout(r, 500)); p.stdin.end();
    const code = await new Promise((r) => p.on("exit", r));
    assert.match(out, /"id":1/); assert.match(out, /AI App Access/); assert.equal(code, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("add-ons are for the platform they are built for: geoML (a Windows build) is not offered on Linux, and nothing downloads it", async () => {
  assert.equal(supportsPlatform({}, "win32"), true); assert.equal(supportsPlatform({}, "linux"), false, "no platforms listed: Windows only");
  assert.equal(supportsPlatform({ platforms: ["win32", "linux"] }, "linux"), true);
  const app = { isPackaged: true, getPath: () => os.tmpdir(), getVersion: () => "0.0.0" };
  const linux = createAddonManager({ platform: "linux", app, net: {}, send: () => {} });
  const st = linux.status("geoml");
  assert.equal(st.available, false); assert.match(st.reason, /not available/); assert.equal(st.url, undefined, "no download offered");
  await assert.rejects(linux.install("geoml"), /not available/);
  await assert.rejects(linux.ensure("geoml"), /not available/);
  const win = createAddonManager({ platform: "win32", app, net: {}, send: () => {} });
  assert.equal(win.status("geoml").available, true); assert.ok(win.status("geoml").url, "Windows still offers it");
});

test("main.js uses the helpers; the Windows drive loop and PowerShell entry are no longer inline", () => {
  const m = read("electron/main.js");
  assert.match(m, /const \{ frozenSidecarPath, driveRoots, mcpConfigEntry \} = require\("\.\/platformPaths\.js"\);/);
  assert.match(m, /frozenSidecarPath\(\{ platform: process\.platform, resourcesPath: process\.resourcesPath, packaged: app\.isPackaged, override: process\.env\.GEOSTRIX_FROZEN_SIDECAR \|\| "", exists: fs\.existsSync \}\)/);
  assert.match(m, /driveRoots\(\{ platform: process\.platform, exists: fs\.existsSync, readdir: fs\.readdirSync, home: app\.getPath\("home"\), user \}\)/);
  assert.match(m, /mcpConfigEntry\(\{ platform: process\.platform, packaged: app\.isPackaged, resourcesPath: process\.resourcesPath, appPath: app\.getAppPath\(\), userData: app\.getPath\("userData"\), execPath: process\.execPath \}\)/);
  assert.doesNotMatch(m, /for \(const code of "ABCDEFGHIJKLMNOPQRSTUVWXYZ"\)/);
  assert.match(m, /GEOSTRIX_FROZEN_SIDECAR/); // development only: the helper ignores it when packaged (tested above)
});

test("package.json: the Linux target is an x64 AppImage; the Windows and fuse settings are as they were", () => {
  const pkg = JSON.parse(read("package.json")).build;
  assert.deepEqual(pkg.linux.target, [{ target: "AppImage", arch: ["x64"] }]);
  assert.equal(pkg.linux.executableName, "geostrix"); assert.equal(pkg.linux.icon, "build/icon.png");
  assert.deepEqual(pkg.win, { target: ["nsis"], icon: "build/icon.ico" });
  assert.equal(pkg.electronFuses.runAsNode, false);
});

test("linux.yml: only a push to a linux-* branch, read-only token, every action pinned, three jobs, the Windows workflows untouched", () => {
  const y = read(".github/workflows/linux.yml");
  assert.match(y, /^on:\n  push:\n    branches: \["linux-\*"\]\n/m);
  assert.doesNotMatch(y, /^\s+(tags|pull_request|workflow_dispatch|schedule|release):/m, "no other trigger: it cannot run for master, a tag or a pull request");
  assert.match(y, /^permissions:\n  contents: read\n/m); assert.doesNotMatch(y, /contents: write|GH_TOKEN|gh release/, "it publishes nothing");
  for (const u of y.match(/uses: \S+/g)) assert.match(u, /@[0-9a-f]{40}$|@[0-9a-f]{40} #/, `pinned: ${u}`);
  assert.deepEqual([...y.matchAll(/^  ([a-z-]+):\n    (?:needs: \w+\n    )?runs-on:/gm)].map((x) => x[1]), ["engine", "engine-smoke", "app"]);
  assert.match(y, /engine-smoke:\n    needs: engine/); assert.match(y, /app:\n    needs: engine/);
  assert.match(y, /-r requirements\.txt -c constraints\.txt/); assert.match(y, /pyinstaller -c constraints\.txt/);
  assert.match(y, /npx electron-builder --linux AppImage --publish never/);
  assert.match(y, /node scripts\/smoke-linux\.mjs release\/linux-unpacked smoke-out/); assert.match(y, /smoke-linux\.mjs --stay/);
  for (const f of [".github/workflows/release.yml", ".github/workflows/build.yml", ".github/workflows/sidecar.yml"]) assert.doesNotMatch(read(f), /AppImage|linux-unpacked|smoke-linux/, `${f} is untouched`);
});

test("smoke-linux.mjs parses, and its --stay mode tells a program that stays up from one that dies", { skip: process.platform === "win32" && "needs a POSIX shell script to run" }, async () => {
  const script = fileURLToPath(new URL("../scripts/smoke-linux.mjs", import.meta.url));
  assert.equal(spawnSync(process.execPath, ["--check", script]).status, 0);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gs-smoke-4092-"));
  try {
    const up = path.join(dir, "up.sh"), down = path.join(dir, "down.sh");
    fs.writeFileSync(up, "#!/bin/sh\nsleep 20\n", { mode: 0o755 });
    fs.writeFileSync(down, "#!/bin/sh\necho 'error while loading shared libraries: libfake.so.1' >&2\nexit 127\n", { mode: 0o755 });
    const run = (exe) => spawnSync(process.execPath, [script, "--stay", exe, "2", path.join(dir, "out")], { encoding: "utf8" });
    const ok = run(up); assert.equal(ok.status, 0, ok.stdout + ok.stderr); assert.match(ok.stdout, /PASS  the program starts and stays running/);
    const bad = run(down); assert.equal(bad.status, 1); assert.match(bad.stdout, /FAIL  the program starts and stays running/); assert.match(bad.stdout, /FAIL  no fatal start-up line/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("smoke-linux.mjs runs the package check, calls AI App Access's status, and wants the right reason for geoML", () => {
  const s = read("scripts/smoke-linux.mjs");
  assert.match(s, /import \{ packageProblems \} from "\.\/asar-contents\.mjs";/); assert.match(s, /packageProblems\(\{ asarPath: asar/);
  assert.match(s, /window\.desktop\.mcpStatus\(\)/); assert.match(s, /not available on this operating system/);
});

test("the add-on lookup also finds the folder beside app.asar (the CI runs the packaged files with the plain Electron binary)", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gs-addons-4092-"));
  try {
    fs.mkdirSync(path.join(dir, "res", "addons", "fakeaddon"), { recursive: true });
    fs.writeFileSync(path.join(dir, "res", "addons", "fakeaddon", "release.json"), JSON.stringify({ id: "fakeaddon", name: "x", version: "1.0.0", exe: "a/b.exe" }));
    const app = { isPackaged: false, getPath: () => dir, getVersion: () => "0", getAppPath: () => path.join(dir, "res", "app.asar") };
    const mgr = createAddonManager({ platform: "linux", app, net: {}, send: () => {} });
    assert.match(mgr.status("fakeaddon").reason, /not available on this operating system/, "found the release.json beside app.asar, so it is the platform answer, not 'does not know this add-on'");
    const lost = createAddonManager({ platform: "linux", app: { ...app, getAppPath: () => path.join(dir, "elsewhere") }, net: {}, send: () => {} });
    assert.match(lost.status("fakeaddon").reason, /doesn't know this add-on/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("a remembered database password is never kept under Linux's plain-text backend (basic_text), nor before a backend is chosen", () => {
  const { createDbCredentialStore } = require("../electron/dbCredentials.js");
  const safe = (backend) => ({ isEncryptionAvailable: () => true, getSelectedStorageBackend: backend === undefined ? undefined : () => backend, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() });
  const login = { engine: "postgres", host: "h", port: 5432, database: "d", user: "u" };
  for (const [backend, saves] of [["gnome_libsecret", true], ["kwallet5", true], ["basic_text", false], ["unknown", false], [undefined, true]]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gs-cred-4092-"));
    try {
      const st = createDbCredentialStore({ safeStorage: safe(backend), dir });
      assert.equal(st.available(), saves, String(backend));
      assert.equal(st.set(login, "pw"), saves, String(backend));
      assert.equal(fs.existsSync(path.join(dir, "db-credentials.json")), saves, `${backend}: nothing written without a real key store`);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
});
