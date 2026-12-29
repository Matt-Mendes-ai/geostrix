// TASKS.csv #5877 — the ground a magnetic or gravity survey cannot see is drawn striped (lib/stripes.js), in the 3D View, a slice, a section, a plan and the
// legends; a DC / IP model keeps its plain grey, and so does everything that has no stripes. Before a shell or values on holes are made from a model whose
// drawn ground is mostly unseen, the card asks. Made-up cells.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { buildStore, mount, wait } from "./helpers/twoTabStore.mjs";
import { bandOf, colorForVoxelValue, makeVoxelColorResolverRGB, UNMEASURED_GREY } from "../src/lib/layers.js";
import { asksFirst, diagonals, drawnSeen, isStriped, patternSvg, stepFor, stripesOf, stripeSwatch } from "../src/lib/stripes.js";
import { buildExposedFaces, rectilinearGrid, srgbToLinear } from "../src/lib/voxelFaces.js";
import { sliceImage } from "../src/lib/viewer/sliceMap.js";
import { buildVoxelLookup } from "../src/lib/voxelSample.js";
import { voxelLegendGroups, legendGroupsToItems } from "../src/lib/legendGroups.js";
import { sectionModelLegend, groupSectionLegend } from "../src/lib/sectionLegend.js";
import { sectionKeyFurniture, levelPlanFurniture } from "../src/lib/figureFurniture.js";
import { voxelMeshes } from "../src/lib/kmzModels.js";

const STOPS = [{ value: 0, color: "#0000ff" }, { value: 10, color: "#ff0000" }];
const cell = (i, value, unmeasured) => ({ x: 5 + 10 * i, y: 5, z: 5, dx: 10, dy: 10, dz: 10, value, support: unmeasured ? 0 : 9, ...(unmeasured ? { unmeasured: true } : {}) });
const model = (o = {}) => ({ id: "m1", name: "mag", method: "mag", min: 0, max: 10, stops: STOPS, unmeasured: "grey", seenBody: { side: 100, contrast: 0.02, reference: { side: 100, contrast: 0.02 } }, params: {}, cells: [cell(0, 10), cell(1, 10, true), cell(2, 0, true), cell(3, 0, true)], ...o });

test("striped: a magnetic or gravity model on the saved choice grey; hidden, in colour, DC / IP and an older model are not", () => {
  assert.equal(isStriped(model()), true);
  for (const m of [model({ unmeasured: "hide" }), model({ unmeasured: "colour" }), model({ seenBody: undefined }), { cells: [] }, null]) { assert.equal(isStriped(m), false); if (m) assert.equal(bandOf(m), null); }
});

test("between the grey stripes stands the cell's own colour, dulled; what asks for a plain colour still gets the grey", () => {
  const m = model(), [seen, high, low] = m.cells, at = makeVoxelColorResolverRGB(m, true);
  assert.deepEqual(at(10, seen), [255, 0, 0]);
  assert.deepEqual(at(10, high), [225, 59, 59, 1]); assert.deepEqual(at(0, low), [59, 59, 225, 1]);
  assert.equal(bandOf(m)(10), "rgb(225, 59, 59)");
  assert.equal(colorForVoxelValue(m, 10, high), UNMEASURED_GREY); assert.deepEqual(makeVoxelColorResolverRGB(m)(10, high), [168, 168, 168]);
  assert.deepEqual(makeVoxelColorResolverRGB(model({ seenBody: undefined }), true)(10, high), [168, 168, 168]); // DC / IP
  assert.ok(voxelMeshes(m).parts.some((p) => p.color === "#a8a8a8")); // the KMZ keeps the grey
});

