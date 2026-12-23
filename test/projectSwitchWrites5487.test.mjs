// TASKS.csv #5487 — two writes that reached the project on screen with no click after a tab switch: the big geophysics import (read in pieces) and a
// mag / gravity inversion whose project was taken only after planning. Source pins; both were reproduced, and checked after, in the running app.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const between = (s, from, to) => { const a = s.indexOf(from); assert.ok(a >= 0, from); const b = s.indexOf(to, a + from.length); assert.ok(b > a, to); return s.slice(a, b); };

test("a streamed geophysics import stops when another project is shown, and checks again before each write", () => {
  const src = read("src/modules/GeophysicsModule.jsx");
  const streamed = between(src, "const confirmStreamed = async", "\n  const ");
  const taken = streamed.indexOf("const gone = startBatch()");
  assert.ok(taken >= 0 && taken < streamed.indexOf("await stream"), "the project is taken before the read");
  assert.ok(streamed.indexOf("if (gone())") > streamed.lastIndexOf("await stream"), "and checked after it");
  assert.match(streamed, /confirmImportXYZ\(rows, [\s\S]*, gone\);/);
  const confirm = between(src, "const confirmImportXYZ = async", "\n  // ");
  assert.match(confirm, /gone = startBatch\(\)/, "the picker's own Import takes it too");
  for (const write of ["setEpsg(adopted)", "setLayers("]) {
    const at = confirm.indexOf(write), check = confirm.lastIndexOf("if (gone()) return;", at), wait = confirm.lastIndexOf("await ", at);
    assert.ok(check > wait && check < at, `a check between the last await and ${write}`);
  }
});

test("an inversion or forward run is its project's from the press of the button, not from after the plan", () => {
  const src = read("src/components/InversionPanel.jsx");
  const runs = src.split(/\n  const (?=run\w* = async)/).slice(1).map((s) => s.slice(0, s.indexOf("\n  };")));
  const planned = runs.filter((s) => s.includes("await doPlan("));
  assert.ok(planned.length >= 3, "the inversion and both forward runs");
  for (const s of planned) {
    const name = s.slice(0, s.indexOf(" "));
    assert.ok(s.indexOf("claimRun(") >= 0 && s.indexOf("claimRun(") < s.indexOf("await doPlan("), `${name}: the job is registered before the plan`);
    assert.match(s, /startJob: own\.startJob/, `${name}: the run takes that job`);
    assert.doesNotMatch(s, /startJob: startProjectJob/, name);
  }
  assert.doesNotMatch(between(src, "const runInversion = async", "startInversionJob("), /await doPlan\([\s\S]*getProjectToken\(\)/, "the result's token too");
});
