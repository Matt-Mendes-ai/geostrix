// TASKS.csv #5077 (Codex audit 37, GS-423) — four holes with A over B and four others with C over D gave the stack A, C, B, D 'in the same order in most
// holes', though no hole has A or B with C or D: placing C between A and B had no support. stackOrder now reports the connected groups (units linked
// by holes that cut both); the guide proposes one group, says the order between groups is not known, and refuses a stack that spans them (the
// Stratigraphic stack pane is where that order is set). A hole linking the groups joins them. Synthetic logs.
import test from "node:test";
import assert from "node:assert/strict";
import { stackOrder } from "../src/lib/auto/autoUnits.js";
import { ROCK_LAYERS } from "../src/modules/viewer/guided/guidedTools.js";

const pair = (ids, top, bottom) => ids.flatMap((hole_id) => [{ hole_id, from: 0, to: 10, value: top }, { hole_id, from: 10, to: 20, value: bottom }]);
const west = pair(["DH-23-001", "DH-23-002", "DH-23-003", "DH-23-004"], "A", "B"), east = pair(["DH-23-005", "DH-23-006", "DH-23-007", "DH-23-008"], "C", "D");
const ctxOf = (rows) => ({ rows, isCover: () => false, roleOf: () => "stratigraphic" });

test("two unlinked pairs: two partial orders, one proposed, a stack across them refused", () => {
  const s = stackOrder([...west, ...east]);
  assert.deepEqual(s.groups.map((g) => [...g]).sort(), [["A", "B"], ["C", "D"]]);
  const sug = ROCK_LAYERS.suggest(ctxOf([...west, ...east]));
  assert.equal(sug.value.length, 2);
  assert.match(sug.reason, /No hole cuts both (A, B|C, D) and (A, B|C, D): their order is not known\./);
  assert.match(ROCK_LAYERS.check(ctxOf([...west, ...east]), ["A", "C", "B", "D"]), /their order is not known/);
  assert.equal(ROCK_LAYERS.check(ctxOf([...west, ...east]), ["A", "B"]), null);
});

test("a bridging hole links them: one group, the whole stack proposed", () => {
  const bridge = [...pair(["DH-23-009", "DH-23-010", "DH-23-011"], "B", "C")];
  const rows = [...west, ...east, ...bridge], s = stackOrder(rows);
  assert.equal(s.groups.length, 1);
  assert.deepEqual(ROCK_LAYERS.suggest(ctxOf(rows)).value, ["A", "B", "C", "D"]);
  assert.equal(ROCK_LAYERS.check(ctxOf(rows), ["A", "B", "C", "D"]), null);
});
