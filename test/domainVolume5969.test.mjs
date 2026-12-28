// TASKS.csv #5969 — the domain update gave its volume by counting whole cells (648,000 m3) while the surface it drew held 273,039 m3 (WA lode gold,
// 0.303 g/t). The message, the record and the card now give the surface drawn; when it is not closed, all three say that whole cells are counted.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import * as THREE from "three";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { computeMeshVolume } from "../src/lib/volumetrics.js";
import { bigFigure } from "../src/lib/viewer/surfaceCard.js";
import { paramRows } from "../src/lib/paramRows.js";
import * as DU from "../src/lib/viewer/domainUpdate.js";
import { useDictionary } from "../src/lib/i18n.js";

globalThis.localStorage = { getItem: () => null, setItem() {} };
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-domvol5969-")), out = path.join(dir, "run.mjs");
process.on("exit", () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
fs.writeFileSync(out, buildSync({ stdin: { contents: `export { runDomainUpdate } from "./src/modules/viewer/domainUpdateRun.js";`, resolveDir: root }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react", "react-dom", "three"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty" }, logLevel: "error" }).outputFiles[0].text);
const { runDomainUpdate } = await import(pathToFileURL(out).href);

// 4 x 4 vertical holes 24 m apart, 2 % Cu from 40 m to 80 m down in the inner ones; the third row is the new drilling
function holes() {
  const collars = [], survey = [], assays = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const id = i === 2 ? `N-${j}` : `T-${i}-${j}`, inner = i > 0 && i < 3 && j > 0 && j < 3;
    collars.push({ hole_id: id, x: 1000 + i * 24, y: 2000 + j * 24, z: 500, azimuth: 0, dip: 90, length: 120 }); survey.push({ hole_id: id, depth: 0, azimuth: 0, dip: 90 }, { hole_id: id, depth: 120, azimuth: 0, dip: 90 });
    for (let d = 0; d < 120; d += 2) assays.push({ hole_id: id, from: d, to: d + 2, values: { Cu: inner && d >= 40 && d < 80 ? 2 : 0.05 } });
  }
  return { collars, survey, assays };
}
async function update(select = { mode: "list", ids: ["N-0", "N-1", "N-2", "N-3"] }, h = holes()) {
  const old = new THREE.BoxGeometry(24, 40, 24).toNonIndexed().translate(1036, 440, -2036), meshes = { old: { geometry: old } }, said = [], surfaces = [];
  const id = await runDomainUpdate({ implicitSurfaces: [{ id: "old", name: "Old (imported)", type: "imported" }], implicitMeshesRef: { current: meshes }, implicitGroupRef: { current: { add() {} } }, originRef: { current: { x: 0, y: 0, z: 0 } },
    setImplicitSurfaces: (f) => surfaces.push(...f([])), setNotices: (f) => said.push(...f([])), ...h, assayElements: [{ symbol: "Cu", unit: "%" }], desurveyMethod: "minimumCurvature", numericIncludeQAQC: false, numericCompositeLength: 2, numericMinCoverage: 0.5, numericMaxBlocks: 1000000, numericCellSize: 12 },
  { surfaceId: "old", select, symbol: "Cu", cutoff: 1 });
  assert.ok(id, said.map((n) => n.text || n).join("; "));
  return { p: surfaces[0].params, drawn: computeMeshVolume(meshes[id].geometry), said: said.map((n) => String(n.text || n)) };
}
const details = (p) => paramRows(p).find((r) => r.key === "volumeM3").text;

test("the message, the record and the card give the volume of the surface drawn", async () => {
  for (const [mode, h] of [["list", holes()], ["year", holes()]]) {
    if (mode === "year") for (const c of h.collars) c.attrs = { year: c.hole_id.startsWith("N") ? 2024 : 2020 };
    const { p, drawn, said } = await update(mode === "year" ? { mode, year: 2024 } : undefined, h), v = p.volumeM3;
    assert.ok(drawn.watertight);
    assert.equal(v.new, Math.round(drawn.volumeM3)); assert.equal(details(p), Math.round(drawn.volumeM3).toLocaleString()); // the record, and its row in the details
    assert.ok(Math.abs(v.old - 23040) < 25, "the old domain is a box of 24 x 24 x 40 m, its faces loose");
    const m = said.find((t) => t.startsWith("Updated"));
    assert.ok(m.includes(`Volume ${bigFigure(v.old, "m³")} -> ${bigFigure(drawn.volumeM3, "m³")}: ${bigFigure(v.added, "m³")} added, ${bigFigure(v.removed, "m³")} removed.`), m); // the card's figure: bigFigure of the mesh
    assert.equal(v.old + v.added - v.removed, v.new); assert.ok(v.added >= 0 && v.removed >= 0);
    assert.ok(!said.some((t) => /whole cells/.test(t)));
  }
});

