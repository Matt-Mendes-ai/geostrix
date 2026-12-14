// TASKS.csv #4092 — a Linux version, phase 1: the app-side choices that differ by operating system (electron/platformPaths.js, the add-on platform gate), and the
// plumbing that builds and checks it on GitHub (.github/workflows/linux.yml, scripts/smoke-linux.mjs). Windows answers stay exactly what they were.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { spawn, CHILD_TEST_MS, SPAWN_SYNC_MS } from "./helpers/childGuard.mjs"; // #4228 — children killed after every test; every spawnSync has a timeout
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { frozenSidecarPath, driveRoots, mcpConfigEntry, updateSupport } = require("../electron/platformPaths.js");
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

test("the two bridge files copied alone still answer an AI app (core modules only), and say GeoStrix is not running", { timeout: CHILD_TEST_MS }, async () => {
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
  assert.match(m, /const \{ frozenSidecarPath, driveRoots, mcpConfigEntry, updateSupport \} = require\("\.\/platformPaths\.js"\);/);
  assert.equal((m.match(/updateSupport\(process\.platform\)\.checks/g) || []).length, 3, "the startup check, the menu item and the check handler all ask it");
  assert.match(m, /frozenSidecarPath\(\{ platform: process\.platform, resourcesPath: process\.resourcesPath, packaged: app\.isPackaged, override: process\.env\.GEOSTRIX_FROZEN_SIDECAR \|\| "", exists: fs\.existsSync \}\)/);
  assert.match(m, /driveRoots\(\{ platform: process\.platform, exists: fs\.existsSync, readdir: fs\.readdirSync, home: app\.getPath\("home"\), user \}\)/);
  assert.match(m, /mcpConfigEntry\(\{ platform: process\.platform, packaged: app\.isPackaged, resourcesPath: process\.resourcesPath, appPath: app\.getAppPath\(\), userData: app\.getPath\("userData"\), execPath: process\.execPath \}\)/);
  assert.doesNotMatch(m, /for \(const code of "ABCDEFGHIJKLMNOPQRSTUVWXYZ"\)/);
  assert.match(m, /GEOSTRIX_FROZEN_SIDECAR/); // development only: the helper ignores it when packaged (tested above)
});

