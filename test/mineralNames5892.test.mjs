// TASKS.csv #5892 — Group as Mineralization read 'py' (logged) and a layer 'Pyrite' as two minerals: the total counted the pyrite twice
import test from "node:test"; import assert from "node:assert/strict";
import { groupMinerals } from "../src/lib/groupMinerals.js"; import { mineralKey } from "../src/lib/totalSulphides.js";

const layer = (id, name, rows) => ({ id, name, unit: "%", rows: rows.map(([hole_id, from, to, value]) => ({ hole_id, from, to, value })) });
const log = (rows) => rows.map(([value, from, to, extra]) => ({ hole_id: "H1", from, to, value, extra }));
const at = (g, from) => g.rows.find((r) => r.from === from);
const GN = layer("g", "Galena", [["H1", 0, 5, 3]]);

test("the names come from the list Total sulphides reads; an unknown code is only itself", () => {
  for (const [a, b] of [["py", "Pyrite"], ["PY_pct", "pirita"], ["cpy", "Chalcopyrite"], ["MT_pct", "mt"]]) assert.equal(mineralKey(a), mineralKey(b), `${a} / ${b}`);
  for (const [a, b] of [["py", "po"], ["XQZ", "XQY"], ["mt", "Magnetite"], ["SUL", "MSUL"], ["黄铁矿", "黄铜矿"]]) assert.notEqual(mineralKey(a), mineralKey(b), `${a} / ${b}`);
});
test("py in the log and a layer Pyrite: one mineral, counted once, and no interval lost", () => {
  const old = log([["py", 0, 5, 4], ["py", 5, 10, 2], ["cp", 0, 5, 1]]), before = structuredClone(old);
  const g = groupMinerals([layer("a", "Pyrite", [["H1", 0, 5, 4], ["H1", 10, 12, 6]]), GN], old);
  assert.equal(at(g, 0).extra, 8); // 4 pyrite + 1 + 3, not 12
  assert.equal(at(g, 5).extra, 2); // only the log has it here
  assert.equal(at(g, 10).extra, 6); // only the layer has it here
  assert.equal(g.fields.length, 3); assert.deepEqual(g.fields[0].names, ["py", "Pyrite"]); assert.equal(g.stats.both, undefined);
  assert.equal(at(g, 0).py, 4); assert.equal("Pyrite" in at(g, 0), false); // under the name the log has
  assert.deepEqual(old, before);
});
test("two different per cents in one interval: the larger, and it is said", () => {
  const g = groupMinerals([layer("a", "Pyrite", [["H1", 0, 5, 7]]), GN], log([["py", 0, 5, 4]]));
  assert.equal(at(g, 0).extra, 10); assert.equal(g.stats.both, 1);
});
test("the same name again: the part the new layer does not cover is kept", () => {
  const g = groupMinerals([layer("a", "py", [["H1", 0, 5, 4]]), GN], log([["py", 0, 5, 4], ["py", 5, 10, 2]]));
  assert.equal(at(g, 5)?.extra, 2); assert.equal(at(g, 0).extra, 7);
});
test("two codes of one mineral in one log are two entries and add up", () => {
  const g = groupMinerals([GN, layer("b", "Bornite", [["H1", 0, 5, 1]])], log([["py", 0, 5, 2], ["PYR", 0, 5, 3]]));
  assert.equal(at(g, 0).extra, 9);
});
test("a layer grouped before with the mineral in two fields is one reading", () => {
  const old = [{ hole_id: "H1", from: 0, to: 5, value: "PY", extra: 8, py: 4, Pyrite: 4, _src: "Grouped from custom layers" }];
  assert.equal(at(groupMinerals([GN, layer("b", "Bornite", [["H1", 0, 5, 1]])], old), 0).extra, 8);
});
test("two new layers of one mineral share a field; unknown codes stay two and add up", () => {
  const g = groupMinerals([layer("a", "Pyrite", [["H1", 0, 5, 2]]), layer("b", "PY_pct", [["H1", 0, 5, 2]])], null);
  assert.equal(g.fields.length, 1); assert.equal(at(g, 0).extra, 2);
  assert.equal(at(groupMinerals([layer("a", "XQZ", [["H1", 0, 5, 2]]), layer("b", "XQY", [["H1", 0, 5, 2]])], null), 0).extra, 4);
});
