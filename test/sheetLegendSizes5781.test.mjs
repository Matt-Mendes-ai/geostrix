// TASKS.csv #5781 — a sheet's legend keys what its 3D viewport draws of a Mineralization layer: the widths ('Width by') and the bars.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { categoryLegendGroups } from "../src/lib/legendGroups.js";

const rows = [{ hole_id: "A", from: 0, to: 1, value: "Py", extra: 5, total: 5 }, { hole_id: "A", from: 1, to: 2, value: "Cpy", extra: 2, total: 2 }];
const keys = (mnlgy) => categoryLegendGroups({ keys: ["mnlgy"], layers: { mnlgy: rows }, layerVisible: { mnlgy: true }, labelFor: (k, v) => v, colorFor: () => "#c2410c", styles: { mnlgy } }).map((g) => g.key);

test("widths and bars are keyed, whether the layer is coloured by its codes or by a number", () => {
  assert.deepEqual(keys({ widthBy: "total", bars: ["code:Py"] }), ["mnlgy", "mnlgy_bars", "mnlgy_width"]);
  assert.deepEqual(keys({ colourBy: "total", widthBy: "total", bars: ["code:Py"] }), ["mnlgy", "mnlgy_bars", "mnlgy_width"]);
});

test("the sheet's legend is built from the layer's whole style", () => {
  const s = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  // #5778: the look for an old, miscoloured legend still compares colours only
  assert.match(s, /styles: byData === "before" \? \{\} : byData \? colourByOnly\(look\) : look \}\)/);
});