test("what two bodies share is measured along lines through both", () => {
  const body = (g) => { const s = g.getAttribute("position").array, p = new Float64Array(s.length); for (let i = 0; i < s.length; i += 3) { p[i] = s[i] + 450000; p[i + 1] = 6500000 - s[i + 2]; p[i + 2] = s[i + 1]; } return { positions: p, indices: Uint32Array.from(g.getIndex().array) }; };
  const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol * b, `${a} against ${b}`);
  const boxes = DU.commonVolume(body(new THREE.BoxGeometry(100, 40, 60)), body(new THREE.BoxGeometry(100, 40, 60).translate(30, 10, 20)));
  near(boxes.aM3, 240000, 0.001); near(boxes.bM3, 240000, 0.001); near(boxes.bothM3, 70 * 30 * 40, 0.001);
  const R = 50, d = 40, lens = (Math.PI * (4 * R + d) * (2 * R - d) ** 2) / 12, ball = () => new THREE.SphereGeometry(R, 96, 64);
  near(DU.commonVolume(body(ball()), body(ball().translate(d, 0, 0))).bothM3, lens, 0.004);
  const apart = DU.commonVolume(body(ball()), body(ball().translate(200, 0, 0))); assert.equal(apart.bothM3, 0); near(apart.bM3, apart.aM3, 0.005);
  assert.deepEqual(DU.commonVolume({ positions: new Float64Array(0), indices: [] }, { positions: new Float64Array(0), indices: [] }), { aM3: 0, bM3: 0, bothM3: 0 });
});

test("a surface that is not closed: the cells counted, and said so", async () => {
  const { updateVolumes, updateVolume } = await import("../src/lib/viewer/domainUpdateVolume.js");
  const rep = { oldM3: 456000, newM3: 648000, addedM3: 280000, removedM3: 88000, drawn: { aM3: 396000, bM3: 273000, bothM3: 200000 } }, closed = { watertight: true, volumeM3: 395923 }, open = { watertight: false, volumeM3: 0 };
  const cells = updateVolumes(rep, closed, open);
  assert.deepEqual(cells, { old: 456000, new: 648000, added: 280000, removed: 88000, mesh: null });
  assert.deepEqual(updateVolume(cells), { m3: 648000, cells: true }); assert.equal(details({ tool: "domain update", volumeM3: cells }), "648,000 (whole cells)");
  assert.deepEqual(updateVolumes(rep, closed, { watertight: true, volumeM3: 273039 }), { old: 395923, new: 273039, added: 73039, removed: 195923, mesh: 273039 });
  const run = fs.readFileSync(path.join(root, "src/modules/viewer/domainUpdateRun.js"), "utf8"), card = fs.readFileSync(path.join(root, "src/modules/viewer/SidePanelModel.jsx"), "utf8");
  assert.match(run, /if \(volumes\.mesh == null\) say\(notice\("The updated surface is not closed: these volumes count whole cells\."\)\)/);
  assert.match(card, /counted\?\.cells && <div className="sp-kv"><span>\{tr\("Volume"\)\} \(\{wholeCells\(\)\}\)<\/span><b dir="ltr">\{bigFigure\(counted\.m3, "m³"\)\}/);
});

test("a record saved before: the drawn volume it kept is the one given; a sculpted surface's own figure stays", () => {
  assert.equal(details({ tool: "domain update", volumeM3: { old: 456000, new: 648000, added: 280000, removed: 88000, mesh: 273039 } }), "273,039");
  assert.equal(details({ tool: "domain update", volumeM3: 150000 }), "150,000");
});

test("in the other languages", () => {
  for (const [l, words] of [["es", "celdas enteras"], ["pt", "células inteiras"], ["fr", "cellules entières"], ["ar", "خلايا كاملة"]]) {
    const L = JSON.parse(fs.readFileSync(path.join(root, `src/locales/${l}.json`), "utf8")), keys = Object.keys(L).filter((k) => k.startsWith('Updated "{name}" with') && k.includes("{old} -> {new}"));
    assert.equal(keys.length, 2); for (const k of keys) assert.ok(L[k].includes("{old} -> {new}") && !/Mm³|مليون/.test(k + L[k]), L[k]); // each figure brings its own unit
    try { useDictionary(l, L); assert.ok(details({ tool: "domain update", volumeM3: { new: 120, mesh: null } }).endsWith(`(${words})`)); } finally { useDictionary("en"); }
  }
});
