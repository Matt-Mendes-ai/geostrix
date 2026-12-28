// TASKS.csv #5367 — in a feet project eastings are feet and elevations metres, so an angle or slope worked from x, y and z together came out wrong (a 45°
// plane read 17°). Where the answer can be right the eastings are taken in metres first; where it rests on hole paths, which are wrong in feet, it waits.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-feet5367-"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const entry = [["measurePlane, planeStructureRow", "lib/cloudPlane.js"], ["planeFromThreePoints, surfaceTrend, trendCandidates", "lib/trendCandidates.js"], ["fitTracePlane", "lib/pileOrder.js"],
  ["projectContactRibbon", "lib/mapLayers.js"], ["hillshadeRGBA, terrainDerivativeToRasterInput, hillshadeToRasterInput, autoZFactor", "lib/hillshade.js"], ["shadeGrid", "lib/sectionOverview.js"],
  ["setUnitsProject", "lib/metreUnits.js"], ["installEpsgRegistry", "lib/crsDefs.js"], ["default as TraceFitBlock", "modules/viewer/panes/TraceFitColumn.jsx"]].map(([n, m]) => `export { ${n} } from "./src/${m}";`).join("\n");
const out = path.join(dir, "angles.mjs");
fs.writeFileSync(out, (await build({ stdin: { contents: entry, resolveDir: root, loader: "js" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react", "react-dom", "three", "lucide-react", "@phosphor-icons/react", "papaparse", "proj4", "xlsx"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty" }, logLevel: "error" })).outputFiles[0].text);
const L = await import(pathToFileURL(out).href);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
L.installEpsgRegistry(JSON.parse(read("src/lib/epsgRegistry.json")));

