// TASKS.csv #5012 (Codex audit 33, GS-359) — Number(null) and Number("  ") are 0: an orientation-quality interval with no start (end 15, quality 4)
// ran from 0 and left out an 11 m pick under a "<= 1" limit, and a pick with a blank depth took the collar interval's quality. A blank start, end
// or depth is unknown now; a written 0 is still 0. Synthetic hole DH-23-001.
import test from "node:test";
import assert from "node:assert/strict";
import { oriQualityIndex, pickQuality, filterByQuality } from "../src/lib/oriQuality.js";

const layer = (from, to = 15, value = 4) => ({ rows: [{ hole_id: "DH-23-001", from, to, value }] });

test("a blank interval start is not 0: the 11 m pick keeps an unknown quality and stays in", () => {
  for (const from of [null, "", "  ", undefined]) {
    const idx = oriQualityIndex(layer(from));
    const r = filterByQuality([{ hole_id: "DH-23-001", depth: 11 }], 1, idx);
    assert.deepEqual([r.kept.length, r.dropped, r.unknown], [1, 0, 1], JSON.stringify(from));
  }
});

test("a genuine 0 start still holds the 11 m pick", () => {
  const idx = oriQualityIndex(layer(0));
  assert.equal(pickQuality({ hole_id: "DH-23-001", depth: 11 }, idx), 4);
  assert.equal(filterByQuality([{ hole_id: "DH-23-001", depth: 11 }], 1, idx).dropped, 1);
  assert.equal(pickQuality({ hole_id: "DH-23-001", depth: "0" }, idx), 4);
});

test("a pick with a blank or unknown depth takes no interval's quality", () => {
  const idx = oriQualityIndex(layer(0));
  for (const depth of [null, "", " ", undefined]) assert.equal(pickQuality({ hole_id: "DH-23-001", depth }, idx), null, JSON.stringify(depth));
});
