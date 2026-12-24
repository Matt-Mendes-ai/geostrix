// TASKS.csv #5645 — axis and ramp labels were cut to three digits: a long section at 1,500 m with ticks every 2 m read 1,500 1,500 1,500 1,510,
// and forty contour levels printed their labels over one another
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { layoutLongSection, drawLongSection } from "../src/lib/longSectionFigure.js";
import { legendScale } from "../src/lib/legendScale.js";
import { fmtSig3 } from "../src/lib/numberFormat.js";
import { axisFig, axisFigAt, axisTicks, tickDigits } from "../src/lib/numberFormat.js";

function drawn(grid, levels) {
  const L = layoutLongSection(grid, { width: 1600, count: 1 }), texts = [];
  const ctx = new Proxy({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) }, { get: (t, k) => (k in t ? t[k] : k === "fillText" ? (s, x, y) => texts.push({ s: String(s), x, y }) : () => {}), set: () => true });
  drawLongSection(ctx, L, grid, [{ title: "t", values: grid.v, levels, unit: "u" }]);
  return { L, texts };
}
const gridOf = (x0, y0, spanA, spanE, cell) => { const nx = Math.round(spanA / cell), ny = Math.round(spanE / cell); return { x0: x0 + cell / 2, y0: y0 + cell / 2, nx, ny, cell, hull: [], v: new Float64Array(nx * ny).fill(1) }; };
const num = (s) => Number(s.replaceAll(",", ""));
// the elevation labels stand left of the plot, the along-strike ones under it
const elevs = ({ L, texts }) => texts.filter((t) => t.x === L.panels[0].x - 8).map((t) => t.s);
const alongs = ({ L, texts }) => texts.filter((t) => t.y === L.panels[0].y + L.panels[0].h + 14).map((t) => t.s);

for (const [y0, spanE] of [[1500, 10], [-1510, 10], [2999.5, 2.5], [0, 1]]) {
  test(`#5645 elevation labels from ${y0}, ${spanE} m high: each its own value`, () => {
    const got = elevs(drawn(gridOf(0, y0, 100, spanE, 0.5), [0.5, 2]));
    assert.ok(got.length >= 4, got.join(" "));
    assert.equal(new Set(got).size, got.length, got.join(" "));
    const v = got.map(num), step = v[1] - v[0];
    assert.ok(step > 0 && v.every((x, i) => Math.abs(x - v[0] - i * step) < 1e-9), `evenly spaced: ${got.join(" ")}`);
    assert.ok(v[0] >= y0 - 1e-9 && v.at(-1) <= y0 + spanE + 1e-9, got.join(" "));
  });
}

test("#5645 along strike too, far from zero", () => {
  const got = alongs(drawn(gridOf(12000, 0, 24, 10, 1), [0.5, 2]));
  assert.ok(got.length >= 4, got.join(" "));
  assert.equal(new Set(got).size, got.length, got.join(" "));
  assert.ok(got.includes("12,002"), got.join(" "));
});

test("#5645 forty levels: labels a font's height apart, both ends kept; a few levels keep every label", () => {
  const grid = gridOf(0, 0, 1000, 80, 5), levels = Array.from({ length: 40 }, (_, i) => +(1 + i * 0.1).toFixed(1));
  const { L, texts } = drawn(grid, levels);
  const legend = texts.filter((t) => t.x === L.panels[0].x + L.panels[0].w + 62);
  const ys = legend.map((t) => t.y).sort((a, b) => a - b);
  assert.ok(ys.every((y, i) => i === 0 || y - ys[i - 1] >= 12), ys.join(" "));
  assert.ok(legend.length >= 4, `${legend.length}`);
  assert.ok(legend.some((t) => t.s === "1") && legend.some((t) => t.s === "4.9"), legend.map((t) => t.s).join(" "));
  const few = drawn(grid, [1, 2, 3]);
  assert.equal(few.texts.filter((t) => t.x === few.L.panels[0].x + few.L.panels[0].w + 62).length, 3);
});

test("#5645 levels that three digits would merge stay apart", () => {
  const { L, texts } = drawn(gridOf(0, 0, 200, 100, 5), [1500, 1501, 1502]);
  assert.deepEqual(texts.filter((t) => t.x === L.panels[0].x + L.panels[0].w + 62).map((t) => t.s), ["1,500", "1,501", "1,502"]);
});

test("#5645 a colour bar's ends and ticks: 1,500 to 1,504 m elevation reads as five different numbers", () => {
  const model = { colorMode: "continuous", stops: [{ value: 1500, color: "#000000" }, { value: 1504, color: "#ffffff" }] };
  const r = legendScale(model, 1500, 1504, (x) => fmtSig3(x), { linearTicks: true });
  const all = [r.minLabel, ...r.ticks.map((t) => t.label), r.maxLabel];
  assert.ok(r.ticks.length >= 3);
  assert.equal(new Set(all).size, all.length, all.join(" "));
  assert.ok(all.every((s) => /^1,50\d(\.\d+)?$/.test(s)), all.join(" "));
});

test("#5645 box plot ticks: as many digits as the tick needs, three where that is exact", () => {
  const ticks = axisTicks(1001.2, 1009.4);
  const p = tickDigits(ticks), labels = ticks.map((v) => axisFigAt(v, p));
  assert.deepEqual(labels.map(Number), ticks);
  assert.equal(tickDigits(axisTicks(0, 1000)), 3);
  assert.equal(axisFig(1000), "1000");
  const src = readFileSync(new URL("../src/components/GradeStatistics.jsx", import.meta.url), "utf8");
  assert.match(src, /axisFigAt\(v, digits\)/);
  assert.match(src, /axisFigAt\(low, digits\)/);
});
