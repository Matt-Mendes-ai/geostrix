// TASKS.csv #4196 (Kendal review, #4188): a custom layer's 0 / 1 columns (SWIR white mica, chlorite, epidote present or not, logged at a depth) as bar lanes side by side,
// one per FIELD: found, chosen in the layer's style (barFields), drawn as short bars centred on each depth, shared with the section window and the legend. Made-up data.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { flagFields, flagChoices, barLanes, barLayers, customBars, customBarColour, fieldRows, laneKey, layerKindOf } from "../src/lib/customBars.js";
import { sectionBarSets } from "../src/lib/sectionBars.js";
import { barLegendGroup } from "../src/lib/traceBarsData.js";
import { cleanLayerStyle } from "../src/lib/layerStyle.js";
import { CATEGORICAL_SAFE_COLORS } from "../src/lib/layers.js";
import { viewerSource } from "./helpers/viewerSource.mjs"; // #5945: with the layer list

// a point layer: one row per sample depth, `value` the first flag, the others beside it, plus a grade column that is NOT a flag
const swir = {
  id: "custom_7", name: "SWIR per sample", unit: "",
  rows: [
    { hole_id: "DH-1", depth: 10, value: 1, mica: 1, chlorite: 0, epidote: 0, grade: 0.4 },
    { hole_id: "DH-1", depth: 12, value: 1, mica: 1, chlorite: 1, epidote: 0, grade: 1.1 },
    { hole_id: "DH-1", depth: 14, value: 0, mica: 0, chlorite: 1, epidote: 1, grade: 2.5 },
    { hole_id: "DH-1", depth: 20, value: 0, mica: 0, chlorite: 0, epidote: 1, grade: 0.9 },
    { hole_id: "DH-2", depth: 5, value: 1, mica: 1, chlorite: 0, epidote: 1, grade: 0.2 },
  ],
};
const ivLayer = { id: "custom_8", name: "Alt flag", unit: "", rows: [{ hole_id: "DH-1", from: 0, to: 4, value: 1, sericite: 1 }, { hole_id: "DH-1", from: 4, to: 9, value: 0, sericite: 0 }] };
const text = { id: "custom_9", name: "Lith", rows: [{ hole_id: "DH-1", depth: 3, value: "Basalt", flag: "x" }] };

test("flag fields: the 0 / 1 columns of a layer with depths (the value is named after the layer; a grade column is not a flag)", () => {
  assert.deepEqual(flagFields(swir).map((f) => [f.field, f.label, f.key]), [["value", "SWIR per sample", "custom:custom_7"], ["mica", "mica", "custom:custom_7:mica"], ["chlorite", "chlorite", "custom:custom_7:chlorite"], ["epidote", "epidote", "custom:custom_7:epidote"]]);
  assert.deepEqual(flagFields(ivLayer).map((f) => f.field), ["value", "sericite"], "interval rows count too");
  assert.deepEqual(flagFields(text), [], "text is not a flag");
  assert.deepEqual(flagFields({ id: "x", rows: [{ hole_id: "H", value: 1 }] }), [], "no depth, no bar");
  assert.equal(flagChoices([swir, ivLayer, text]).length, 6);
  assert.equal(laneKey("a"), "custom:a"); assert.equal(laneKey("a", "mica"), "custom:a:mica");
  assert.equal(layerKindOf(swir), "point"); assert.equal(layerKindOf(ivLayer), "interval");
});

test("depth-only rows are short bars centred on the depth: half the gap to the neighbours (at most 2.5 m: 14 m to 20 m is 3 m, so 16.5), a lone row 0.5 m each side", () => {
  const r = fieldRows(swir, "mica", true).filter((x) => x.hole_id === "DH-1").sort((a, b) => a.from - b.from);
  assert.deepEqual(r.map((x) => [x.from, x.to, x.v]), [[9, 11, 1], [11, 13, 1], [13, 16.5, 0], [17.5, 22.5, 0]]);
  assert.deepEqual(fieldRows(swir, "mica", true).filter((x) => x.hole_id === "DH-2").map((x) => [x.from, x.to]), [[4.5, 5.5]]);
  assert.deepEqual(fieldRows(swir, "mica", false), [], "without points a depth row has no interval (the old bars)");
  assert.deepEqual(fieldRows(ivLayer, "sericite", false).map((x) => [x.from, x.to, x.v]), [[0, 4, 1], [4, 9, 0]]);
});

test("the lanes drawn: the layer's value bar then its flag fields, in layer order, shown only, at most six", () => {
  const styles = { "custom:custom_7": { barFields: ["mica", "epidote"] }, "custom:custom_8": { bar: true, barFields: ["sericite", "value"] } };
  const lanes = barLanes([swir, ivLayer, text], {}, styles);
  assert.deepEqual(lanes.map((l) => [l.layer.id, l.field, l.points]), [["custom_7", "mica", true], ["custom_7", "epidote", true], ["custom_8", "value", false], ["custom_8", "sericite", true]], "'value' once when the layer's own bar is on");
  assert.deepEqual(barLanes([swir, ivLayer], { custom_7: false }, styles).map((l) => l.layer.id), ["custom_8", "custom_8"], "a layer hidden in 3D draws nothing");
  assert.equal(barLanes([swir], {}, { "custom:custom_7": { barFields: ["a", "b", "c", "d", "e", "f", "g"] } }).length, 6);
  assert.deepEqual(barLayers([swir, ivLayer], {}, styles).map((l) => l.id), ["custom_8"], "the old layer bars are unchanged");
});

