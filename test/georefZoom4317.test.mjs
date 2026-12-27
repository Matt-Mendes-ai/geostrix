// TASKS.csv #4317 (user-sourced) — the map georeferencer had no zoom or pan: a whole scanned sheet (8000 x 6000 px) drawn at 700 px put about
// eleven source pixels under one screen pixel, and a click was rounded to that. Its points are now placed on #632's ImageTiePointCanvas
// (scroll / + / − / Fit zoom, pan, drag a point) in fractional source pixels, which fitAffine takes as they are. Synthetic sheet.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fitAffine, residuals } from "../src/lib/georef.js";
const read = (p) => readFileSync(new URL(`../src/components/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// a synthetic 8000 x 6000 px sheet at 1:50,000 scanned at 400 dpi (about 3.175 m a pixel), turned 1.5 degrees; four grid crosses
const W = 8000, H = 6000, m = 3.175, rot = (1.5 * Math.PI) / 180;
const world = (px, py) => ({ x: 500000 + m * (px * Math.cos(rot) + py * Math.sin(rot)), y: 6200000 + m * (px * Math.sin(rot) - py * Math.cos(rot)) });
const crosses = [[812.37, 640.81], [7210.62, 702.14], [7105.48, 5388.9], [930.25, 5301.66]];

test("#4317 fractional source pixels (zoomed ×8) fit under a pixel; a click rounded at the whole-sheet scale does not", () => {
  const exact = crosses.map(([px, py], i) => ({ id: i, px, py, ...world(px, py) }));
  const fine = exact.map((p) => ({ ...p, px: Math.round(p.px * 8) / 8, py: Math.round(p.py * 8) / 8 })); // an eighth of a source pixel at ×8
  const rf = residuals(fitAffine(fine), fine);
  assert.ok(rf.every((r) => r.error < m / 2), `zoomed: ${rf.map((r) => r.error.toFixed(2)).join(", ")} m`);
  const s = 700 / Math.max(W, H); // the old canvas: Math.round(screen px / displayScale), so a click lands on a multiple of 1 / s source px
  const coarse = exact.map((p) => ({ ...p, px: Math.round(Math.round(p.px * s + 0.37) / s), py: Math.round(Math.round(p.py * s - 0.41) / s) }));
  const rc = residuals(fitAffine(coarse), coarse);
  assert.ok(Math.max(...rc.map((r) => r.error)) > 2 * m, `whole-sheet clicks: ${rc.map((r) => r.error.toFixed(1)).join(", ")} m`);
});

test("#4317 #5779 one screen places and drags points on ImageTiePointCanvas; the table, collars and fit stay", () => {
  const g = read("GeoreferencerModal.jsx");
  assert.ok(g.includes('import ImageTiePointCanvas, { ZoomRow } from "./ImageTiePointCanvas.jsx";'));
  assert.ok(g.includes("<ImageTiePointCanvas image={img} points={points} fill onAdd={addPoint} onMove={(id, px, py) => updatePoint(id, { px, py })}"));
  assert.ok(g.includes("const addPoint = (px, py) => setPoints((p) => [...p, { id: `cp_${Date.now()}_${p.length}`, px, py, x: \"\", y: \"\" }]);"));
  assert.ok(!/onCanvasClick|\/ displayScale\)/.test(g), "the old rounded click is gone");
  for (const k of ["collarControlXY(c,", "residuals(fit, usablePoints)", "r.error.toFixed(2)", "fitAffine(usablePoints)"]) assert.ok(g.includes(k), k);
  const c = read("ImageTiePointCanvas.jsx");
  assert.match(c, /const fit = fill \? Math\.min\(1, [^\n]*image\.width, [^\n]*image\.height\) : Math\.min\(1, maxSize \//, "never larger than its own pixels; the section image keeps its size");
  assert.ok(c.includes("ctx.drawImage(image.bitmap, ox, oy, W / s, H / s, 0, 0, W, H);") || c.includes("drawImage(src.bitmap"), "only the visible part is drawn");
});