test("3D: a striped cell's faces carry the mark in their red and the colour can be read back; the others are as they were", () => {
  const m = model(), f = buildExposedFaces(m.cells, rectilinearGrid(m.cells), { x: 0, y: 0, z: 0 }, makeVoxelColorResolverRGB(m, true)), reds = new Set(Array.from(f.colors).filter((_, i) => i % 3 === 0).map((v) => +v.toFixed(4)));
  assert.deepEqual([...reds].sort((a, b) => a - b), [-1 - srgbToLinear(225 / 255), -1 - srgbToLinear(59 / 255), 1].map((v) => +v.toFixed(4)));
  assert.equal(f.faces, buildExposedFaces(m.cells, rectilinearGrid(m.cells), { x: 0, y: 0, z: 0 }, makeVoxelColorResolverRGB(m)).faces);
});

test("a 3D slice: a striped texel is marked in its opacity; a thick slab with no seen cell takes the mean of the unseen ones", () => {
  const m = model(), look = (cells, t) => sliceImage({ cells, lookup: buildVoxelLookup(cells), slab: { n: { x: 1, y: 0, z: 0 }, nc: t / 2, t }, origin: { x: 0, y: 0, z: 0 }, rgb: makeVoxelColorResolverRGB(m, true), greyed: true });
  assert.deepEqual([...look(m.cells, 8).rgba.slice(0, 4)], [255, 0, 0, 255]);
  assert.deepEqual([...look(m.cells, 40).rgba.slice(0, 4)], [255, 0, 0, 255]); // a seen one in the slab: its value alone
  const unseen = [cell(0, 10, true), cell(1, 0, true)], q = [...look(unseen, 20).rgba.slice(0, 4)];
  assert.equal(q[3], 254); assert.ok(Math.abs(q[0] - q[2]) < 3, `half way between the two ends: ${q}`);
});

test("the legends: a striped swatch with its colours in the 3D View, Layout, a section's key and the exported figures; grey where the reader has no stripes", () => {
  const [g] = voxelLegendGroups([model()]), [label, colour, opt] = g.after[0];
  assert.deepEqual([label, colour, opt.stripes.length], ["Extrapolated", UNMEASURED_GREY, 4]); assert.match(opt.svg, /^<svg .*rgb\(59, 59, 225\).*rgb\(225, 59, 59\)/);
  assert.deepEqual(legendGroupsToItems([g]).at(-1), g.after[0]);
  const rows = groupSectionLegend([["Lithology: A", "#111111"], ...sectionModelLegend([], [{ name: "mag", legend: g }])]);
  assert.deepEqual(rows.at(-1), g.after[0]); assert.ok(rows.some((r) => r[2]?.heading));
  assert.deepEqual(sectionKeyFurniture(rows).keys.at(-1).items.at(-1), { label: "Extrapolated", color: UNMEASURED_GREY, stripes: opt.stripes });
  assert.deepEqual(levelPlanFurniture([["Extrapolated", UNMEASURED_GREY, { stripes: ["red"] }]]).keys[0].items[0].stripes, ["red"]);
  assert.deepEqual(voxelLegendGroups([model({ seenBody: undefined })])[0].after, [["Extrapolated", UNMEASURED_GREY]]);
});

test("the lines stay inside their box, at the same step whatever the box", () => {
  const box = [3, 7, 40, 25], lines = diagonals(...box, 6.4);
  for (const [x1, y1, x2, y2] of lines) { assert.ok(x1 >= 3 && x2 <= 43 && y2 >= 7 - 1e-9 && y1 <= 32 + 1e-9, String([x1, y1, x2, y2])); assert.ok(Math.abs(x1 + y1 - x2 - y2) < 1e-9); }
  const s = lines.map((l) => l[0] + l[1]); assert.ok(s.every((v, i) => !i || Math.abs(v - s[i - 1] - 6.4 * Math.SQRT2) < 1e-9));
  assert.deepEqual(stripesOf([3, 1, 5, 1.1], String), ["1", "2.3200000000000003", "3.68", "5"]); assert.deepEqual(stripesOf([2, 2], String), ["2"]); assert.deepEqual(stripesOf([], String), []); // a level plan showed the first four cells' colours, all alike
  assert.doesNotMatch(stripeSwatch(["red"]), /undefined|NaN/);
});

