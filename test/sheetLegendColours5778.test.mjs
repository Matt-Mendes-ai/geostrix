// TASKS.csv #5778 — a sheet's legend lists what the holes in its frame have, in the colours the 3D view draws: those come from the whole layer.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { customColour, customLegendGroups } from "../src/lib/customColour.js";
import { numericLayerLegendGroups, categoryLegendGroups, colourByOnly, legendGroupsToItems } from "../src/lib/legendGroups.js";
import { fieldColourer } from "../src/lib/fieldColours.js";
import { legendMiscoloured } from "../src/lib/layoutLegendSync.js";
import { layerWith } from "../src/lib/tableFields.js";
import { numericClips, numericLayerColorFn } from "../src/lib/numericClip.js";

const row = (h, i, v, x = {}) => ({ hole_id: h, from: i, to: i + 1, value: v, ...x });
const inFrame = (rows) => rows.filter((r) => r.hole_id === "DH-23-002");
const legend = (layer, st = {}) => customLegendGroups([{ ...layer, rows: inFrame(layer.rows), colourRows: layer.rows }], {}, st)[0];

test("a custom layer's codes: only the frame's, each in the colour it is drawn in", () => {
  const layer = { id: "u", name: "Unit", rows: [row("DH-23-001", 0, "A1"), row("DH-23-001", 1, "B2"), row("DH-23-002", 0, "B2"), row("DH-23-002", 1, "C3")] };
  const items = legend(layer).items;
  assert.deepEqual(items.map(([k]) => k).sort(), ["B2", "C3"]);
  for (const [k, c] of items) assert.equal(c, customColour(layer, {}, { value: k }), k);
});

test("a custom layer's numbers: the ramp and its classes span the range the view colours by", () => {
  const rows = []; for (let i = 0; i < 100; i++) rows.push(row("DH-23-001", i, 10 + i), row("DH-23-002", i, 10 + i / 10));
  const layer = { id: "g", name: "Gamma", rows }, all = customLegendGroups([layer])[0].ramp, got = legend(layer).ramp;
  assert.deepEqual([got.min, got.max, got.minLabel, got.maxLabel], [all.min, all.max, all.minLabel, all.maxLabel]);
  const st = { "custom:g": { classes: 4 } };
  assert.deepEqual(legend(layer, st).items, customLegendGroups([layer], {}, st)[0].items);
});

test("a custom layer's 0 / 1 column stays present / absent where the frame has only one of them", () => {
  const rows = []; for (let i = 0; i < 10; i++) rows.push(row("DH-23-001", i, i % 2), row("DH-23-002", i, 1));
  const layer = { id: "f", name: "Epidote seen", rows };
  assert.equal(legend(layer).items.find(([k]) => /1/.test(k))[1], customColour(layer, {}, { value: 1 }));
});

const sg = [];
for (let i = 0; i < 20; i++) sg.push(row("DH-23-001", i, 2.7 + i / 20, { method: "MEASURED" }));
for (let i = 0; i < 12; i++) sg.push(row("DH-23-002", i, 2.6 + i / 100, { method: i < 9 ? "CALC" : "MEASURED" }));
const numeric = (sym, rows) => numericLayerLegendGroups({ layers: { sg: rows }, colourLayers: { sg }, layerVisible: { sg: true }, colorOf: numericLayerColorFn(sym, numericClips({ sg })), symbology: sym, clips: numericClips({ sg }) })[0];

test("a density coloured by its method: the drawn colours, the frame's counts, and one method alone is still listed", () => {
  const sym = { sg: { byField: { field: "method", hidden: [] } } }, drawn = fieldColourer(sym.sg, sg);
  const g = numeric(sym, inFrame(sg));
  assert.deepEqual(g.items, [["method: MEASURED (3)", drawn.colourOf({ method: "MEASURED" })], ["method: CALC (9)", drawn.colourOf({ method: "CALC" })]]);
  assert.deepEqual(numeric(sym, sg.filter((r) => r.hole_id === "DH-23-001")).items, [["method: MEASURED (20)", drawn.colourOf({ method: "MEASURED" })]]);
});

test("a density over its full range: the whole layer's range, as drawn; with its own stops nothing changes", () => {
  const r = numeric({ sg: { fullRange: true } }, inFrame(sg)).ramp;
  assert.deepEqual([r.min, r.max], [2.6, Math.max(...sg.map((x) => x.value))]);
  const stops = { sg: { stops: [{ value: 2.6, color: "#0000ff" }, { value: 3.6, color: "#ff0000" }], colorMode: "ramp" } };
  assert.equal(numeric(stops, inFrame(sg)).ramp.max, 2.71);
});

test("a Mineralization layer coloured by one of its numbers: that ramp on the sheet, not the codes", () => {
  const rows = []; for (let i = 0; i < 10; i++) rows.push(row("DH-23-002", i, i % 2 ? "PY" : "CPY", { total: i * 3 + 1 }));
  const st = { mnlgy: { colourBy: "total", widthBy: "total" }, litho: { opacity: 0.5 } }, base = { keys: ["mnlgy"], layers: { mnlgy: rows }, layerVisible: { mnlgy: true }, labelFor: (k, v) => v, colorFor: () => "#123456" };
  assert.deepEqual(Object.keys(colourByOnly(st)), ["mnlgy"]); assert.deepEqual(colourByOnly(undefined), {});
  const items = legendGroupsToItems(categoryLegendGroups({ ...base, styles: colourByOnly(st) }));
  assert.equal(items.length, 1); assert.ok(items[0][2].ramp); assert.equal(items[0][2].ramp.minLabel, "1");
  assert.deepEqual(categoryLegendGroups({ ...base, styles: colourByOnly({}) }), categoryLegendGroups(base), "no number chosen: the codes, as before");
});

