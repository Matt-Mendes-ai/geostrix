// TASKS.csv #4773 (Codex audit 17, GS-135) — Identify tested each ring of a map polygon alone, so a click in a hole named the polygon around
// it, and an island inside the hole was never found. The map fills a feature's rings together (even-odd, drawMapLayer); Identify now tests
// them together too, the feature drawn last (on top) first, and a hidden category is not identified. Made-up squares.
import test from "node:test";
import assert from "node:assert/strict";
import { mapFeatureAt } from "../src/lib/viewer/identify.js";

const sq = (a, b) => [[a, a], [b, a], [b, b], [a, b], [a, a]];
const outer = { attributes: { name: "Outer" }, parts: [sq(0, 10), sq(2, 8)] }; // a square with a hole
const island = { attributes: { name: "Island" }, parts: [sq(4, 6)] };
const layer = { geomType: "polygon", features: [outer, island] };
const name = (f) => f?.attributes?.name ?? null;

test("a hole is not its polygon; an island in it is found; an ordinary interior and outside as before", () => {
  assert.equal(name(mapFeatureAt(layer, 3, 3, 1)), null, "in the hole: nothing there");
  assert.equal(name(mapFeatureAt(layer, 5, 5, 1)), "Island");
  assert.equal(name(mapFeatureAt(layer, 1, 1, 1)), "Outer");
  assert.equal(name(mapFeatureAt(layer, 12, 12, 1)), null);
});

test("a multipart unit: each part is its feature; the gap between parts is not", () => {
  const two = { attributes: { name: "Two parts" }, parts: [sq(0, 2), sq(5, 7)] };
  const l = { geomType: "polygon", features: [two] };
  assert.equal(name(mapFeatureAt(l, 1, 1, 1)), "Two parts");
  assert.equal(name(mapFeatureAt(l, 6, 6, 1)), "Two parts");
  assert.equal(name(mapFeatureAt(l, 3.5, 3.5, 1)), null);
});

test("overlapping polygons: the one drawn on top (last) answers; a hidden category is skipped", () => {
  const under = { attributes: { name: "Under", unit: "A" }, parts: [sq(0, 10)] };
  const over = { attributes: { name: "Over", unit: "B" }, parts: [sq(3, 7)] };
  const l = { geomType: "polygon", features: [under, over], styleField: "unit", categories: [{ value: "A", color: "#111" }, { value: "B", color: "#222" }] };
  assert.equal(name(mapFeatureAt(l, 5, 5, 1)), "Over");
  const hidden = { ...l, categories: [{ value: "A", color: "#111" }, { value: "B", color: "#222", visible: false }] };
  assert.equal(name(mapFeatureAt(hidden, 5, 5, 1)), "Under", "B is not drawn: what shows there is A");
});

test("lines and points: nearest within the tolerance, as before; a hidden category is skipped", () => {
  const l = { geomType: "polyline", styleField: "kind", categories: [{ value: "fault", color: "#111" }, { value: "road", color: "#222", visible: false }],
    features: [{ attributes: { name: "Fault", kind: "fault" }, parts: [[[0, 0], [10, 0]]] }, { attributes: { name: "Road", kind: "road" }, parts: [[[0, 0.5], [10, 0.5]]] }] };
  assert.equal(name(mapFeatureAt(l, 5, 0.4, 1)), "Fault", "the nearer road is hidden");
  assert.equal(name(mapFeatureAt({ ...l, categories: [] }, 5, 0.4, 1)), "Road");
  assert.equal(name(mapFeatureAt(l, 5, 3, 1)), null);
  const pts = { geomType: "point", features: [{ attributes: { name: "P" }, parts: [[2, 2]] }] };
  assert.equal(name(mapFeatureAt(pts, 2.5, 2, 1)), "P");
});
