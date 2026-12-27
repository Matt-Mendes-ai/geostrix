// TASKS.csv #5886 — Matt, 2026-12-27: "The GeoStrix window stopped working (crashed)", 3D Modelling > Correlation > Map contacts, Snap tolerance. The box handed the tolerance on as
// text, "2" was joined to a coordinate and the search filled millions of cells. The pane keeps numbers, the reader takes numbers from whatever it is given, and a search that would
// be too large does not start. Maps: Mount Raymond (Queensland, CC BY 4.0) and made-up squares.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import React, { useState } from "react";
import TestRenderer, { act } from "react-test-renderer";
import { extractMapContacts, CONTACT_LIMITS } from "../src/lib/mapLayers.js";
import { parseShapefileParts } from "../src/lib/shapefile.js";
import { mapContactPairs } from "../src/lib/explicitMapLines.js";
import { suggestPileOrder } from "../src/lib/pileOrder.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules/.cache");
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-contacts5886-"));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const out = path.join(dir, "m.mjs");
writeFileSync(out, (await build({ stdin: { contents: 'export { default as Pane } from "./src/components/SurfaceGeologyProjection.jsx"; export { createModellingRuns } from "./src/modules/viewer/modellingRuns.js";', resolveDir: root, loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "three", "lucide-react", "@phosphor-icons/react"],
  loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty", ".wasm": "empty" }, logLevel: "error", define: { "import.meta.env": '{"DEV":false,"PROD":true,"BASE_URL":"./"}' } })).outputFiles[0].contents);
const M = await import(pathToFileURL(out)), h = React.createElement;

const poly = (unit, ring) => ({ attributes: { UNIT: unit }, parts: [[...ring, ring[0]]] });
const layerOf = (features) => ({ id: "map", name: "Map", geomType: "polygon", styleField: "UNIT", features, categories: [] });
const box = (unit, x, y, w, hgt = w) => poly(unit, [[x, y], [x + w, y], [x + w, y + hgt], [x, y + hgt]]);
const squares = layerOf([box("A", 1000, 1000, 100), box("B", 1100, 1000, 100)]);
const find = (l, tolerance, field = "UNIT") => extractMapContacts(l, field, { tolerance, spacing: 5 });
const b = (e) => new Uint8Array(readFileSync(path.join(root, "sample_data/mount_raymond", `map_units.${e}`)));
const raymond = { ...parseShapefileParts({ shp: b("shp"), dbf: b("dbf"), cpg: "UTF-8" }), id: "mr", name: "Mount Raymond", styleField: "MAP_UNIT", geomType: "polygon", categories: [] };
const km = (r) => r.contacts.reduce((s, c) => s + c.lengthM, 0) / 1000;
const xy = (l, fn) => ({ ...l, features: l.features.map((f) => ({ ...f, parts: f.parts.map((r) => r.map(fn)) })) });
const stored = (run) => { const set = Map.prototype.set; let n = 0; Map.prototype.set = function (...a) { n++; return set.apply(this, a); }; try { run(); } finally { Map.prototype.set = set; } return n; };

// two units along one line of 30,000 edges of 20 m
const line = Array.from({ length: 30001 }, (_, i) => [i * 20, (i % 2) * 3]);
const longLine = { ...layerOf([poly("A", [...line, [600000, 5000], [0, 5000]]), poly("B", [...line, [600000, -5000], [0, -5000]])]), id: "long" };

let textIsRead = false;
test("a tolerance and a spacing given as text are read as numbers: the same search, no larger; what is no number is the default", () => {
  assert.equal(stored(() => find(squares, "2")), stored(() => find(squares, 2)), "\"2\" fills the cells that 2 fills");
  assert.deepEqual(find(squares, "2"), find(squares, 2)); assert.equal(find(squares, 2).contacts.length, 1);
  textIsRead = true;
  assert.deepEqual(extractMapContacts(squares, "UNIT", { tolerance: 2, spacing: "5" }), find(squares, 2));
  for (const v of [null, undefined, "", "abc", NaN, Infinity, -1, "-3"]) assert.deepEqual(find(squares, v), find(squares, 2), String(v));
  for (const v of [0, -5, "0", NaN]) assert.deepEqual(extractMapContacts(squares, "UNIT", { tolerance: 2, spacing: v }), find(squares, 2), `spacing ${v}`);
});

test("Mount Raymond at 2 m: 31 contacts, 382.7 km, as before, as a number and as text; 20 and 200 m are searched too", () => {
  assert.ok(textIsRead, "not run on the whole map while text is not read: it would take all the memory");
  for (const t of [2, "2"]) { const r = find(raymond, t, "MAP_UNIT"); assert.equal(r.contacts.length, 31); assert.equal(km(r).toFixed(1), "382.7"); assert.equal(r.tooLarge, undefined); }
  for (const t of [20, 200]) { const r = find(raymond, t, "MAP_UNIT"); assert.equal(r.tooLarge, undefined, `${t} m`); assert.ok(r.contacts.length >= 31); }
});

test("far from the origin: the same contacts and lengths", () => {
  const r = find(xy(raymond, ([x, y]) => [x + 5e7, y + 5e7]), 2, "MAP_UNIT");
  assert.equal(r.contacts.length, 31); assert.ok(Math.abs(km(r) - 382.7) < 0.1, String(km(r)));
});

test("a long slanting edge fills only the cells along it, and its contact is found over the whole length", () => {
  const a = [0, 0], c = [200000, 150000], l = layerOf([poly("A", [a, c, [200000, 0]]), poly("B", [a, c, [0, 150000]])]);
  for (const t of [2, 20, 200]) {
    let r; const n = stored(() => { r = find(l, t); });
    assert.ok(n < 200000, `${n} cells for a 250 km edge at ${t} m (its box has 48 million)`);
    assert.equal(r.contacts.length, 1); assert.ok(Math.abs(r.contacts[0].lengthM - 250000) < 4 * t + 20 /* the corners, where the other edges come within reach */, `${r.contacts[0].lengthM} m at ${t} m`);
  }
});

test("a contact is found whichever way the shared edge runs", () => {
  for (const [dx, dy] of [[300, 0], [0, 300], [300, 40], [40, 300], [300, -40], [-40, 300], [-300, -200]]) {
    const p = [5000, 5000], q = [5000 + dx, 5000 + dy], len = Math.hypot(dx, dy), n = [(-dy / len) * 80, (dx / len) * 80];
    const l = layerOf([poly("A", [p, q, [q[0] + n[0], q[1] + n[1]], [p[0] + n[0], p[1] + n[1]]]), poly("B", [p, q, [q[0] - n[0], q[1] - n[1]], [p[0] - n[0], p[1] - n[1]]])]);
    const r = find(l, 2); assert.equal(r.contacts.length, 1, `${dx}, ${dy}`); assert.ok(Math.abs(r.contacts[0].lengthM - len) < 15, `${dx}, ${dy}: ${r.contacts[0].lengthM} of ${len}`);
  }
});

// a point of the fourth polygon moved
const moved = (p) => ({ ...raymond, features: raymond.features.map((f, i) => (i === 3 ? { ...f, parts: f.parts.map((r, k) => (k ? r : r.map((q, j) => (j === 5 ? p : q)))) } : f)) });
test("a wrong coordinate: at (0, 0) the map is still read; at a billion metres nothing is started; one with no number is passed over", () => {
  assert.equal(find(moved([0, 0]), 2, "MAP_UNIT").contacts.length >= 30, true);
  for (const p of [[1e9, 1e9], [1e30, 1e30], [Infinity, 0]]) {
    const t = Date.now(), r = find(moved(p), 2, "MAP_UNIT");
    assert.equal(r.tooLarge, "map", String(p)); assert.deepEqual(r.contacts, []); assert.ok(r.diagnostics); assert.ok(Date.now() - t < 2000, "refused at once");
  }
  assert.equal(find(moved([NaN, NaN]), 2, "MAP_UNIT").tooLarge, undefined);
});

test("a tolerance far too large is refused, not started; a map in degrees gives an answer", () => {
  assert.equal(find(longLine, 2).contacts.length, 1);
  const r = find(longLine, 1000000); assert.equal(r.tooLarge, "tolerance"); assert.deepEqual(r.contacts, []);
  const deg = xy(raymond, ([x, y]) => [146 + (x - 4e5) / 1e5, -22 + (y - 7.5e6) / 1.1e5]);
  assert.equal(find(deg, 0.00002, "MAP_UNIT").tooLarge, undefined);
});

const refusedMap = layerOf([box("A", 0, 0, 1e12), box("B", 1e12, 0, 1e12)]);
test("the other tools: a refused map gives them no contact, and they go on", () => {
  assert.equal(find(refusedMap, 2).tooLarge, "map");
  assert.deepEqual(mapContactPairs(refusedMap, "UNIT"), []);
  assert.doesNotThrow(() => suggestPileOrder({ layer: refusedMap, field: "UNIT", groundAt: () => 0 }));
});

test("Model from map on a refused map says that the map is too large, not that no contact is shared", async () => {
  const said = [], base = { terrainForClipRef: { current: { width: 2 } }, originRef: { current: { x: 0, y: 0, z: 0 } }, setNotices: (f) => { said.splice(0, said.length, ...(typeof f === "function" ? f([...said]) : f)); }, epsg: 28355 };
  const ctx = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^set[A-Z]/.test(k) ? () => {} : typeof k === "string" && /Ref$/.test(k) ? { current: null } : undefined), has: () => true });
  await M.createModellingRuns(ctx, { current: {} }).runMapModel({ layer: refusedMap, field: "UNIT", order: ["A", "B"] });
  assert.deepEqual(said.map((n) => String(n?.text ?? n?.message ?? n)), ["Map too large: check its coordinates."]);
});

// ---- the pane
const draw = (props) => {
  const got = { set: [], projected: [] };
  function Host() { const [c, setC] = useState(null); return h(M.Pane, { mapLayers: [squares], surfaceStructures: [], terrain: {}, busy: false, mapConstraint: c, setMapConstraint: (v) => { got.set.push(v); setC(v); }, onProject: (s) => got.projected.push(s), ...props }); }
  let r; act(() => { r = TestRenderer.create(h(Host)); });
  return { got, r: r.root };
};
const boxes = (r) => r.findAll((n) => n.type === "input" && n.props.type === "text");
const type = (at, v) => { act(() => at().props.onChange({ target: { value: v } })); act(() => at().props.onBlur({ target: { value: at().props.value } })); };
const words = (r) => JSON.stringify(r.findAll((n) => typeof n.type === "string").flatMap((n) => n.children.filter((c) => typeof c === "string")));
const tick = (r) => r.findAll((n) => n.type === "input" && n.props.type === "checkbox")[0];

test("the pane keeps the five settings as numbers, and hands numbers to the tools", () => {
  const { r, got } = draw();
  ["20", "750", "45", "200", "400"].forEach((v, i) => type(() => boxes(r)[i], v)); // tolerance, search radius, dip, dip direction, depth
  const numbers = r.findAll((n) => typeof n.type === "function" && n.type.name === "NumberInput").map((n) => n.props.value);
  assert.deepEqual(numbers, [20, 750, 45, 200, 400]);
  act(() => r.findAllByType("button")[0].props.onClick());
  const { tolerance, radius, manualDip, manualDipDir, depth } = got.projected[0];
  assert.deepEqual({ tolerance, radius, manualDip, manualDipDir, depth }, { tolerance: 20, radius: 750, manualDip: 45, manualDipDir: 200, depth: 400 });
});

test("the box left, Enter in it, then 2, 20 and 200 with the implicit-model tick on: the tick stays and its tolerance follows", () => {
  const { r, got } = draw({ mapLayers: [raymond] }), at = () => boxes(r)[0];
  act(() => tick(r).props.onChange({ target: { checked: true } }));
  act(() => at().props.onBlur({ target: { value: at().props.value } }));
  act(() => at().props.onKeyDown({ key: "Enter", preventDefault() {}, currentTarget: { value: at().props.value } }));
  assert.ok(tick(r).props.checked);
  for (const v of ["2", "20", "200"]) { type(at, v); assert.ok(tick(r).props.checked, `${v} m`); assert.strictEqual(got.set.at(-1).tolerance, Number(v)); }
});

test("a refused search is said in one line; the contact set before it is kept and can be taken off", () => {
  const { r, got } = draw({ mapLayers: [longLine] }), at = () => boxes(r)[0];
  act(() => tick(r).props.onChange({ target: { checked: true } })); assert.ok(tick(r).props.checked);
  type(at, "1000000");
  assert.match(words(r), /Tolerance too large for this map\./); assert.doesNotMatch(words(r), /No contacts found|A different mapped contact/);
  assert.equal(got.set.at(-1).tolerance, 2); assert.ok(tick(r).props.checked && !tick(r).props.disabled);
  act(() => tick(r).props.onChange({ target: { checked: false } })); assert.equal(got.set.at(-1), null); assert.ok(!tick(r).props.checked && tick(r).props.disabled);
  type(at, "2"); assert.doesNotMatch(words(r), /too large/);
  assert.match(words(draw({ mapLayers: [refusedMap] }).r), /Map too large: check its coordinates\./);
});

test("the limits stand well above a 1:250,000 sheet: one copy of Mount Raymond uses under 1 % of each", () => {
  let len = 0, edges = 0;
  for (const f of raymond.features) for (const ring of f.parts) for (let i = 1; i < ring.length; i++) { edges++; len += Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]); }
  assert.ok(len / 5 + edges < CONTACT_LIMITS.samples / 100, `${Math.round(len / 5 + edges)} samples`);
});
