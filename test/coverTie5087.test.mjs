// TASKS.csv #5087 (Codex audit 37, GS-433) — two holes starting with OB and two with TILL, both cover words: reversing the rows changed the suggested
// cover, though neither has more support. A tie is now said and no code is picked: the card names both and asks for the choice, the same in any row
// order; a clear lead still gives its code. Synthetic logs.
import test from "node:test";
import assert from "node:assert/strict";
import { suggestCover } from "../src/lib/auto/autoUnits.js";
import { COVER } from "../src/modules/viewer/guided/guidedTools.js";

const log = (hole_id, top) => [{ hole_id, from: 0, to: 5, value: top }, { hole_id, from: 5, to: 60, value: "AND" }];
const rows = [...log("DH-23-001", "OB"), ...log("DH-23-002", "OB"), ...log("DH-23-003", "TILL"), ...log("DH-23-004", "TILL")];
const ctxOf = (r) => ({ rows: r, describe: () => "" });

test("a tie names both and picks neither, in any row order", () => {
  for (const r of [rows, [...rows].reverse()]) {
    const c = suggestCover(r);
    assert.equal(c.unit, null);
    assert.deepEqual(c.tied, ["OB", "TILL"]);
    const s = COVER.suggest(ctxOf(r));
    assert.equal(s.value, "");
    assert.match(s.reason, /OB, TILL/);
  }
  assert.deepEqual(COVER.choices(ctxOf([...rows].reverse())), COVER.choices(ctxOf(rows)));
});

test("a lead still gives its code", () => {
  const lead = [...rows, ...log("DH-23-005", "OB")];
  assert.equal(suggestCover(lead).unit, "OB");
  assert.equal(COVER.suggest(ctxOf(lead)).value, "OB");
});
