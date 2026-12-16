// TASKS.csv #5210 (usability pilot, PR2) — the buffer diagram's geometry uses the section engine's own selection; the engine does not depend on how many
// survey stations describe the same trace (the station-spacing question of audit item GS-389, asked of the section engine).
import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { bufferDiagram, EXAMPLE, diagramLabels } from "../src/lib/bufferDiagram.js";
import { selectSectionTraces } from "../src/lib/sectionHoles.js";

const trace = (hole_id, pts) => ({ hole_id, pts: pts.map((p, i) => ({ md: i * 10 })), wx: pts.map((p) => p[0]), wy: pts.map((p) => p[1]), wz: pts.map((p) => p[2] ?? 0) });
const a = { x: 0, y: 0 }, b = { x: 100, y: 0 };

test("#5210 the example: D2, D3, D5, D6 inside at 25 m, D1 and D4 outside, 50 m total (the kit's picture)", () => {
  const d = bufferDiagram({ a: EXAMPLE.a, b: EXAMPLE.b, traces: EXAMPLE.traces, buffer: 25 });
  assert.deepEqual(d.holes.filter((h) => h.state === "in").map((h) => h.id), ["D2", "D3", "D5", "D6"]);
  assert.deepEqual(d.holes.filter((h) => h.state === "out").map((h) => h.id), ["D1", "D4"]);
  assert.deepEqual(d.counts, { in: 4, hidden: 0, out: 2 });
});

test("#5210 a hole drilled toward the line is inside though its collar is 80 m out; a hidden one is marked, not counted", () => {
  const traces = [trace("DEV", [[50, 80, 0], [50, 40, -60], [50, 10, -120]]), trace("HID", [[20, 3, 0], [20, 3, -100]]), trace("FAR", [[50, 300, 0], [50, 300, -9]])];
  const d = bufferDiagram({ a, b, traces, buffer: 25, visibleHoles: { HID: false } });
  const st = Object.fromEntries(d.holes.map((h) => [h.id, h.state]));
  assert.deepEqual(st, { DEV: "in", HID: "hidden" }, "FAR is past the window");
  assert.equal(d.holes[0].v > 25, true);
});

test("#5210 a wider-band preview outlines the band without changing the selection", () => {
  const traces = [trace("N", [[50, 40, 0], [50, 40, -50]])];
  const d = bufferDiagram({ a, b, traces, buffer: 25, preview: 50 });
  assert.equal(d.previewBand, 50); assert.equal(d.band, 25); assert.equal(d.counts.in, 0);
});

test("#5210 GS-389 check: the same straight hole described by 2 or 21 stations is selected alike, with the same offsets", () => {
  const line = (n) => trace("S", Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [50, 60 - 70 * t, -120 * t]; })); // 60 m off, drilled to 10 m past the line
  for (const buffer of [5, 25, 50, 75]) {
    const s2 = selectSectionTraces([line(2)], a, b, buffer).inRange, s21 = selectSectionTraces([line(21)], a, b, buffer).inRange;
    assert.equal(s2.length, s21.length, `buffer ${buffer}`);
    if (s2.length) { assert.ok(Math.abs(s2[0].cr.minOffset - s21[0].cr.minOffset) < 1e-6); assert.ok(Math.abs(s2[0].cr.maxOffset - s21[0].cr.maxOffset) < 1e-6); }
  }
});

test("#5210 the read-out: a diagram toggle (Plan / Block, Esc closes), a preview that is applied or cancelled by the user, and Undo", async () => {
  const { readFileSync } = await import("node:fs");
  const r = readFileSync(new URL("../src/modules/viewer/ViewerPartsBufferReadout.jsx", import.meta.url), "utf8");
  for (const k of ["data-buffer-diagram-toggle", "data-buffer-wider", "data-buffer-apply", "data-buffer-cancel-preview", "data-buffer-undo"]) assert.ok(r.includes(k), k);
  assert.match(r, /e\.key === "Escape"/);
  assert.doesNotMatch(r, /onClick=\{\(\) => onApply\(r\.wider/, "the wider buffer is previewed first, never applied by the suggestion itself");
  const d = readFileSync(new URL("../src/modules/viewer/ViewerPartsBufferDiagram.jsx", import.meta.url), "utf8");
  assert.match(d, /data-diagram-view/); assert.match(d, /role="img"/); assert.match(d, /direction: "ltr"/, "geography is not mirrored in right-to-left languages");
  assert.doesNotMatch(d, /#[0-9a-fA-F]{6}/, "theme tokens only");
});

test("#5210 the diagram's counts cover every hole, not only the ones near enough (or under the cap) to draw", () => {
  const at = (id, x, y) => ({ hole_id: id, pts: [{ md: 0 }, { md: 100 }], wx: [x, x], wy: [y, y], wz: [0, -100] });
  const d = bufferDiagram({ a: { x: 0, y: 0 }, b: { x: 200, y: 0 }, traces: [at("A", 20, 0), at("B", 100, 5), at("FAR", 100, 5000)], buffer: 25, cap: 1 });
  assert.equal(d.holes.length, 1);
  assert.deepEqual(d.counts, { in: 2, hidden: 0, out: 1 });
});

test("#5210 labels never stack: a hole whose name would cover another's goes unlabelled, inside holes first", () => {
  const got = diagramLabels([{ id: "OUT-1", x: 100, y: 50, state: "out" }, { id: "IN-1", x: 102, y: 51, state: "in" }, { id: "IN-2", x: 104, y: 52, state: "in" }, { id: "FAR", x: 200, y: 50, state: "out" }]);
  assert.deepEqual([...got].sort(), ["FAR", "IN-1"]);
  assert.equal(diagramLabels(Array.from({ length: 40 }, (_, i) => ({ id: `H${i}`, x: i * 100, y: 0, state: "in" }))).size, 12);
});

test("#5210 the plan toggle has its own key: 'Plan' also means a schedule (Arabic said so)", () => {
  const src = readFileSync(new URL("../src/modules/viewer/ViewerPartsBufferDiagram.jsx", import.meta.url), "utf8");
  assert.ok(src.includes('tr("Plan view")') && !src.includes('tr("Plan")'));
});
