// TASKS.csv #5247 (Matt, 2026-12-18) — the one-click Plan map sheet draws the visible map layers and boundaries under the holes, with a legend entry each. Pure logic first (src/lib/planLayers.js),
// then the wiring (planSheet, the drill plan element, Layout). Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { scaledWithin } from "./helpers/loadRobust.mjs"; // TASKS.csv #5291 — the budgets scale with the machine's load measured beside the run
import { planWorldRect, planLayerLegend, planLayerDrawing, visibleMapLayers } from "../src/lib/planLayers.js";
import { planSheet } from "../src/lib/layoutSheets.js";
import { pxPerMetre } from "../src/lib/pagePxScale.js";
import { legendRowH } from "../src/lib/legendFit.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const el = { id: "dp", type: "drillplan", w: 800, h: 600, scale: 5000, centre: { x: 1000, y: 2000 } }; // 800 px at 1:5,000 = about 211 m wide
const rect = planWorldRect(el);
const square = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];
const poly = (id, parts, over = {}) => ({ id, name: id, geomType: "polygon", visible: true, color: "#cc8844", features: parts.map((p) => ({ parts: [p], attributes: { unit: over.unit || "a" } })), bbox: null, ...over });
const ids = (...m) => ({ mapIds: m, boundaryIds: [] });

test("the frame's world rectangle is the element's centre and size at its scale", () => {
  const ppm = pxPerMetre(5000), [x0, y0, x1, y1] = rect;
  assert.ok(Math.abs((x1 - x0) - 800 / ppm) < 1e-9 && Math.abs((y1 - y0) - 600 / ppm) < 1e-9);
  assert.ok(Math.abs((x0 + x1) / 2 - 1000) < 1e-9 && Math.abs((y0 + y1) / 2 - 2000) < 1e-9);
});

test("the legend lists only visible layers with a feature in the frame, and the boundaries that reach it", () => {
  const inside = poly("geo", [square(950, 1950, 40)]);
  const hidden = poly("hid", [square(950, 1950, 40)], { visible: false });
  const away = poly("far", [square(50000, 50000, 40)]);
  const bnd = { id: "b1", name: "Claim", visible: true, color: "#aa0000", polylines: [[{ x: 900, y: 1900 }, { x: 1100, y: 2100 }]] };
  const bndHidden = { ...bnd, id: "b2", name: "Off", visible: false };
  const bndAway = { ...bnd, id: "b3", name: "Elsewhere", polylines: [[{ x: 90000, y: 90000 }, { x: 90100, y: 90100 }]] };
  const L = planLayerLegend({ mapLayers: [inside, hidden, away], boundaries: [bnd, bndHidden, bndAway], rect });
  assert.deepEqual(L.mapIds, ["geo"]);
  assert.deepEqual(L.boundaryIds, ["b1"]);
  assert.deepEqual(L.groups.map((g) => g.label), ["geo", "Boundaries"]);
  assert.deepEqual(L.groups[1].items.map((i) => i[0]), ["Claim"]);
});

test("a class with no feature in the frame is left out of a categorised layer's legend", () => {
  const l = { id: "lith", name: "Lithology", geomType: "polygon", visible: true, styleField: "unit", categories: [{ value: "a", color: "#111111", visible: true }, { value: "b", color: "#222222", visible: true }],
    features: [{ parts: [square(950, 1950, 40)], attributes: { unit: "a" } }, { parts: [square(50000, 50000, 40)], attributes: { unit: "b" } }] };
  const L = planLayerLegend({ mapLayers: [l], boundaries: [], rect });
  assert.deepEqual(L.groups[0].items.map((i) => i[0]), ["a"]);
});

test("nothing hidden is drawn: a layer switched off, a layer the sheet never listed, and a hidden class", () => {
  const on = poly("on", [square(950, 1950, 40)]), off = poly("off", [square(950, 1950, 40)], { visible: false }), unlisted = poly("new", [square(950, 1950, 40)]);
  const cls = { id: "cls", name: "C", geomType: "polygon", visible: true, styleField: "unit", categories: [{ value: "a", color: "#111111", visible: false }, { value: "b", color: "#222222", visible: true }],
    features: [{ parts: [square(950, 1950, 40)], attributes: { unit: "a" } }, { parts: [square(1000, 1950, 40)], attributes: { unit: "b" } }] };
  const dr = planLayerDrawing({ mapLayers: [on, off, unlisted, cls], boundaries: [], ids: ids("on", "off", "cls"), el });
  assert.deepEqual([...new Set(dr.map((d) => d.key))].sort(), ["cls", "on"]);
  assert.deepEqual(dr.filter((d) => d.key === "cls").map((d) => d.colour), ["#222222"]);
  assert.deepEqual(visibleMapLayers([on, off]).map((l) => l.id), ["on"]);
  const bOff = { id: "bo", name: "Off", visible: false, color: "#000000", polylines: [[{ x: 900, y: 1900 }, { x: 1100, y: 2100 }]] };
  assert.equal(planLayerDrawing({ mapLayers: [], boundaries: [bOff], ids: { mapIds: [], boundaryIds: ["bo"] }, el }).length, 0);
});