test("lanes side by side: a 1 is a full bar, a 0 nothing, each field its own lane after the minerals, 'present' in the scale, the palette colours", () => {
  const lanes = barLanes([swir], {}, { "custom:custom_7": { barFields: ["mica", "chlorite", "epidote"] } });
  const { bars, scale } = customBars(lanes, { laneStart: 2 });
  assert.deepEqual(scale.map((s) => [s.id, s.label, s.lane, s.full, s.flag]), [["custom:custom_7:mica", "mica", 2, 1, true], ["custom:custom_7:chlorite", "chlorite", 3, 1, true], ["custom:custom_7:epidote", "epidote", 4, 1, true]]);
  assert.deepEqual(bars.filter((b) => b.lane === 2).map((b) => [b.hole_id, b.from, b.to, b.f]), [["DH-1", 9, 11, 1], ["DH-1", 11, 13, 1], ["DH-2", 4.5, 5.5, 1]]);
  assert.deepEqual(bars.filter((b) => b.lane === 3).map((b) => b.from), [11, 13], "chlorite: the 12 m and 14 m samples");
  assert.ok(bars.every((b) => b.f === 1 && b.v === 1));
  assert.equal(customBarColour(swir, 3, { "custom:custom_7": { color: "#112233" } }, "chlorite"), CATEGORICAL_SAFE_COLORS[3], "a flag field takes the palette, not its layer's one colour");
  assert.equal(customBarColour(swir, 3, { "custom:custom_7": { color: "#112233" } }), "#112233", "the layer's own value bar keeps its colour");
  assert.equal(customBars([ivLayer]).scale[0].id, "custom:custom_8", "a bare layer is still its value lane (#4008)");
  assert.deepEqual(customBars([swir]).bars, [], "...and a point layer's value still draws nothing there");
  // the legend and the section key say 'present', not '▮ = 1'
  assert.equal(barLegendGroup("custom_bars", "Custom layer bars", scale, () => "#abc").items[0][2].value, "▮ = present");
});

test("the section: the flag lanes follow the minerals on this section's holes, clipped to the buffer, with 'present' key rows", () => {
  const styles = { "custom:custom_7": { barFields: ["mica", "epidote"] } };
  const clip = (h, f, t) => (h === "DH-1" ? [[Math.max(f, 10), Math.min(t, 13)]].filter(([a, b]) => b > a) : []);
  const s = sectionBarSets({ holeIds: new Set(["DH-1"]), clip, custom: { layers: barLanes([swir], {}, styles), styles } });
  assert.deepEqual(s.mineralBars.lanes.map((l) => [l.label, l.flag]), [["mica", true], ["epidote", true]]);
  assert.deepEqual(s.mineralBars.bars.map((b) => [b.lane, b.from, b.to]), [[0, 10, 11], [0, 11, 13]], "epidote has 1 only at 14 m and 20 m: nothing inside the buffer; DH-2 is off the section");
  assert.deepEqual(s.keyRows.map((r) => r[0]), ["Custom layer bars: mica ▮ = present", "Custom layer bars: epidote ▮ = present"]);
  assert.equal(s.mineralBars.lanes[1].colour, CATEGORICAL_SAFE_COLORS[1]);
});

test("the choice is saved with the project: barFields survive the style clean (a list of names, no duplicates, six at most), empty drops it", () => {
  assert.deepEqual(cleanLayerStyle({ barFields: ["mica", "mica", "chlorite", 5, ""] }, "point"), { barFields: ["mica", "chlorite"] });
  assert.equal(cleanLayerStyle({ barFields: [] }, "point"), null);
  assert.equal(cleanLayerStyle({ barFields: ["a", "b", "c", "d", "e", "f", "g", "h"] }, "point").barFields.length, 6);
  const s = cleanLayerStyle({ shape: "cube", barFields: ["mica"] }, "point");
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s, "plain JSON: it round-trips through a saved project");
});

test("wiring: the Style dialog row and the chooser are lazy, the 3D hook and the section use the lanes, the legend group reaches the overlay", () => {
  const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(read("src/components/CustomBarRow.jsx"), /retryLazy\(\(\) => import\("\.\/FlagBarsRow\.jsx"\)\)/, "the flag row loads with the Style dialog's Bars row, not at startup");
  assert.match(read("src/components/LayerStyleModal.jsx"), /\(target\.bars \|\| customLayer\) && <CustomBarRow/);
  assert.match(read("src/lib/viewer/useTraceBars.js"), /cb\.barLanes\(/);
  assert.match(read("src/modules/viewer/sectionPayload.js"), /barLanes\(customLayers, customVisible, layerStyles\)/);
  const vm = viewerSource();
  assert.match(vm, /\.\.\.customBarLegend,/); assert.match(vm, /onLegend: setCustomBarLegend/); assert.match(vm, /setFields: \(id, barFields, kind\)/);
  assert.doesNotMatch(read("src/lib/viewer/useTraceBars.js"), /^import .*customBars/m, "customBars.js stays a dynamic import (startup size)");
});
