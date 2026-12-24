// TASKS.csv #5646 — assay class limits of 1,250 and 1,254 ppm Cu read '0.125-0.125 %' (1.001 and 1.004 g/t: '1-1 g/t'), and a section's legend
// left out 'below X hidden', so hidden low grades looked like no samples
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assayLegendGroups } from "../src/lib/legendGroups.js";
import { sectionAssayLegend, groupSectionLegend } from "../src/lib/sectionLegend.js";
import { sectionKeyFurniture, furnitureLayout } from "../src/lib/figureFurniture.js";

const groupsOf = (unit, values, maxes, extra = {}, displayUnits = null) => assayLegendGroups({
  assays: values.map((v) => ({ values: { Cu: v } })), assayElements: [{ symbol: "Cu", unit }], assayVisible: true, assayDisplayElements: ["Cu"], displayUnits,
  assayStyle: { Cu: { breaks: maxes.map((max, i) => ({ max, color: ["#111111", "#222222", "#333333"][i] })), ...extra } },
});
const labels = (g) => g[0].items.map((i) => i[0]);

test("#5646 two close limits of a ppm element read in per cent", () => {
  assert.deepEqual(labels(groupsOf("ppm", [5000, 6000], [1250, 1254, 1e9])), ["≤ 0.125 %", "0.125–0.1254 %", "> 0.1254 %"]);
});

test("#5646 close limits in g/t", () => {
  const got = labels(groupsOf("g/t", [1, 2], [1.001, 1.004, 100]));
  assert.deepEqual(got, ["≤ 1.001 g/t", "1.001–1.004 g/t", "> 1.004 g/t"]);
});

test("#5646 limits of 1,000 or more keep their separators; limits already apart keep three digits", () => {
  assert.deepEqual(labels(groupsOf("ppm", [10], [12340, 12345, 1e9])).slice(0, 2), ["≤ 12,340 ppm", "12,340–12,350 ppm"]);
  assert.deepEqual(labels(groupsOf("g/t", [1], [0.12345, 2.5, 100])), ["≤ 0.123 g/t", "0.123–2.5 g/t", "> 2.5 g/t"]);
});

test("#5646 after the project's own unit for the element, and the hidden cut-off beside the lowest limit", () => {
  const got = labels(groupsOf("ppm", [10], [1250, 1254, 1e9], { minCutoff: 1249 }, { Cu: "%" }));
  assert.deepEqual(got, ["≤ 0.125 %", "0.125–0.1254 %", "> 0.1254 %", "below 0.1249 % hidden"]);
});

test("#5646 a section's legend keeps 'below X hidden' as a text row under its element, and grouping twice changes nothing", () => {
  const groups = groupsOf("g/t", [1], [1, 5, 100], { minCutoff: 0.5 });
  const rows = sectionAssayLegend([{ assay: { sym: "Cu" } }], groups);
  assert.deepEqual(rows.at(-1), ["Cu (g/t): below 0.5 g/t hidden", null, { note: true, keep: true }]);
  const grouped = groupSectionLegend([...rows, ["Lithology: LMST", "#00f"]]);
  assert.deepEqual(grouped[0], ["Cu (g/t)", null, { heading: true }]);
  assert.deepEqual(grouped[1], ["≤ 1 g/t", "#111111"]);
  assert.deepEqual(grouped[4], ["below 0.5 g/t hidden", null, { note: true, keep: true }]);
  // the exported PNG / SVG key says it too, with no swatch
  const f = sectionKeyFurniture(grouped);
  assert.deepEqual(f.keys[0].items.at(-1), { label: "below 0.5 g/t hidden", shape: "none" });
  const drawn = furnitureLayout(f, 1200).items;
  assert.ok(drawn.some((i) => i.type === "text" && i.text === "below 0.5 g/t hidden"));
  assert.equal(drawn.filter((i) => i.type === "swatch").length, 4, "three classes and the lithology");
  assert.deepEqual(groupSectionLegend(grouped), grouped);
  // one element, no other layer: still headed, the note under it
  const alone = groupSectionLegend(rows);
  assert.deepEqual([alone.length, alone[0][2], alone.at(-1)[0]], [5, { heading: true }, "below 0.5 g/t hidden"]);
});

test("#5646 the strip log's class key words the limits the same way", () => {
  const src = readFileSync(new URL("../src/components/StripLog.jsx", import.meta.url), "utf8");
  assert.match(src, /distinctBoundFormat\(br\.map\(\(b\) => b\.max\), fmtLegendValue\)/);
});
