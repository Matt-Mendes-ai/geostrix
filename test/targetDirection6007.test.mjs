// TASKS.csv #6007 — the elevation handed to a planned hole came from the point with the highest value, also on a card favourable when low: it aimed at the
// card's worst sample. Made-up points: one good and one poor sample within the two cells of the target.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { targetElevation } from "../src/lib/evidenceSources.js";
import { membership } from "../src/lib/evidence.js";

const grid = { dx: 10, dy: 10 }, cell = { x: 0, y: 0 };
const pts = [{ x: 0, y: 0, z: 300, value: 0.1 }, { x: 5, y: 0, z: 250, value: 9 }, { x: 20, y: 0, z: 200, value: 2 }, { x: -10, y: 0, z: 150, value: 0.3 }];
const at = (card, list = pts) => targetElevation(cell, [{ pts: list, reach: 100, ...card }], grid);
const orders = (list) => [list, list.slice().reverse(), [...list.slice(2), ...list.slice(0, 2)]];

test("favourable when high: the highest value; when low: the lowest", () => {
  for (const extra of [{}, { floor: 0.01 }, { log: true }, { log: true, floor: 0.01 }]) for (const o of orders(pts)) {
    assert.equal(at({ shape: "increasing", low: 1, high: 20, ...extra }, o).z, 250, JSON.stringify(extra));
    assert.equal(at({ shape: "decreasing", low: 0.05, high: 5, ...extra }, o).z, 300, JSON.stringify(extra));
  }
});

test("equal memberships (past the card's 1 = point, or under its 0): the value further in its direction", () => {
  for (const o of orders(pts)) {
    assert.equal(at({ shape: "increasing", low: 0, high: 0.05 }, o).z, 250, "all at 1");
    assert.equal(at({ shape: "increasing", low: 50, high: 100 }, o).z, 250, "all at 0");
    assert.equal(at({ shape: "decreasing", low: 10, high: 20 }, o).z, 300, "all at 1");
    assert.equal(at({ shape: "decreasing", low: 0.01, high: 0.02 }, o).z, 300, "all at 0");
    assert.equal(at({ shape: "increasing", low: 0.05, high: 0.01 }, o).z, 300, "ends the other way round: low is favoured");
  }
});

test("the point used is the one with the card's own best membership, whatever the ends", () => {
  let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let r = 0; r < 200; r++) {
    const list = Array.from({ length: 12 }, (_, i) => ({ x: rnd() * 40 - 20, y: rnd() * 40 - 20, z: i, value: rnd() * 10 - 1 })), a = rnd() * 8, b = rnd() * 8;
    const card = { shape: rnd() < 0.5 ? "increasing" : "decreasing", low: a, high: b, log: rnd() < 0.5, floor: rnd() < 0.5 ? 0.01 : 0 }; // a > b too: ends typed the other way round
    const m = membership(list.map((p) => p.value), card), z = at(card, list).z;
    assert.equal(m[z], Math.max(...m));
  }
});

test("equal values too: the nearer point, then the higher one; a point with no value or no elevation is not used", () => {
  const same = [{ x: 30, y: 0, z: 100, value: 4 }, { x: 10, y: 0, z: 200, value: 4 }, { x: -10, y: 0, z: 220, value: 4 }, { x: 0, y: 0, z: 90, value: NaN }, { x: 0, y: 0, z: null, value: 50 }];
  for (const shape of ["increasing", "decreasing"]) for (const o of orders(same)) assert.equal(at({ shape, low: 1, high: 9 }, o).z, 220);
  assert.equal(at({ shape: "increasing", low: 1, high: 9 }).dist, 5, "the plan distance of the point used");
});

test("no point under the cell: the mean elevation, whatever the direction", () => {
  const far = [{ x: 60, y: 0, z: 100, value: 1 }, { x: -60, y: 0, z: 200, value: 5 }];
  for (const shape of ["increasing", "decreasing"]) { const t = at({ shape, low: 0, high: 9 }, far); assert.equal(t.from, "mean"); assert.ok(Math.abs(t.z - 150) < 1e-9); }
});

test("the pane gives each card's direction and ends, and the tooltip is true for both", () => {
  const p = readFileSync(new URL("../src/components/EvidenceOverlayPane.jsx", import.meta.url), "utf8");
  assert.match(p, /const card = \{ id: cardId\(l\), values: l\.values, reach: l\.reach \|\| drillReach, shape: l\.shape, low: l\.low, high: l\.high, log: l\.log, floor \};/);
  assert.equal((p.match(/\{ \.\.\.card, pts: /g) || []).length, 2, "numeric, and grade / pXRF");
  const d = readFileSync(new URL("../src/components/EvidenceOverlayDepth.jsx", import.meta.url), "utf8"); assert.doesNotMatch(p + d, /the highest value of the first grade \/ numeric card/);
  assert.equal((d.match(/its most favourable value within/g) || []).length, 2);
});
