// TASKS.csv #1417 — a 3D View block-model row's palette link opens that model's card in Geophysics > Block models;
// full names on hover; the card's sliders no longer push the value off the card
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // TASKS.csv #5944
import { viewerSource } from "./helpers/viewerSource.mjs"; // #5945: with the layer list

const vm = viewerSource();
const geo = geophysicsSource();

test("the row's link and its menu item ask for that model's card", () => {
  assert.match(vm, /requestModuleAction\("open-pane", \{ pane: "blocks", ask: \["legend", v\.id\] \}\)/); // #5944: the panel is in 3D Modelling; one function for the row and its menu
  assert.match(vm, /<ListRow key=\{v\.id\} id=\{key\} name=\{v\.name\}/); // #5945: the row gives its name a tooltip
});

test("the panel's card of that id opens, with its legend, and scrolls into view", () => {
  assert.match(geo, /takeAsked\("legend", \(id\) => String\(id\) === String\(model\.id\)\)/);
  assert.match(geo, /data-voxel-id=\{model\.id\}/);
  assert.match(geo, /scrollIntoView/);
});

test("the cutoff and opacity sliders can shrink", () => {
  // TASKS.csv #1780 — the card's cutoff is now the Min / Max range row (ViewerParts VoxelRangeRow); its sliders shrink the same way
  assert.match(readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8"), /\.tl-range-line > input \{[^}]*width: 100%;/); // one line for both since #5946
  assert.match(geo, /<span className="tl-slider"><input type="range" min=\{0\.1\} max=\{1\} step=\{0\.05\} value=\{displayOpacity\}/); // #5944: the panels' own slider, which shrinks by its class
});
