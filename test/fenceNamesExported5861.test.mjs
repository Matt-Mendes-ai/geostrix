// TASKS.csv #5861 — the exported Fence has no hover, so the names it leaves out (past three where collars are close) are listed under its title.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { hiddenNames, hiddenNameCount, stackCollarLabels } from "../src/lib/fence.js";
import { fenceFurniture, furnitureLayout } from "../src/lib/figureFurniture.js";

const base = { holeIds: ["A", "B"], azimuth: 90, fitted: true, ve: 1, offsetLimit: 50, bands: false, codes: ["GRN", "BSL"], colorOf: () => "#336699", date: "2026-12-26" };
const text = (f, w = 1100) => furnitureLayout(f, w).items.filter((i) => i.type === "text");
const SAY = "Names not drawn, left to right:";

test("the names left out are the ones the chip counts, in the panel's order", () => {
  const holes = ["F1", "F2", "F3", "F4", "F5", "FAR", "G1"].map((hole_id, i) => ({ hole_id, pts: [{ s: i < 5 ? 0 : 400 * (i - 4) }] }));
  const slots = stackCollarLabels(holes.map((h) => ({ id: h.hole_id, x: h.pts[0].s, y: 0 })));
  assert.deepEqual(hiddenNames(slots, holes), ["F4", "F5"]);
  assert.equal(hiddenNames(slots, holes).length, hiddenNameCount(slots));
  assert.deepEqual(hiddenNames({}, holes), []);
});

test("every name drawn: the exported figure is as it was", () => {
  assert.deepEqual(fenceFurniture({ ...base, hidden: [] }), fenceFurniture(base));
  assert.ok(!text(fenceFurniture(base)).some((t) => t.text.includes("not drawn")));
});

test("the line sits between the title and the caption, and what is below moves down by it", () => {
  const without = text(fenceFurniture(base)), f = fenceFurniture({ ...base, hidden: ["H-12", "H-13"] }), t = text(f);
  assert.equal(t[1].text, `${SAY} H-12, H-13`);
  assert.equal(t[1].fill, t[0].fill); // the title's colour
  const down = furnitureLayout(f, 1100).height - furnitureLayout(fenceFurniture(base), 1100).height;
  assert.ok(down >= 14 && down <= 16, String(down));
  t.slice(2).forEach((x, i) => { assert.equal(x.text, without[i + 1].text); assert.ok(Math.abs(x.y - without[i + 1].y - 14.85) < 0.01); });
});

test("a long list wraps above the caption; very many names end with +N more, and every name is accounted for", () => {
  for (const [n, w] of [[30, 1100], [30, 500], [400, 1100], [400, 500], [1, 160]]) {
    const hidden = Array.from({ length: n }, (_, i) => `HOLE-${100 + i}`), t = text(fenceFurniture({ ...base, hidden }), w), from = t.findIndex((x) => x.text.startsWith("Names")), to = t.findIndex((x) => x.text.startsWith("Section"));
    const lines = t.slice(from, to), said = lines.map((x) => x.text).join(" ");
    assert.ok(lines.length <= 4, `${n} at ${w}: ${lines.length} lines`); assert.ok(lines.every((x) => x.text.length * 0.64 * x.size <= w - 20));
    const named = (said.match(/HOLE-\d+/g) || []), more = Number(said.match(/, \+(\d+) more$/)?.[1] || 0);
    assert.deepEqual(named, hidden.slice(0, named.length)); assert.equal(named.length + more, n);
    if (n === 400) assert.ok(more > 0 && named.length > 10); if (n === 30 && w === 1100) assert.equal(more, 0);
    const ys = t.map((x) => x.y); assert.ok(ys.every((y, i) => !i || y >= ys[i - 1]), "nothing drawn over the lines above");
    assert.ok(t.find((x) => x.text === "GRN").y > lines.at(-1).y, "the key is under the list");
  }
});

test("the Fence window gives the export the names its labels leave out", () => {
  const s = fs.readFileSync("src/components/FenceDiagramModal.jsx", "utf8");
  assert.match(s, /fenceFurniture\(\{ holeIds: [^,]+, hidden: hiddenNames\(slots, panel\.holes\)/);
});