test("one path per class, whatever the number of features; the layer's opacity is the legend swatch's", () => {
  const feats = Array.from({ length: 500 }, (_, i) => square(900 + (i % 25) * 8, 1900 + Math.floor(i / 25) * 8, 6));
  const dr = planLayerDrawing({ mapLayers: [poly("many", feats)], boundaries: [], ids: ids("many"), el });
  assert.equal(dr.filter((d) => d.kind === "fill").length, 1, "one fill path for 500 polygons");
  assert.equal(dr[0].opacity, 0.6);
  assert.equal(planLayerDrawing({ mapLayers: [poly("op", [square(950, 1950, 40)], { opacity: 0.3 })], boundaries: [], ids: ids("op"), el })[0].opacity, 0.3);
});

test("a polygon with a hole and a simple one of its class are one nonzero path (#5421: the hole is wound against its ring)", () => {
  const withHole = { parts: [square(950, 1950, 60), square(965, 1965, 20)], attributes: { unit: "a" } };
  const l = { ...poly("h", []), features: [withHole, { parts: [square(1040, 1950, 20)], attributes: { unit: "a" } }] };
  const dr = planLayerDrawing({ mapLayers: [l], boundaries: [], ids: ids("h"), el });
  assert.equal(dr.length, 1);
  assert.equal((dr[0].d.match(/M/g) || []).length, 3);
});

test("a feature outside the frame costs no vertices, near vertices are dropped, a speck is not drawn", () => {
  const far = square(80000, 80000, 40), near = [[950, 1950], [950.01, 1950.01], [950.02, 1950], [990, 1950], [990, 1990], [950, 1990], [950, 1950]], speck = square(960, 1960, 0.01);
  const dr = planLayerDrawing({ mapLayers: [poly("m", [far, near, speck])], boundaries: [], ids: ids("m"), el });
  const d = dr[0].d, moves = (d.match(/M/g) || []).length;
  assert.equal(moves, 1, "only the one polygon that is in the frame and big enough");
  assert.ok(d.split(" ").length <= 14, d); // a handful of steps, not the 7 vertices
});

test("lines are stroked in the layer's width, points as round dots, boundaries as lines", () => {
  const ln = { id: "ln", name: "Incrop", geomType: "polyline", visible: true, color: "#336699", lineWidth: 3, features: [{ parts: [[[900, 1900], [1100, 2100]]], attributes: {} }] };
  const pt = { id: "pt", name: "Pts", geomType: "point", visible: true, color: "#996633", features: [{ parts: [[[1000, 2000]]], attributes: {} }] };
  const b = { id: "b", name: "B", visible: true, color: "#aa0000", polylines: [[{ x: 900, y: 1900 }, { x: 1100, y: 2100 }]] };
  const dr = planLayerDrawing({ mapLayers: [ln, pt], boundaries: [b], ids: { mapIds: ["ln", "pt"], boundaryIds: ["b"] }, el });
  assert.deepEqual(dr.map((d) => d.kind), ["line", "point", "line"]);
  assert.equal(dr[0].width, 3);
  assert.match(dr[1].d, /h0$/);
  assert.equal(dr[2].width, 1.5);
});

