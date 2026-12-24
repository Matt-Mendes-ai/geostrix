// TASKS.csv #4816 — a finished DC/IP run's section goes to the line it was run on, not to whatever now has its name.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dcipRevision, attachTo } from "../src/lib/dcipBind.js";

const line = (over = {}) => ({ id: "l1", name: "L1", readings: [[0, 1, 2, 3], [1, 2, 3, 4]], rho: [100, 120], ip: [5, 6], savedAt: "then", ...over });
const section = { result: {} };
const run = dcipRevision(line());
const attach = (lines) => attachTo(lines, "l1", (l) => dcipRevision(l) === run, section);

test("#4816 the line as run, or renamed or re-saved since, gets the section", () => {
  for (const l of [line(), line({ name: "East line", savedAt: "later", ip: [5, 6] })]) {
    const out = attach([line({ id: "l0", name: "L0" }), l]);
    assert.equal(out[1].section, section);
    assert.equal(out[1].name, l.name);
    assert.ok(!("section" in out[0]));
  }
});

test("#4816 a deleted line is not recreated", () => {
  assert.equal(attach([]), null);
  assert.equal(attach([line({ id: "l9" })]), null, "another line with the same readings");
});

test("#4816 a line whose readings were replaced keeps its own", () => {
  for (const over of [{ rho: [100, 121] }, { readings: [[0, 1, 2, 3]], rho: [100], ip: [5] }, { ip: null }]) assert.equal(attach([line(over)]), null, JSON.stringify(over));
});

test("#4816 the panel binds the run to the line's id and readings", () => {
  const panel = readFileSync(new URL("../src/components/DcipPanel.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(panel, /saveDcipLine\(\{ name, section:/);
  assert.match(panel, /keepLine\(\{ id: lineId, leftOut: /);
  assert.match(panel, /attachDcipSection\(lineId, \(l\) => dcipRevision\(l\) === revision,/);
  assert.match(readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8"), /const attachDcipSection = useCallback/);
});