const REASON = "Needs a CRS in metres.";
const UNITS = { metre: [{ epsg: 26910, crsSet: true }, 1], feet: [{ epsg: 2285, crsSet: true }, 1200 / 3937] };
const each = (fn) => Object.entries(UNITS).map(([name, [project, unit]]) => { L.setUnitsProject(project); return fn(unit, name); });
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} not ${b}`);
// a plane rising 1 m per metre eastwards: 45° towards the west. x, y in the project's unit, z in metres
const pt = (unit, xm, ym, zm = xm) => ({ x: xm / unit, y: ym / unit, z: zm });
const face = (unit) => [[0, 0], [10, 0], [10, 10], [0, 10], [5, 3]].map(([x, y]) => pt(unit, x, y));

test("the plane tool: 45° in metres and in feet, its centre still in the project's unit", () => {
  each((unit, name) => {
    const m = L.measurePlane(face(unit));
    near(m.dip, 45, name); near(m.dipDir, 270, name); near(m.centroid.x * unit, 5, name); near(m.centroid.y * unit, 4.6, name);
    assert.equal(L.planeStructureRow(m).dip, 45, name);
    assert.ok(m.rms < 1e-6, name);
  });
});

test("three clicked points, a surface's plane and a traced line's plane", () => {
  each((unit, name) => {
    near(L.planeFromThreePoints([pt(unit, 0, 0), pt(unit, 100, 0), pt(unit, 0, 100)]).dip, 45, `${name} three points`);
    const grid = []; for (let x = 0; x <= 100; x += 20) for (let y = 0; y <= 100; y += 20) grid.push(pt(unit, x, y));
    near(L.surfaceTrend("s", grid).dip, 45, `${name} surface`);
    near(L.trendCandidates({ surfaces: [{ id: "s", name: "s", pts: grid }] }).candidates[0].dip, 45, `${name} model candidate`);
    const trace = Array.from({ length: 21 }, (_, i) => { const p = pt(unit, Math.abs(i - 10) * 10, i * 20); return [p.x, p.y, p.z]; });
    near(L.fitTracePlane(trace).dip, 45, `${name} trace`);
  });
});

test("a contact projected to depth goes as far across as down at 45°", () => {
  each((unit, name) => {
    const r = L.projectContactRibbon([[0, 0, 0], [0, 100 / unit, 0]], () => ({ dip: 45, dipDir: 90 }), { depth: 300, rows: 1 });
    const [x, , z] = r.vertices.slice(3, 6);
    near(x * unit, 300, name); near(z, -300, name);
  });
});

test("terrain slope, curvature, shading: the same ground reads the same in feet", () => {
  let drawn = null;
  globalThis.document = { createElement: () => ({ getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (i) => { drawn = [...i.data]; } }), toDataURL: () => "data:," }) };
  const terrain = (unit) => { const elevations = []; for (let r = 0; r < 11; r++) for (let c = 0; c < 11; c++) elevations.push(c * 10 + (r === 5 && c === 5 ? 4 : 0)); return { bbox: [0, 0, 100 / unit, 100 / unit], gridW: 11, gridH: 11, elevations }; };
  const r6 = (o) => JSON.stringify(o, (k, v) => (k === "bbox" || k === "x0" || k === "yTop" ? undefined : typeof v === "number" ? +v.toPrecision(6) : v));
  const all = each((unit) => {
    const t = terrain(unit), one = (kind) => { const r = L.terrainDerivativeToRasterInput(t, kind); if (r.grid) { near(r.grid.dx * unit, 10, "the stored grid stays in the project's unit"); delete r.grid.dx; delete r.grid.dy; } return r6(r) + drawn.join(); };
    const hill = L.hillshadeToRasterInput(t); const hillPx = r6(hill) + drawn.join();
    return { slope: one("slope"), curvature: one("curvature"), multi: one("multi"), hill: hillPx, rgba: [...L.hillshadeRGBA(t)].join(), z: L.autoZFactor({ ...t, elevations: t.elevations.map((v) => v / 10) }), section: [...L.shadeGrid(t, [1 / unit, 1 / unit, 90 / unit, 90 / unit], 16).rgba].join() };
  });
  delete globalThis.document;
  for (const k of Object.keys(all[0])) assert.equal(all[1][k], all[0][k], k);
});

test("a traced line's fitted dip, shown before any build, waits for metres", () => {
  const fit = { usedMapDip: false, dip: 45, dipDir: 270, points: 9, source: "terrain", dropped: 0, order: 1, surface: null, plane: { ok: true, dipErrorDeg: 2, rms: 0.3, problems: ["level"] } };
  const [metre, feet] = each(() => renderToStaticMarkup(React.createElement(L.TraceFitBlock, { id: "a", name: "A", fit, setSel() {}, onRemove() {} })));
  assert.ok(metre.includes("45°") && !metre.includes(REASON));
  assert.ok(feet.includes(REASON) && !feet.includes("45°") && !feet.includes("RMS"));
  L.setUnitsProject(UNITS.feet[0]);
  const mapped = renderToStaticMarkup(React.createElement(L.TraceFitBlock, { id: "a", name: "A", fit: { ...fit, usedMapDip: true, mapSource: "map" }, setSel() {}, onRemove() {} }));
  assert.ok(mapped.includes("45°"), "the line's own typed dip is not measured from the ground: it stays");
});

test("planes from hole paths are not offered in feet: tops and grades", () => {
  const tops = [];
  each((unit, name) => {
    const pts = []; for (let x = 0; x <= 200; x += 50) for (let y = 0; y <= 100; y += 50) pts.push(pt(unit, x, y));
    tops.push([name, L.trendCandidates({ units: [{ code: "A", pts }] }).candidates.filter((c) => c.source === "contacts").length]);
  });
  assert.deepEqual(tops, [["metre", 1], ["feet", 0]]);
  const panel = read("src/components/TrendsPanel.jsx");
  assert.match(panel, /if \(metresBlock\(\) && \(kind === "samples" \|\| kind === "tops"\)\) \{ setNote\(\{ id: t\.id, text: metresBlock\(\) \}\); return; \}/);
  assert.match(panel, /const pts = inMetresXY\(surfacePoints\?\.\(key\) \|\| \[\]\);/);
  assert.match(read("src/modules/viewer/TrendHelper.jsx"), /\{metresBlock\(\) && <MetresNote \/>\}/);
  assert.match(read("src/components/ModellingCodesPane.jsx"), /sheetOff = !!metresBlock\(\) \|\| !numberCodes\.length \|\| dipMissing;/); assert.equal(read("src/components/ModellingCodesPane.jsx").split("disabled={sheetOff}").length - 1, 2, "vein sheets are matched along the holes");
  assert.match(read("src/modules/viewer/FaultBuilder.jsx"), /!metresBlock\(\) && f\.spec\.said\.some\(\(x\) => x\.key === "fitted"\)/);
});