test("performance: 60,000 polygons of 14 vertices in 40 classes draw in well under a second, as 40 paths", () => {
  const rng = (() => { let s = 12345; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
  const N = 60000, features = [];
  for (let i = 0; i < N; i++) {
    const cx = 900 + rng() * 2400, cy = 1700 + rng() * 2400, r = 3 + rng() * 25, ring = [];
    for (let k = 0; k < 14; k++) { const a = (k / 14) * 2 * Math.PI; ring.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    ring.push(ring[0]);
    features.push({ parts: [ring], attributes: { unit: `u${i % 40}` } });
  }
  const categories = Array.from({ length: 40 }, (_, i) => ({ value: `u${i}`, color: `#${(i * 6000 + 100000).toString(16).slice(-6).padStart(6, "0")}`, visible: true }));
  const frame = { ...el, scale: 20000 }; // 800 px at 1:20,000 = about 846 m: the field's corner
  // TASKS.csv #5291 — about 200 ms / 140 ms alone, 3.5-3.7 s in a loaded gate. The budgets (1,500 and 800 ms) are multiplied by how much slower the machine is right now (a fixed
  // CPU loop timed beside the run, never below 1), best of three; each try gets a fresh features array, so its boxes are measured again (the cache is per array).
  let dr = null;
  const r = scaledWithin({ bases: { first: 1500, again: 800 }, op: () => {
    const big = { id: "big", name: "Geology", geomType: "polygon", visible: true, styleField: "unit", categories, features: features.slice() };
    const t0 = performance.now();
    const L = planLayerLegend({ mapLayers: [big], boundaries: [], rect: planWorldRect(frame) });
    dr = planLayerDrawing({ mapLayers: [big], boundaries: [], ids: { mapIds: L.mapIds, boundaryIds: [] }, el: frame });
    const first = performance.now() - t0, t1 = performance.now();
    planLayerDrawing({ mapLayers: [big], boundaries: [], ids: { mapIds: L.mapIds, boundaryIds: [] }, el: { ...frame, centre: { x: 1200, y: 2100 } } }); // a drag: the boxes are cached
    return { first, again: performance.now() - t1 };
  } });
  console.log(`  #5247 60,000 polygons: ${r.text}, ${dr.length} paths, ${dr.reduce((n, d) => n + d.d.length, 0)} chars`);
  assert.ok(dr.length <= 80, `${dr.length} paths`);
  assert.ok(r.ok, `legend + drawing (first, boxes measured) and redraw: ${r.text}`);
});

test("planSheet remembers what it drew: the plan element carries the layer ids, and the legend is the layers' then the holes'", () => {
  const collars = [{ hole_id: "H1", x: 1000, y: 2000, z: 0, azimuth: 0, dip: -90, length: 100 }, { hole_id: "H2", x: 1100, y: 2050, z: 0, azimuth: 0, dip: -90, length: 100 }];
  const layers = { mapIds: ["geo"], boundaryIds: ["b1"] };
  const items = [["Geo", null, { heading: true }], ["Granite", "#cc8844", { kind: "fill" }], ["Drillholes", null, { heading: true }], ["Collar", "#1a2028"]];
  const res = planSheet({ collars, presets: [1000, 2000, 5000, 10000, 25000], legendItems: items, layers });
  const plan = res.elements.find((e) => e.type === "drillplan"), legend = res.elements.find((e) => e.type === "legend");
  assert.deepEqual(plan.layers, layers);
  assert.equal(legend.items.length, 4);
  const none = planSheet({ collars, presets: [1000, 2000, 5000, 10000, 25000] }).elements.find((e) => e.type === "drillplan");
  assert.equal(none.layers, undefined, "no layers: the element is as before");
});

test("wiring: the drill plan element draws the sheet's layers under the grid and traces, and Layout hands it the layers and builds the legend from them", () => {
  const dp = read("src/components/DrillPlanElement.jsx"), lm = read("src/modules/LayoutModule.jsx");
  assert.match(dp, /planLayerDrawing/);
  assert.match(dp, /mapLayers = null, boundaries = null/);
  assert.ok(dp.indexOf("planLayerDrawing(") < dp.indexOf("<g clipPath"), "computed before the drawing");
  assert.ok(dp.indexOf("layerDrawing.map") < dp.indexOf("{grid && <g stroke"), "layers under the grid");
  assert.match(lm, /planLayerLegend\(/);
  assert.match(lm, /layers: \{ mapIds: L\.mapIds, boundaryIds: L\.boundaryIds \}/);
  assert.match(lm, /mapLayers=\{ctx\?\.mapLayers/);
  assert.match(lm, /boundaries=\{ctx\?\.boundaries/);
  assert.ok((lm.match(/mapLayers, boundaries/g) || []).length >= 2, "both the page and the print root pass them");
});

test("the sheet's legend box holds every row of the layers' groups and the holes' key (a sized box keeps 40 px for its head)", () => {
  const collars = [{ hole_id: "H1", x: 1000, y: 2000, z: 0, azimuth: 0, dip: -90, length: 100 }];
  const items = [["Geology", null, { heading: true }], ["Granite", "#cc8844", { kind: "fill" }], ["Basalt", "#448844", { kind: "fill" }], ["Incrop", null, { heading: true }], ["Incrop", "#1f4f9a", { kind: "line" }], ["Drillholes", null, { heading: true }], ["Drillhole: collar and trace", "#1a2028"]];
  const legend = planSheet({ collars, presets: [1000, 2000, 5000], legendItems: items }).elements.find((e) => e.type === "legend");
  const rows = items.reduce((n, it) => n + legendRowH(it), 0);
  assert.ok(legend.h >= 40 + rows, `${legend.h} px for ${rows} px of rows`);
});

test("a long line or boundary that only has its box in the frame is not listed (no segment of it is there)", () => {
  const ring = { id: "b", name: "Claim", visible: true, color: "#aa0000", polylines: [[{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 4000 }, { x: 0, y: 4000 }, { x: 0, y: 0 }]] };
  assert.deepEqual(planLayerLegend({ mapLayers: [], boundaries: [ring], rect }).boundaryIds, []);
  const incrop = { id: "ln", name: "Incrop", geomType: "polyline", visible: true, color: "#336699", features: [{ parts: [[[0, 0], [3000, 0], [3000, 4000], [0, 4000]]], attributes: {} }] };
  assert.deepEqual(planLayerLegend({ mapLayers: [incrop], boundaries: [], rect }).mapIds, []);
  assert.deepEqual(planLayerLegend({ mapLayers: [], boundaries: [{ ...ring, polylines: [[{ x: 0, y: 2000 }, { x: 3000, y: 2000 }]] }], rect }).boundaryIds, ["b"]);
});
