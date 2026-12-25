// TASKS.csv #5719 — assay bars and a new model legend in the holes' classes and colours when they show the same element
import test from "node:test";
import assert from "node:assert/strict";
import { assayBars } from "../src/lib/traceBarsData.js";
import { sectionBarSets, withAssayBarLook } from "../src/lib/sectionBars.js";
import { assayLegendGroups, BAR_SCALE_GREY, assayHue } from "../src/lib/legendGroups.js";
import { elementClasses } from "../src/lib/viewer/modelLegendOnAdd.js";
import { noteShown, rampColour } from "../src/lib/gradeRamp.js";

const rows = [{ hole_id: "a", from: 0, to: 1, values: { Au: 0.2, Cu: 1 } }, { hole_id: "a", from: 1, to: 2, values: { Au: 5, Cu: 2 } }];
const elements = [{ symbol: "Au", unit: "g/t" }, { symbol: "Cu", unit: "%" }];
const assayStyle = { Au: { breaks: [{ max: 1, color: "#111111" }, { max: 10, color: "#222222" }] } };
const legend = (more) => assayLegendGroups({ assays: rows, assayElements: elements, assayVisible: true, assayDisplayElements: ["Au", "Cu"], assayStyle, ...more });

test("a bar carries its value, so it takes its class colour", () => {
  assert.deepEqual(assayBars(rows, ["Au"]).bars.map((b) => b.v), [0.2, 5]);
});

test("the bars' legend keys the classes as the holes' legend does, then each scale: grey for an element with classes", () => {
  const groups = legend({ bars: true });
  assert.deepEqual(groups.map((g) => g.key), ["assay_Au", "assay_bars"]);
  assert.deepEqual(groups[0].items, legend({})[0].items);
  assert.deepEqual(groups[1].items.map((i) => i[1]), [BAR_SCALE_GREY, assayHue("Cu", elements)]);
});

test("a section's bars keep the class colour of the point; an element with none takes its hue", () => {
  const set = sectionBarSets({ holeIds: new Set(["a"]), assay: { on: true, rows, syms: ["Au", "Cu"], units: {}, hue: () => "#0000ff", classed: (s) => s === "Au" } });
  const looked = withAssayBarLook([{ color: "#111111", assay: { sym: "Au", value: 0.2 } }, { color: "#abcdef", assay: { sym: "Cu", value: 1 } }], set.assayLanes);
  assert.deepEqual(looked.map((p) => p.color), ["#111111", "#0000ff"]);
});

test("a model's legend takes the classes as the holes would draw them: the ramp when alone, their own colours beside others", () => {
  const style = { Au: { breaks: [{ max: 1, color: "#111111", seeded: true, ramp: true }, { max: 10, color: "#222222", seeded: true, ramp: true }] } };
  noteShown(0);
  assert.deepEqual(elementClasses(style, "Au").breaks.map((b) => b.color), [rampColour(0, 2), rampColour(1, 2)]);
  noteShown(2);
  assert.deepEqual(elementClasses(style, "Au").breaks.map((b) => b.color), ["#111111", "#222222"]);
  noteShown(1);
  assert.deepEqual(elementClasses({ Au: { breaks: assayStyle.Au.breaks } }, "Au").breaks, assayStyle.Au.breaks, "a saved or edited class keeps its colour");
});
