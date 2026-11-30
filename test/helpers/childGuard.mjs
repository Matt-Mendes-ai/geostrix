// TASKS.csv #4228 — v0.2.18's Build hung 1 h 9 min in windows-smoke's `npm test` after test 5103 and was cancelled. The likely file was test/mcpBridgePs3925.test.mjs:
// it starts the PowerShell bridge on stdio pipes, which runs until its input ends. A test that fails before it ends the input (a slow first start: 'initialize answered
// in 9.1 s' is an assertion that throws) left the bridge running with its pipes open, and a fake host's pipe server listening: node's test runner then waits for the
// file's process for ever, and the one failure is never printed. This is the guard every test that starts a process uses:
//   import { spawn } from "./helpers/childGuard.mjs"     the same spawn, with the child tracked
//   later(fn)                                              a cleanup (host.stop(), a temp folder) to run when the test is over, passed or not
// After EVERY test in the file (a root hook registered by this import), and once more when the process exits, each tracked child is killed with its tree
// (taskkill /T on Windows) and its pipes are destroyed, and the cleanups run. Give the test itself `timeout: CHILD_TEST_MS` so a hang fails by name in a minute.
import { afterEach } from "node:test";
import { spawn as nodeSpawn, spawnSync } from "node:child_process";

export const CHILD_TEST_MS = 90000; // a bridge test takes 10-25 s here; the slowest CI runner has never needed more than a few times that
export const SPAWN_SYNC_MS = 60000; // for spawnSync({ timeout }): the call returns with an error and a null status instead of waiting

const live = new Set(), cleanups = [];
export function spawn(...args) {
  const child = nodeSpawn(...args);
  live.add(child);
  child.once("exit", () => live.delete(child));
  child.on("error", () => live.delete(child));
  return child;
}
export const later = (fn) => { cleanups.push(fn); };
export function killTree(child) {
  try {
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, timeout: 15000, stdio: "ignore" });
      else child.kill("SIGKILL");
    }
  } catch { /* already gone */ }
  for (const s of [child.stdin, child.stdout, child.stderr]) { try { s?.destroy(); } catch { /* closed */ } } // a grandchild holding the pipes cannot keep this process alive
}
export function cleanUp() {
  for (const c of [...live]) killTree(c);
  live.clear();
  while (cleanups.length) { try { cleanups.pop()(); } catch { /* a stopped host, a folder already removed */ } }
}
export const liveChildren = () => live.size; // for the guard's own test
afterEach(cleanUp);
process.on("exit", cleanUp);