test("package.json: the Linux targets are an x64 AppImage and an x64 deb named as a beta; the Windows and fuse settings are as they were", () => {
  const raw = JSON.parse(read("package.json")), pkg = raw.build;
  assert.deepEqual(pkg.linux.target, [{ target: "AppImage", arch: ["x64"] }, { target: "deb", arch: ["x64"] }]);
  assert.equal(pkg.linux.executableName, "geostrix"); assert.equal(pkg.linux.icon, "build/icon.png");
  assert.equal(pkg.linux.artifactName, "GeoStrix-${version}-linux-beta.${ext}", "only the linux block names its files: the Windows names and latest.yml stay as they are");
  assert.match(pkg.linux.maintainer, /^.+ <[^@\s]+@[^@\s]+>$/, "a deb needs a maintainer with an email");
  assert.match(raw.homepage, /^https:\/\//, "a deb needs the project's url");
  assert.equal(pkg.artifactName, undefined, "no top-level artifactName: it would rename the Windows installer");
  assert.deepEqual(pkg.win, { target: ["nsis"], icon: "build/icon.ico" });
  assert.equal(pkg.electronFuses.runAsNode, false);
});

test("linux.yml: a linux-* branch, a v* tag or a manual run only, read-only token, every action pinned, four jobs, the Windows workflows untouched", () => {
  const y = read(".github/workflows/linux.yml");
  assert.match(y, /^on:\n  push:\n    branches: \["linux-\*"\]\n    tags: \["v\*"\]\n  workflow_dispatch:\n/m);
  assert.doesNotMatch(y, /^\s+(pull_request|schedule|release):/m, "it cannot run for master or a pull request");
  assert.match(y, /^permissions:\n  contents: read\n/m); assert.doesNotMatch(y, /contents: write|GH_TOKEN|gh release/, "it publishes nothing");
  for (const u of y.match(/uses: \S+/g)) assert.match(u, /@[0-9a-f]{40}$|@[0-9a-f]{40} #/, `pinned: ${u}`);
  assert.deepEqual([...y.matchAll(/^  ([a-z-]+):\n    (?:needs: \w+\n    )?runs-on:/gm)].map((x) => x[1]), ["engine", "engine-smoke", "app", "installed"]);
  assert.match(y, /engine-smoke:\n    needs: engine/); assert.match(y, /app:\n    needs: engine/); assert.match(y, /installed:\n    needs: app/);
  assert.match(y, /-r requirements\.txt -c constraints\.txt/); assert.match(y, /pyinstaller -c constraints\.txt/);
  assert.match(y, /npx electron-builder --linux --publish never/);
  assert.match(y, /node scripts\/smoke-linux\.mjs release\/linux-unpacked smoke-out/); assert.match(y, /smoke-linux\.mjs --stay/);
  for (const f of [".github/workflows/release.yml", ".github/workflows/build.yml", ".github/workflows/sidecar.yml"]) assert.doesNotMatch(read(f), /AppImage|linux-unpacked|smoke-linux|linux-beta/, `${f} is untouched`);
});

test("linux.yml: the .deb is installed with apt on 22.04 and 24.04 and started with the sandbox ON; the AppImage on 24.04 is only recorded; the artifact carries both files and their sums", () => {
  const y = read(".github/workflows/linux.yml");
  for (const [o, r] of [["22.04", "0"], ["22.04", "1"], ["24.04", "1"], ["24.04", "0"]]) assert.match(y, new RegExp(`os: ubuntu-${o.replace(".", "\\.")}, restrict: "${r}"`), `ubuntu-${o} with the user-namespace restriction ${r}`);
  assert.match(y, /apparmor_restrict_unprivileged_userns=\$\{\{ matrix\.restrict \}\}/); assert.match(y, /test "\$mode" = "\$want"/); assert.match(y, /matrix\.os == 'ubuntu-24\.04' && matrix\.restrict == '1'/);
  assert.match(y, /sudo apt-get install -y "\$RUNNER_TEMP"\/beta\/GeoStrix-\*-linux-beta\.deb/);
  assert.match(y, /node scripts\/smoke-linux\.mjs --stay --sandbox \/usr\/bin\/geostrix 25 smoke-out/);
  assert.doesNotMatch(y.slice(y.indexOf("installed:")), /--no-sandbox/, "no --no-sandbox anywhere in the install job");
  assert.match(y, /name: Uninstall leaves nothing behind/); assert.match(y, /sudo apt-get remove -y geostrix/); assert.match(y, /geostrix-launcher; else wantcmd=\/opt\/GeoStrix\/geostrix; fi/, "the command is the launcher only in the setuid case");
  assert.match(y, /--stay --sandbox --record "\$AI"/); assert.match(y, /matrix\.os == 'ubuntu-24\.04'/);
  assert.match(y, /name: GeoStrix-linux-beta\n[\s\S]*?release\/GeoStrix-\*-linux-beta\.AppImage\n\s+release\/GeoStrix-\*-linux-beta\.deb\n\s+release\/SHA256SUMS-linux\.txt/);
});

test("smoke-linux.mjs --sandbox starts the program without --no-sandbox and checks its renderers; --record never fails the run", { skip: process.platform === "win32" && "needs a POSIX shell script to run" }, () => {
  const s = read("scripts/smoke-linux.mjs");
  assert.match(s, /sandboxOn \? \["--disable-gpu"\] : \["--no-sandbox", "--disable-gpu"\]/);
  assert.match(s, /Seccomp:\\s\*\(\\d\)/); assert.match(s, /process\.exit\(failed\.length && !record \? 1 : 0\)/);
  const script = fileURLToPath(new URL("../scripts/smoke-linux.mjs", import.meta.url));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gs-smoke-4092b-"));
  try {
    const down = path.join(dir, "down.sh");
    fs.writeFileSync(down, "#!/bin/sh\necho 'FATAL:zygote_host_impl_linux.cc The SUID sandbox helper binary was found, but is not configured correctly.' >&2\nexit 133\n", { mode: 0o755 });
    const run = (...a) => spawnSync(process.execPath, [script, "--stay", ...a, down, "2", path.join(dir, "out")], { timeout: SPAWN_SYNC_MS, encoding: "utf8" });
    const strict = run("--sandbox"); assert.equal(strict.status, 1); assert.match(strict.stdout, /FAIL  no fatal or sandbox line in its output/); assert.match(strict.stdout, /FAIL  its renderer processes run sandboxed/);
    const rec = run("--sandbox", "--record"); assert.equal(rec.status, 0, rec.stdout); assert.match(rec.stdout, /FACT: started with the sandbox; exited early \(code 133/); assert.match(rec.stdout, /SUID sandbox helper/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("smoke-linux.mjs parses, and its --stay mode tells a program that stays up from one that dies", { skip: process.platform === "win32" && "needs a POSIX shell script to run" }, async () => {
  const script = fileURLToPath(new URL("../scripts/smoke-linux.mjs", import.meta.url));
  assert.equal(spawnSync(process.execPath, ["--check", script], { timeout: SPAWN_SYNC_MS }).status, 0);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gs-smoke-4092-"));
  try {
    const up = path.join(dir, "up.sh"), down = path.join(dir, "down.sh");
    fs.writeFileSync(up, "#!/bin/sh\nsleep 20\n", { mode: 0o755 });
    fs.writeFileSync(down, "#!/bin/sh\necho 'error while loading shared libraries: libfake.so.1' >&2\nexit 127\n", { mode: 0o755 });
    const run = (exe) => spawnSync(process.execPath, [script, "--stay", exe, "2", path.join(dir, "out")], { timeout: SPAWN_SYNC_MS, encoding: "utf8" });
    const ok = run(up); assert.equal(ok.status, 0, ok.stdout + ok.stderr); assert.match(ok.stdout, /PASS  the program starts and stays running/);
    const bad = run(down); assert.equal(bad.status, 1); assert.match(bad.stdout, /FAIL  the program starts and stays running/); assert.match(bad.stdout, /FAIL  no fatal start-up line/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("smoke-linux.mjs runs the package check, calls AI App Access's status, and wants the right reason for geoML", () => {
  const s = read("scripts/smoke-linux.mjs");
  assert.match(s, /await import\("\.\/asar-contents\.mjs"\)/); assert.match(s, /packageProblems\(\{ asarPath: asar/);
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

test("sign-release.ps1: the Linux beta files are attached only AFTER the Windows release is published and verified, never stop the script, and join SHA256SUMS.txt", () => {
  const p = read("scripts/sign-release.ps1").replace(/\r\n/g, "\n");
  assert.match(p, /\[switch\]\$SkipLinux/);
  assert.match(p, /function Get-LinuxBeta\(/); assert.match(p, /--workflow linux\.yml/); assert.match(p, /"--name", "GeoStrix-linux-beta"/);
  assert.match(p, /\$run\.conclusion -ne "success"/, "every job of the Linux run must have passed");
  assert.match(p, /Total-Took # #4098\nWrite-Host ""\nWrite-Host "Published[^\n]*\n\n# TASKS\.csv #4092 - the Linux beta files, AFTER the Windows release/, "after the Windows 'Published' line, not before");
  assert.ok(p.indexOf("gh release edit $Tag --repo $repo --draft=false --latest") < p.indexOf('Step "Linux beta files"'), "the draft is published first");
  assert.match(p, /catch \{ Write-Host "  The Linux beta step failed \(the Windows release is not affected\)/);
  assert.match(p, /gh release upload \$Tag \$up --repo \$repo --clobber/);
  assert.doesNotMatch(p.slice(p.indexOf("function Get-LinuxBeta"), p.indexOf("# ---- the certificate")), /\bFail\b/, "the helper returns an answer, it never calls Fail");
  assert.doesNotMatch(p, /Sign-File[^\n]*linux|signtool[^\n]*linux/i, "nothing Linux is signed");
});

test("sign-release.ps1: the Linux files download resumably first (v0.2.25 and v0.2.26 lost them to a 15-minute gh run download), gh run download only as the fallback, and the helper never stops the script (TASKS.csv #4845)", () => {
  const p = read("scripts/sign-release.ps1").replace(/\r\n/g, "\n");
  const save = p.slice(p.indexOf("function Save-ArtifactResumable("), p.indexOf("function Get-LinuxBeta("));
  assert.ok(save.length > 200, "the resumable helper sits before Get-LinuxBeta");
  assert.match(save, /curl\.exe -s -f -C - /, "curl resumes from the bytes it has");
  assert.match(save, /actions\/artifacts\/\$\(\$a\.id\)\/zip/); assert.match(save, /Remove-Item \$hdrFile/, "the token's header file is deleted");
  assert.match(save, /digest/, "the zip is checked against GitHub's digest when there is one");
  assert.doesNotMatch(save, /\bFail\b/, "it returns $false, it never stops the script");
  const fn = p.slice(p.indexOf("function Get-LinuxBeta("), p.indexOf("# ---- the certificate"));
  const i = fn.indexOf('Save-ArtifactResumable "$($run.databaseId)" "GeoStrix-linux-beta"'), j = fn.indexOf('"run", "download"');
  assert.ok(i > 0 && j > i, "resumable first, then gh run download");
  assert.doesNotMatch(fn, /WaitForExit\(15 \* 60/, "no 15-minute single-stream limit");
});

test("sign-release.ps1 Get-LinuxBeta against a fake gh: success, a failed run, a bad checksum, a missing .deb, another version, a run still going", { skip: process.platform !== "win32" && "needs Windows PowerShell and a .cmd" }, () => {
  const r = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", fileURLToPath(new URL("./helpers/linuxBeta4092.ps1", import.meta.url)), "-Repo", fileURLToPath(new URL("..", import.meta.url))], { encoding: "utf8", timeout: 120000,
    // v0.2.18's CI: a PSModulePath inherited from PowerShell 7 (GitHub's runner steps run in pwsh) hides Windows PowerShell 5.1's own modules ('Get-FileHash is not recognized'); without it 5.1 uses its default
    env: Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== "PSMODULEPATH")) });
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /all passed/);
});

test("updates: Linux does not look for a feed that is not published (phase 2); Windows still checks", () => {
  assert.equal(updateSupport("win32").checks, true); assert.equal(updateSupport("darwin").checks, true);
  const l = updateSupport("linux"); assert.equal(l.checks, false); assert.match(l.message, /manual/);
});

test("smoke-linux.mjs --stay needs no node_modules: its top-level imports are all node: built-ins, and a copy alone in an empty folder runs the mode (the install jobs do not npm ci)", () => {
  const s = read("scripts/smoke-linux.mjs");
  const specs = [...s.matchAll(/^import [^\n]*? from "([^"]+)";/gm)].map((m) => m[1]);
  assert.ok(specs.length > 3); assert.deepEqual(specs.filter((x) => !x.startsWith("node:")), [], "a top-level import of a package or a sibling script would need node_modules or scripts/ on the install runner");
  assert.doesNotMatch(s, /^(const|let|var) [^\n]*= (await )?import\(|^(const|let|var) [^\n]*require\(/m, "no top-level dynamic import or require either (the electron binary is resolved only in the package-drive mode, after the --stay branch has exited)");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gs-smoke-4092c-"));
  try {
    fs.copyFileSync(fileURLToPath(new URL("../scripts/smoke-linux.mjs", import.meta.url)), path.join(dir, "smoke-linux.mjs"));
    const r = spawnSync(process.execPath, [path.join(dir, "smoke-linux.mjs"), "--stay", "--sandbox", "--record", process.execPath, "1", path.join(dir, "out")], { encoding: "utf8", cwd: dir, timeout: 60000 });
    assert.doesNotMatch(r.stdout + r.stderr, /Cannot find (module|package)|ERR_MODULE_NOT_FOUND/, r.stderr);
    assert.match(r.stdout, /the program starts and stays running/); assert.equal(r.status, 0, r.stdout + r.stderr);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("the .deb's after-install and after-remove scripts and the launcher are wired in; the scripts use electron-builder's two macros only and start with a shebang", () => {
  const pkg = JSON.parse(read("package.json")).build;
  assert.equal(pkg.deb.afterInstall, "build/linux/after-install.sh"); assert.equal(pkg.deb.afterRemove, "build/linux/after-remove.sh");
  assert.deepEqual(pkg.linux.extraFiles, [{ from: "build/linux/geostrix-launcher", to: "geostrix-launcher" }], "the launcher ships beside the program (the .deb lists it, so dpkg removes it)");
  for (const f of ["after-install.sh", "after-remove.sh"]) {
    const sh = read(`build/linux/${f}`).replace(/\r\n/g, "\n");
    assert.deepEqual([...new Set([...sh.matchAll(/\$\{([^}]*)\}/g)].map((m) => m[1]))].sort(), ["executable", "sanitizedProductName"], `${f}: electron-builder throws on any other braced name`);
    assert.doesNotMatch(sh, /<%/); assert.match(sh, /^#!\/bin\/bash\n/);
  }
  const l = read("build/linux/geostrix-launcher").replace(/\r\n/g, "\n");
  assert.match(l, /^#!\/bin\/sh\n/); assert.match(l, /\nexec "\$here\/geostrix" --disable-namespace-sandbox "\$@"\n$/, "the program itself, with the switch on the command line (main.js is too late: linux-ci-6)");
  assert.match(read(".gitattributes"), /build\/linux\/geostrix-launcher text eol=lf/, "an LF shebang on every checkout");
  assert.doesNotMatch(read("electron/main.js"), /disable-namespace-sandbox/, "not set from main.js: Chromium has chosen its sandbox before main.js runs");
});

// the script's rule, run for real with fake system commands: profile loaded -> 0755; else ordinary users can build namespaces -> 0755; else setuid 4755
const BASH = process.env.GEOSTRIX_TEST_BASH || (process.platform === "win32" ? "" : "/bin/bash");
const inChroot = fs.existsSync("/usr/bin/ischroot") && spawnSync("/usr/bin/ischroot", { timeout: SPAWN_SYNC_MS }).status === 0;
const afterInstallCases = [
  { name: "an AppArmor profile that loads", env: { FAKE_APPARMOR_STATUS: 0, FAKE_APPARMOR_PARSER: 0 }, want: "0755" },
  { name: "AppArmor on, the profile does not parse (22.04), ordinary users have no namespaces", env: { FAKE_APPARMOR_STATUS: 0, FAKE_APPARMOR_PARSER_SKIP: 1, FAKE_SETPRIV: 1 }, want: "4755" },
  { name: "AppArmor on, the profile does not parse, namespaces work", env: { FAKE_APPARMOR_STATUS: 0, FAKE_APPARMOR_PARSER_SKIP: 1, FAKE_SETPRIV: 0 }, want: "0755" },
  { name: "AppArmor on, the profile parses but cannot be loaded, namespaces refused", env: { FAKE_APPARMOR_STATUS: 0, FAKE_APPARMOR_PARSER: 1, FAKE_SETPRIV: 1 }, want: "4755", needsNoChroot: true },
  { name: "no AppArmor, namespaces refused to ordinary users", env: { FAKE_APPARMOR_STATUS: 1, FAKE_SETPRIV: 1 }, want: "4755" },
  { name: "no AppArmor, namespaces work", env: { FAKE_APPARMOR_STATUS: 1, FAKE_SETPRIV: 0 }, want: "0755" },
  { name: "no AppArmor and no setpriv to test with: do not guess, make it setuid", env: { FAKE_APPARMOR_STATUS: 1 }, noSetpriv: true, want: "4755" },
];
for (const c of afterInstallCases) {
  test(`after-install.sh: ${c.name} -> chrome-sandbox ${c.want}`, { skip: (!BASH && "needs a POSIX /bin/bash (or GEOSTRIX_TEST_BASH)") || (c.needsNoChroot && inChroot && "the script does not reload a profile inside a chroot (/usr/bin/ischroot says this is one)") }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gs-ai-4092-"));
    try {
      const bin = path.join(dir, "bin"); fs.mkdirSync(bin);
      const fake = (name, body) => fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
      fake("apparmor_status", 'exit "${FAKE_APPARMOR_STATUS:-1}"');
      fake("apparmor_parser", 'case "$*" in *--skip-kernel-load*) exit "${FAKE_APPARMOR_PARSER_SKIP:-0}";; esac; exit "${FAKE_APPARMOR_PARSER:-0}"');
      if (!c.noSetpriv) fake("setpriv", 'exit "${FAKE_SETPRIV:-0}"');
      fake("unshare", "exit 0");
      fake("chmod", 'echo "$1 $2" >> "$FAKE_LOG"');
      fake("update-alternatives", 'echo "$*" >> "$FAKE_ALT"');
      for (const n of ["ln", "rm", "cp", "update-mime-database", "update-desktop-database"]) fake(n, "exit 0");
      const script = read("build/linux/after-install.sh").replace(/\r\n/g, "\n").replace(/\$\{executable\}/g, "geostrix").replace(/\$\{sanitizedProductName\}/g, "GeoStrix");
      const file = path.join(dir, "after-install.sh"); fs.writeFileSync(file, script);
      const log = path.join(dir, "chmod.log"), alt = path.join(dir, "alt.log");
      const r = spawnSync(BASH, [file], { timeout: SPAWN_SYNC_MS, encoding: "utf8", env: { PATH: bin, FAKE_LOG: log, FAKE_ALT: alt, ...Object.fromEntries(Object.entries(c.env).map(([k, v]) => [k, String(v)])) } });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      const all = fs.readFileSync(log, "utf8").trim().split("\n");
      const modes = all.filter((l) => l.endsWith("chrome-sandbox")).map((l) => l.split(" ")[0]); // the launcher's own chmod is not the sandbox's
      assert.equal(modes[modes.length - 1], c.want, `chmod calls: ${all.join(", ")}`);
      assert.equal(all.filter((l) => l.endsWith("-launcher")).length, c.want === "4755" ? 1 : 0, "the launcher is made executable only in the setuid case");
      assert.equal(modes[0], "0755", "it starts from the plain mode");
      // the command: the program, or in the setuid case its launcher; both candidates are removed first so an upgrade that changes the case leaves no stale one
      const calls = fs.readFileSync(alt, "utf8").trim().split("\n");
      assert.deepEqual(calls.slice(0, 2), ["--remove geostrix /opt/GeoStrix/geostrix", "--remove geostrix /opt/GeoStrix/geostrix-launcher"]);
      assert.equal(calls[2], `--install /usr/bin/geostrix geostrix /opt/GeoStrix/geostrix${c.want === "4755" ? "-launcher" : ""} 100`);
      assert.equal(calls.length, 3);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
}

test("sign-release.ps1: the release notes get a Linux paragraph only once the files are attached; it names the .deb as the recommended download and says the AppImage can run without the sandbox", () => {
  const p = read("scripts/sign-release.ps1").replace(/\r\n/g, "\n");
  const note = p.slice(p.indexOf("$linuxNote = ("), p.indexOf("$body = [string]"));
  assert.match(note, /download \*\*GeoStrix-\{0\}-linux-beta\.deb\*\*/); assert.match(note, /recommended Linux download/);
  assert.match(note, /\*\*GeoStrix-\{0\}-linux-beta\.AppImage\*\* is for other distributions/); assert.match(note, /libfuse2t64/); assert.match(note, /runs WITHOUT the Chromium sandbox/);
  assert.match(note, /not signed/); assert.match(note, /no automatic updates/);
  assert.ok(p.indexOf("Attached (unsigned)") < p.indexOf("$linuxNote = ("), "after the attach, not before");
  assert.match(p, /\$body -notmatch 'Linux beta'/, "once: a re-run does not add it twice");
  assert.match(p, /\$body\.TrimEnd\(\) \+ "`n`n" \+ \$linuxNote/, "the notes as they stand are kept");
  assert.doesNotMatch(note, /[^\x00-\x7F]/, "ASCII only: Windows PowerShell 5.1 reads this script as ANSI (#3916)");
});

test("after-remove.sh drops the command whichever of the two it was registered as, then the AppArmor profile", { skip: !BASH && "needs a POSIX /bin/bash (or GEOSTRIX_TEST_BASH)" }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gs-ar-4092-"));
  try {
    const bin = path.join(dir, "bin"); fs.mkdirSync(bin);
    const fake = (name, body) => fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
    fake("update-alternatives", 'echo "$*" >> "$FAKE_ALT"');
    const script = read("build/linux/after-remove.sh").replace(/\r\n/g, "\n").replace(/\$\{executable\}/g, "geostrix").replace(/\$\{sanitizedProductName\}/g, "GeoStrix");
    const file = path.join(dir, "after-remove.sh"); fs.writeFileSync(file, script);
    const alt = path.join(dir, "alt.log");
    const r = spawnSync(BASH, [file], { timeout: SPAWN_SYNC_MS, encoding: "utf8", env: { PATH: bin, FAKE_ALT: alt } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(fs.readFileSync(alt, "utf8").trim().split("\n"), ["--remove geostrix /opt/GeoStrix/geostrix", "--remove geostrix /opt/GeoStrix/geostrix-launcher"]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("geostrix-launcher runs the program beside it (also through a symlink, as /etc/alternatives makes it) with the switch first and the caller's arguments after", { skip: !BASH && "needs a POSIX /bin/sh (or GEOSTRIX_TEST_BASH)" }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gs-ln-4092-"));
  try {
    fs.writeFileSync(path.join(dir, "geostrix"), '#!/bin/sh\necho "ARGS:$*"\n', { mode: 0o755 });
    fs.writeFileSync(path.join(dir, "geostrix-launcher"), read("build/linux/geostrix-launcher").replace(/\r\n/g, "\n"), { mode: 0o755 });
    const run = (exe) => spawnSync(BASH, [exe, "one", "two words"], { timeout: SPAWN_SYNC_MS, encoding: "utf8" });
    const direct = run(path.join(dir, "geostrix-launcher"));
    assert.equal(direct.status, 0, direct.stderr); assert.equal(direct.stdout.trim(), "ARGS:--disable-namespace-sandbox one two words");
    if (process.platform !== "win32") {
      const link = path.join(dir, "elsewhere"); fs.mkdirSync(link); fs.symlinkSync(path.join(dir, "geostrix-launcher"), path.join(link, "geostrix"));
      const viaLink = run(path.join(link, "geostrix")); assert.equal(viaLink.stdout.trim(), "ARGS:--disable-namespace-sandbox one two words", "the program is found beside the launcher, not beside the link");
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("after-install.sh rewrites the desktop entry's Exec from the program's absolute path to the command, so the application menu goes through the launcher (linux-ci-7)", { skip: !BASH && "needs a POSIX /bin/bash (or GEOSTRIX_TEST_BASH)" }, () => {
  const sh = read("build/linux/after-install.sh").replace(/\r\n/g, "\n").replace(/\$\{executable\}/g, "geostrix").replace(/\$\{sanitizedProductName\}/g, "GeoStrix");
  const m = sh.match(/\n\s+sed -i '([^']+)' "\$desktop" \|\| true\n/);
  assert.ok(m, "the sed line");
  assert.match(sh, /desktop='\/usr\/share\/applications\/geostrix\.desktop'/);
  const entry = "[Desktop Entry]\nName=GeoStrix\nExec=/opt/GeoStrix/geostrix %U\nTerminal=false\nIcon=geostrix\n";
  const run = (text) => spawnSync(BASH, ["-c", `printf '%s' "$ENTRY" | sed '${m[1]}'`], { timeout: SPAWN_SYNC_MS, encoding: "utf8", env: { ...process.env, ENTRY: text } });
  const r = run(entry); assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^Exec=geostrix %U$/m); assert.doesNotMatch(r.stdout, /\/opt\/GeoStrix\/geostrix/);
  assert.match(r.stdout, /^Name=GeoStrix$/m); assert.match(r.stdout, /^Icon=geostrix$/m);
  assert.equal(run(r.stdout).stdout.trim(), r.stdout.trim(), "running it again (an upgrade re-runs the script) changes nothing");
  assert.match(run("Exec=/opt/GeoStrix/geostrix-launcher %U\n").stdout, /^Exec=\/opt\/GeoStrix\/geostrix-launcher %U$/m, "only the program's own path is rewritten");
});
