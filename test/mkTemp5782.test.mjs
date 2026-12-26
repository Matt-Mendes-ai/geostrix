// TASKS.csv #5782 — tests left their temporary folders behind, about 80 MB a run. A test makes one with mkTemp (helpers/mkTemp.mjs), which removes it when the process ends, also on a failure.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mkTemp } from "./helpers/mkTemp.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), helper = new URL("./helpers/mkTemp.mjs", import.meta.url).href;

test("#5782 the folder goes with the process: finished, thrown, a failed test, or process.exit", () => {
  const base = mkTemp(path.join(os.tmpdir(), "gs5782-"));
  const start = `import fs from "node:fs"; import path from "node:path"; import { mkTemp } from ${JSON.stringify(helper)}; const d = mkTemp(path.join(${JSON.stringify(base)}, "x-")); fs.mkdirSync(path.join(d, "a")); fs.writeFileSync(path.join(d, "a", "f.txt"), "1"); fs.writeFileSync(path.join(${JSON.stringify(base)}, "ran"), d);`;
  for (const [end, code] of [["", 0], ["throw new Error('x');", 1], ["(await import('node:test')).test('t', () => { throw new Error('x'); });", 1], ["process.exit(3);", 3]]) {
    const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", `${start} ${end}`], { env, encoding: "utf8", timeout: 30000 });
    assert.equal(r.status, code, end || r.stderr);
    assert.ok(fs.readFileSync(path.join(base, "ran"), "utf8").includes("x-"), "it was made");
    assert.deepEqual(fs.readdirSync(base), ["ran"], end || "finished");
    fs.rmSync(path.join(base, "ran"));
  }
});

test("#5782 every test makes its temporary folder with mkTemp", () => {
  const self = ["mkTemp5782.test.mjs", "mkTemp.mjs"], wrong = [];
  for (const dir of [here, path.join(here, "helpers")]) for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".mjs") || self.includes(f)) continue;
    fs.readFileSync(path.join(dir, f), "utf8").split("\n").forEach((line, i) => {
      // mkdtemp itself, or a folder named by hand in the system's temp folder (one that must not exist is fine)
      if (/\bmkdtemp(Sync)?\b/.test(line) || (/(?<!mkTemp\()path\.join\((?:os\.)?tmpdir\(\)/.test(line) && !/no-such/.test(line))) wrong.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(wrong, [], "use mkTemp(path.join(os.tmpdir(), \"name-\")) from ./helpers/mkTemp.mjs: it removes the folder when the test ends, also when it fails");
});