// a section 5 km deep and 100 m wide is drawn small to fit its window: its 8-unit stripes ran together into a pale colour (found in the app)
test("a tall or long drawing has wider stripes, so that they still show when it is fitted", () => {
  assert.equal(stepFor(1100, 600), 8); assert.equal(stepFor(300, 8000), 100); assert.equal(stepFor(6000, 500), 40);
  for (const [w, h] of [[300, 8000], [6000, 500], [2400, 2400]]) assert.ok(stepFor(w, h) * Math.min(1300 / w, 560 / h) >= 6, `${w} x ${h}`); // on a 1366 x 768 window
  assert.match(patternSvg("a", 100), /width="100" height="100"[^>]*rotate\(45\)"><rect width="72" height="100" fill="#a8a8a8"/); assert.match(patternSvg("a"), /width="8" height="8".*<rect width="5.76" height="8"/);
  assert.ok(readFileSync(new URL("../src/components/SectionWindow.jsx", import.meta.url), "utf8").includes("patternSvg(`${patId}s`, stepFor(W, totalH))"));
});

test("it asks when under half of the drawn ground, by volume, is seen", () => {
  assert.deepEqual(drawnSeen(model()), { n: 4, seen: 1, share: 0.25 });
  assert.equal(asksFirst(model()).seen, 1);
  assert.equal(asksFirst(model({ threshold: 5 })), null); // 2 drawn, 1 seen: half
  assert.equal(asksFirst(model({ unmeasured: "colour" })), null); assert.equal(asksFirst(model({ seenBody: undefined })), null);
});

const B = await buildStore(`export { VoxelRangeRow } from "./src/modules/viewer/ViewerPartsLate.jsx"; export { default as Card } from "./src/components/BlockModelCard.jsx";`);
const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));
async function ui(which, props) {
  const v = await mount(B); v.put(() => React.createElement(B[which], props)); await wait();
  const all = (f) => v.root.findAll((n) => typeof n.type === "string" && f(n.props, n)), button = (t) => all((_, n) => n.type === "button" && words(n) === t)[0];
  return { all, button, press: async (t) => { button(t).props.onClick(); await wait(); }, ask: () => { const a = all((p) => p["data-ask-unseen"] != null)[0]; return a ? words(a) : null; }, count: () => words(all((p) => p["data-range-count"] != null)[0]) };
}

test("Shell at this range asks: Seen only takes the seen cells, All, extrapolated every one; nothing is offered where none is seen", async () => {
  const got = [], m = model({ threshold: 0, rangeMax: 9.99, cells: [cell(0, 5), ...[1, 2, 3].map((i) => cell(i, 5, true))] }), row = () => ui("VoxelRangeRow", { model: m, others: [m], bins: [1, 1], onUpdate() {}, onShell: (x) => got.push(x.unmeasured) });
  const r = await row(); assert.equal(r.count(), "Showing 4 cells, 1 of them seenReset"); assert.equal(r.ask(), null);
  assert.equal(r.all((p) => p["data-striped-bar"] != null).length, 1);
  await r.press("Shell at this range"); assert.deepEqual(got, []); assert.equal(r.ask(), "Cells seen: 1 of 4.Seen onlyAll, extrapolated");
  await r.press("Seen only"); assert.deepEqual(got, ["grey"]); assert.equal(r.ask(), null);
  await r.press("Shell at this range"); await r.press("All, extrapolated"); assert.deepEqual(got, ["grey", "colour"]);
  const none = await ui("VoxelRangeRow", { model: { ...m, cells: m.cells.map((c) => ({ ...c, unmeasured: true })) }, others: [], onUpdate() {}, onShell() {} });
  assert.equal(none.button("Shell at this range"), undefined);
  const dc = await ui("VoxelRangeRow", { model: { ...m, seenBody: undefined }, others: [], onUpdate() {}, onShell: (x) => got.push(x.unmeasured) });
  await dc.press("Shell at this range"); assert.equal(got.length, 3); assert.equal(dc.all((p) => p["data-striped-bar"] != null).length, 0);
});
