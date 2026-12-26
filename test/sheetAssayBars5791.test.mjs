// TASKS.csv #5791 — a sheet's legend left out the scale of the assay bars the view draws along its holes. The bar's scale is from every sample of the
// project, as in the 3D View, also when the legend's frame holds only some holes. Made-up numbers.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assayLegendGroups } from "../src/lib/legendGroups.js";

const row = (hole_id, from, Au) => ({ hole_id, from, to: from + 1, values: { Au } });
const all = [...[1, 2, 3].map((v) => row("SYN-near", v, v)), ...Array.from({ length: 50 }, (_, i) => row("SYN-far", i, 40))];
const inFrame = all.filter((r) => r.hole_id === "SYN-near");
const args = { assayElements: [{ symbol: "Au", unit: "g/t" }], assayVisible: true, assayDisplayElements: ["Au"], assayStyle: { Au: { breaks: [{ max: 5, color: "#111111" }, { max: 100, color: "#222222" }] } } };
const scaleRow = (groups) => groups.find((g) => g.key === "assay_bars")?.items[0]?.[2]?.value;

test("#5791 the bar scale is of every sample, not only those in the frame", () => {
  const view = scaleRow(assayLegendGroups({ ...args, assays: all, bars: true }));
  assert.equal(view, "▮ = 40 g/t");
  assert.equal(scaleRow(assayLegendGroups({ ...args, assays: inFrame, barsFrom: all, bars: true })), view);
  assert.deepEqual(assayLegendGroups({ ...args, assays: [], barsFrom: all, bars: true }), []); // no assayed hole in the frame: no key
});

test("#5791 the sheet legend asks for the bars' key, with every sample for its scale", () => {
  const src = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  assert.match(src, /assays: inFrame\(assays\), bars: !!look\?\.assay\?\.bars, barsFrom: assays/);
});
