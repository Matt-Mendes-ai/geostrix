// TASKS.csv #4228 — the guard for tests that start a process (test/helpers/childGuard.mjs). v0.2.18's Build hung 1 h 9 min in windows-smoke's npm test: a test that started
// the PowerShell bridge failed (or hung) before it ended the bridge's input, the bridge and its pipes stayed open, and node's test runner never ended that file's process.
// Here the mechanism is reproduced (a control that hangs), and the guard is shown to end it: the failure is printed by name and the file's process exits in seconds.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawn, later, cleanUp, liveChildren, killTree } from "./helpers/childGuard.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const HELPER = pathToFileURL(path.join(here, "helpers", "childGuard.mjs")).href;
const dir = mkTemp(path.join(os.tmpdir(), "gx childguard "));
process.on("exit", () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
// a child that stays up on open pipes, as the bridge does, and ends itself after 40 s so a failed test here never leaves one behind
const STAYS = `setTimeout(() => process.exit(0), 40000); process.stdin.resume(); setInterval(() => {}, 1000);`;
// NODE_TEST_CONTEXT marks a process as a file run BY a test runner; left in, the fixture would not be a top-level run
const cleanEnv = () => { const e = { ...process.env }; delete e.NODE_TEST_CONTEXT; return e; };
// run from the fixture folder by its bare name: the test runner reads its argument as a glob, and a path with spaces and backslashes matches nothing
const run = (file, ms) => spawnSync(process.execPath, ["--no-warnings", "--test", path.basename(file)], { cwd: dir, env: cleanEnv(), encoding: "utf8", timeout: ms, windowsHide: true });
const fixture = (name, body) => { const f = path.join(dir, name); fs.writeFileSync(f, body); return f; };

test("the guard: a tracked child is killed with its pipes, the cleanups run, and nothing stays registered", async () => {
  let cleaned = 0;
  later(() => { cleaned++; });
  const child = spawn(process.execPath, ["-e", STAYS], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
  const exited = new Promise((res) => child.on("exit", (code, sig) => res({ code, sig })));
  assert.equal(liveChildren(), 1);
  cleanUp();
  const r = await Promise.race([exited, new Promise((res) => setTimeout(() => res("still running"), 15000))]);
  assert.notEqual(r, "still running", "the child was killed");
  assert.equal(liveChildren(), 0);
  assert.equal(cleaned, 1, "the cleanup ran");
  assert.equal(child.stdin.destroyed && child.stdout.destroyed && child.stderr.destroyed, true, "its pipes are closed from this side");
  killTree(child); // a second kill of a gone child is harmless
});

test("the control: a test that fails before it ends its child's input hangs the file's process (the v0.2.18 symptom)", { timeout: 60000 }, () => {
  const f = fixture("control.test.mjs", `import test from "node:test"; import assert from "node:assert/strict"; import { spawn } from "node:child_process";
test("fails before it ends the child", () => { const c = spawn(process.execPath, ["-e", ${JSON.stringify(STAYS)}], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true }); c.stdout.on("data", () => {}); assert.fail("initialize answered in 9.1 s"); });\n`);
  const r = run(f, 8000);
  assert.equal(r.error?.code, "ETIMEDOUT", "the run was still going after 8 s: the failure was never reported");
});

test("with the guard: the same failure is reported by name, and the process exits in seconds", { timeout: 60000 }, () => {
  const f = fixture("guarded.test.mjs", `import test from "node:test"; import assert from "node:assert/strict"; import { spawn } from ${JSON.stringify(HELPER)};
test("fails before it ends the child", () => { const c = spawn(process.execPath, ["-e", ${JSON.stringify(STAYS)}], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true }); c.stdout.on("data", () => {}); assert.fail("initialize answered in 9.1 s"); });\n`);
  const t0 = Date.now(), r = run(f, 30000);
  assert.equal(r.error, undefined, "the run ended by itself");
  assert.equal(r.status, 1, "and failed");
  assert.match(r.stdout, /fails before it ends the child/, "naming the test");
  assert.match(r.stdout, /initialize answered in 9\.1 s/);
  assert.ok(Date.now() - t0 < 25000, `ended in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
});

test("with the guard and a per-test timeout: a test that waits for ever on its child fails by name after the timeout, and the process exits", { timeout: 60000 }, () => {
  const f = fixture("timeout.test.mjs", `import test from "node:test"; import { spawn } from ${JSON.stringify(HELPER)};
test("waits for a child that never exits", { timeout: 2000 }, async () => { const c = spawn(process.execPath, ["-e", ${JSON.stringify(STAYS)}], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true }); await new Promise((res) => c.on("exit", res)); });\n`);
  const t0 = Date.now(), r = run(f, 30000);
  assert.equal(r.error, undefined, "the run ended by itself");
  assert.equal(r.status, 1);
  assert.match(r.stdout, /waits for a child that never exits/);
  assert.match(r.stdout, /timed out after 2000ms/);
  assert.ok(Date.now() - t0 < 25000, `ended in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
});

test("every test file that starts a process uses the guard (or gives spawnSync a timeout), and the workflow bounds npm test", () => {
  const read = (p) => fs.readFileSync(path.join(here, "..", p), "utf8").replace(/\r\n/g, "\n");
  const files = fs.readdirSync(here).filter((n) => /\.test\.mjs$/.test(n));
  const bad = [];
  for (const n of files) {
    if (n === "childGuard4228.test.mjs") continue;
    const s = read("test/" + n);
    if (!/from "node:child_process"/.test(s)) continue;
    const spawns = [...s.matchAll(/[^.\w](spawn|execFileSync|execSync|execFile|fork)\(/g)].length, syncs = [...s.matchAll(/spawnSync\(/g)].length;
    if (/\bspawn\b.*from "node:child_process"|import \{[^}]*\bspawn\b[^}]*\} from "node:child_process"/.test(s)) bad.push(`${n}: spawn imported from node:child_process (use ./helpers/childGuard.mjs)`);
    if (syncs && !/timeout/.test(s)) bad.push(`${n}: spawnSync without a timeout`);
    if (spawns && /execFileSync\(/.test(s) && !/timeout/.test(s)) bad.push(`${n}: execFileSync without a timeout`);
  }
  assert.deepEqual(bad, []);
  const yml = read(".github/workflows/build.yml");
  const steps = yml.split("\n").filter((l) => /^\s*- run: npm test\s*$/.test(l));
  assert.equal(steps.length, 2, "the Ubuntu job and windows-smoke each run npm test");
  assert.equal((yml.match(/- run: npm test\n\s+timeout-minutes: \d+/g) || []).length, 2, "both npm test steps carry timeout-minutes");
});