test("the sheet passes the whole layers to both builders", () => {
  const s = fs.readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  assert.match(s, /byData === "before" \? null : \{ colourRows: rowsRefOf\(l\) \}/); assert.match(s, /symbology: sym, clips, colourLayers: \(byData !== "before" && layers\) \|\| undefined/); assert.match(s, /const look = theme\.layerStyles \|\| viewerUiState\?\.layerStyles;/); assert.match(s, /styles: byData === "before" \? \{\} : byData \? colourByOnly\(look\) : look/);
});

const units = { id: "u", name: "Unit", rows: [row("DH-23-001", 0, "A1"), row("DH-23-001", 1, "B2"), row("DH-23-002", 0, "B2"), row("DH-23-002", 1, "C3")] };
const both = (layer, st = {}) => [customLegendGroups([layerWith(layer, { rows: inFrame(layer.rows) })], {}, st), customLegendGroups([layerWith(layer, { rows: inFrame(layer.rows), colourRows: layer.rows })], {}, st)];

test("an old sheet's legend is known by the fault's own colours, and nothing else is", () => {
  const [was, now] = both(units), other = { key: "litho", label: "Lithology", items: [["AND", "#777777"]] };
  assert.equal(legendMiscoloured(legendGroupsToItems(was), was, now), true, "one group: no heading");
  assert.equal(legendMiscoloured(legendGroupsToItems([other, ...was]), was, now), true);
  assert.equal(legendMiscoloured(legendGroupsToItems([other, ...now]), was, now), false, "loaded again");
  assert.equal(legendMiscoloured(legendGroupsToItems([other]), was, now), false, "the layer is not in this legend");
  const edited = legendGroupsToItems([other, ...was]).map(([l, c, o]) => (o ? [l, c, o] : [`${l} unit`, c]));
  assert.equal(legendMiscoloured(edited, was, now), false, "renamed by hand: the person's own");
  assert.equal(legendMiscoloured(legendGroupsToItems([{ ...was[0], items: [["B2", "#abcdef"], ["C3", "#fedcba"]] }]), was, now), false, "neither: the data has changed since");
  assert.equal(legendMiscoloured(null, was, now), false); assert.equal(legendMiscoloured(legendGroupsToItems(now), now, now), false);
});

test("the same for a ramp, a 0 / 1 column, a method and a Mineralization layer by a number", () => {
  const g = []; for (let i = 0; i < 100; i++) g.push(row("DH-23-001", i, 10 + i), row("DH-23-002", i, 10 + i / 10));
  const f = []; for (let i = 0; i < 10; i++) f.push(row("DH-23-001", i, i % 2), row("DH-23-002", i, 1));
  for (const layer of [{ id: "g", name: "Gamma", rows: g }, { id: "f", name: "Epidote seen", rows: f }]) {
    const [was, now] = both(layer); assert.equal(legendMiscoloured(legendGroupsToItems(was), was, now), true, layer.name); assert.equal(legendMiscoloured(legendGroupsToItems(now), was, now), false, layer.name);
  }
  const sym = { sg: { byField: { field: "method", hidden: [] } } }, now = [numeric(sym, inFrame(sg))];
  const was = numericLayerLegendGroups({ layers: { sg: inFrame(sg) }, layerVisible: { sg: true }, colorOf: numericLayerColorFn(sym, {}), symbology: sym, clips: {} });
  assert.equal(legendMiscoloured(legendGroupsToItems(was), was, now), true); assert.equal(legendMiscoloured(legendGroupsToItems(now), was, now), false);
  const m = []; for (let i = 0; i < 10; i++) m.push(row("DH-23-002", i, i % 2 ? "PY" : "CPY", { total: i * 3 + 1 }));
  const base = { keys: ["mnlgy"], layers: { mnlgy: m }, layerVisible: { mnlgy: true }, labelFor: (k, v) => v, colorFor: () => "#123456" };
  const a = categoryLegendGroups(base), b = categoryLegendGroups({ ...base, styles: colourByOnly({ mnlgy: { colourBy: "total" } }) });
  assert.equal(legendMiscoloured(legendGroupsToItems(a), a, b), true); assert.equal(legendMiscoloured(legendGroupsToItems(b), a, b), false);
});

test("a page is asked once until its legend, its map or the data changes, and never for a legend loaded since", () => {
  const l = fs.readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  assert.match(l, /e\.items\?\.length && !e\.wholeLayer\)/); assert.match(l, /autoReloaded: auto, wholeLayer: true/);
  assert.match(l, /if \(!kept\.by\.has\(k\)\) kept\.by\.set\(k, wrong\(l\[0\], l\[1\]\)\)/); assert.match(l, /kept\.data = data; kept\.by\.clear\(\)/);
});
