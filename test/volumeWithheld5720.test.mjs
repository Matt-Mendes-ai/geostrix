// TASKS.csv #5720 — a volume withheld on a surface's row and in its pane (mostly far from the logs, a body that misses its own samples, one hole
// with no spacing, a shell closed at the search radius) left the app as a number: in the header of every mesh file, the version comparison and its
// table, and the solids cut from it. The app's own writers are run here. Made-up boxes only.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import * as THREE from "three";
import { withheldWhy, volumeWithheld, inheritWithheld } from "../src/lib/paneSteps.js";
import { withheldLine } from "../src/lib/withoutFigures.js";
import { editDisclosure } from "../src/lib/surfaceVersions.js";
import { surfaceCompareRows } from "../src/lib/tableExports.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(path.join(root, "node_modules/.cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules/.cache/withheld5720-"));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const saved = [];
globalThis.window = { ...(globalThis.window || {}), desktop: { saveFile: async (f) => { saved.push(f); return { ok: true, filePath: f.suggestedName }; } } };
globalThis.FileReader ||= class { readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); } }; // the glTF writer reads its buffers with the browser's
await build({
  entryPoints: [path.join(root, "src/modules/viewer/exportSurface.js")], bundle: true, platform: "node", format: "esm", outfile: path.join(dir, "export.mjs"), jsx: "automatic", logLevel: "error",
  define: { "import.meta.env": "{}" }, external: ["react", "react-dom", "react/jsx-runtime", "three"], loader: { ".js": "jsx", ".png": "empty", ".svg": "empty", ".css": "empty", ".woff2": "empty", ".wasm": "empty" },
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
const { exportImplicitSurface } = await import(pathToFileURL(path.join(dir, "export.mjs")).href);

// a closed box of 23.7 x 31.3 x 41.9 m: 31,081.8 m3
const BOX = /3108[12]|31,08[12]/;
const boxGeo = () => {
  const p = [], i = [];
  for (const [a, b, c] of [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]) p.push(a * 23.7, b * 31.3, c * 41.9);
  for (const [a, b, c, d] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) i.push(a, b, c, a, c, d);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(i); g.computeVertexNormals();
  return g;
};
const HALO = "alteration halo (indicator envelope)", BODY = "unit body (indicator envelope)";
const CASES = {
  "a halo far from the logs": [{ type: "alteration_envelope", closure: "artificial", params: { tool: HALO, target: "SER", closure: "artificial", farFromLogs: { share: 0.7, beyondM: 50 }, volumeWithheld: true, volumeWithheldWhy: "far" } }, /Volume withheld: most of what the search drew is over 50 m from any logged interval/],
  "a body that misses its samples": [{ type: "unit_body", closure: "natural", params: { tool: BODY, target: "SKN", closure: "natural", samplesInside: { inside: 3, of: 10 }, volumeWithheld: true } }, /Volume withheld: it holds only 3 of the 10 sample points it was built from/],
  "one logged hole": [{ type: "unit_body", closure: "artificial", params: { tool: BODY, target: "SKN", closure: "artificial", volumeWithheld: true, volumeWithheldWhy: "one" } }, /Volume withheld: one logged hole gives no hole spacing, so no reach limit was applied/],
  "a grade shell closed at the search radius": [{ type: "mineralization_envelope", closure: "artificial", params: { tool: "numeric grade shell", element: "Au", unit: "ppm", cutoff: 0.5, closure: "artificial", wallShare: 0.4, volumeBetweenHolesM3: 31081, volumePastHolesM3: 31082 } }, /Volume withheld: over a fifth of it is closed at its search or reach limit/],
  "a solid cut from a withheld halo": [{ type: "clipped_solid", closure: "artificial", params: { tool: "solid clipped by a surface", source: "Halo A", removedM3: 31081, volumeWithheld: true, volumeWithheldWhy: "far", volumeWithheldFrom: "Halo A" } }, /Volume withheld, as for "Halo A", which it was made from: most of what the search drew is far from the logged intervals/],
};
const edits = [{ at: "2026-12-24", offsetM: 2, axis: "normal", radiusM: 9, verticesMoved: 3, anchorEasting: 1, anchorNorthing: 2, anchorElevation: 3, volumeBeforeM3: 31082.4, volumeAfterM3: 31081.8 },
  { at: "2026-12-24", kind: "piece", action: "piece removed by the user", piece: 1, piecesBefore: 2, facesBefore: 24, facesAfter: 12, volumeBeforeM3: 31082.4, volumeAfterM3: 31081.8 }];
async function write(surf, format) {
  saved.length = 0;
  const said = [], s = { id: "s1", name: "Body", ...surf };
  await exportImplicitSurface({ implicitMeshesRef: { current: { s1: new THREE.Mesh(boxGeo(), new THREE.MeshLambertMaterial()) } }, implicitSurfaces: [s], project: { epsg: 26909, crsSet: true },
    originRef: { current: { x: 500000, y: 6000000, z: 0 } }, setNotices: (f) => { said.push(...f([])); } }, "s1", format);
  assert.equal(saved.length, 1, `${format}: ${said.map((n) => n.text || n).join(" | ")}`);
  const c = saved[0].content;
  return typeof c === "string" ? c : Buffer.from(c.buffer ? c : new Uint8Array(c)).toString("latin1");
}

for (const [name, [surf, why]] of Object.entries(CASES)) test(`every mesh file: ${name} is written with the reason and without the volume`, async () => {
  for (const format of ["obj", "ts", "dxf", "glb", "omf", "vtk"]) {
    const text = (await write({ ...surf, density: 2.75, editCount: 2, edits }, format)).replace(/\\"/g, '"');
    assert.doesNotMatch(text, BOX, format);
    if (format === "vtk") continue; // its one title line never had a volume
    assert.match(text, why, format);
    assert.doesNotMatch(text, /Enclosed volume|enclosed volume|Bulk density|volumeWithheld/, format);
  }
});

test("a volume that is not withheld is written as before", async () => {
  const text = await write({ type: "unit_body", closure: "natural", density: 2.75, editCount: 2, edits, params: { tool: BODY, target: "SKN", closure: "natural", samplesInside: { inside: 10, of: 10 }, volumeWithheld: false, volumeM3: 31000 } }, "obj");
  assert.match(text, /Enclosed volume: 3108\d\.\d m3/);
  assert.match(text, /Bulk density used for tonnage: 2\.75/);
  assert.match(text, /Enclosed volume as generated: 31082\.4 m3/);
  assert.doesNotMatch(text, /withheld/i);
});

test("why: one answer for every kind of surface, and a solid made from a withheld one takes it over", () => {
  assert.deepEqual(Object.values(CASES).map(([s]) => withheldWhy(s)), ["far", "samples", "one", "wall", "far"]);
  assert.equal(withheldWhy({ closure: "natural", params: { volumeWithheld: false } }), null);
  assert.equal(withheldLine({ closure: "natural", params: {} }), null);
  const halo = { name: "Halo A", ...CASES["a halo far from the logs"][0] }, shell = { name: "Shell", ...CASES["a grade shell closed at the search radius"][0] }, good = { name: "Pit", closure: "closed", params: {} };
  assert.deepEqual(inheritWithheld(good, halo), { volumeWithheld: true, volumeWithheldWhy: "far", volumeWithheldFrom: "Halo A", volumeWithheldBeyondM: 50 });
  assert.deepEqual(inheritWithheld(shell), { volumeWithheld: true, volumeWithheldWhy: "wall", volumeWithheldFrom: "Shell" });
  assert.deepEqual(inheritWithheld(good, null), {});
  const cut = { name: "Cut", closure: "artificial", params: inheritWithheld(halo) };
  assert.equal(volumeWithheld(cut), true);
  assert.equal(inheritWithheld(cut).volumeWithheldFrom, "Halo A", "a cut of a cut names the first one");
});

test("the version comparison and its table: no volume for a withheld version, and the reason", () => {
  const side = { vertexCount: 8, triangleCount: 12, watertight: true, openEdgeCount: 0, volumeM3: 31081.8 };
  const result = { a: side, b: { ...side, volumeM3: 31082.9 }, bothClosed: true, volumeDeltaM3: 1.1, volumeDeltaPct: 0.1, meanSeparationM: 1, maxSeparationM: 2 };
  const a = { name: "v1", ...CASES["a halo far from the logs"][0], editCount: 1, edits }, b = { name: "v2", closure: "natural", params: {}, editCount: 1, edits };
  const rows = JSON.stringify(surfaceCompareRows({ nameA: "v1", nameB: "v2", exported: "", result, paramDiff: null, withheld: [withheldLine(a), withheldLine(b)] }));
  assert.doesNotMatch(rows, BOX);
  assert.match(rows, /"volume","enclosed m3","Volume withheld: most of what[^"]*","not compared"/);
  assert.match(JSON.stringify(surfaceCompareRows({ nameA: "v1", nameB: "v2", exported: "", result, paramDiff: null, withheld: [null, null] })), /31081\.8/);
  const d = editDisclosure(a, b);
  assert.equal(d.a.volumeDeltaM3, null); assert.notEqual(d.b.volumeDeltaM3, null);
});

test("the dialogs and the run read the same rule", () => {
  const src = (f) => readFileSync(path.join(root, "src", f), "utf8");
  const tools = src("components/SolidToolsModal.jsx");
  assert.equal(tools.match(/ add\(\[(solid|solid, other|unit)\], \{/g).length, 4, "clip, combine, the unit an excavation cuts, trim");
  assert.equal(tools.match(/onAdd\(/g).filter(Boolean).length, 3, "the comment, the shared way in, and the merged ground (an open surface)");
  assert.match(src("components/SurfaceCompareModal.jsx"), /volumeWithheld\(surfA\) \|\| volumeWithheld\(surfB\)/);
  assert.match(src("components/UndrilledZonesPane.jsx"), /no = inheritWithheld\(ranOn\(r\)\)/);
  assert.match(src("components/SculptPanel.jsx"), /noVolume = volumeWithheld\(surface\)/);
  assert.match(src("modules/viewer/ModelCardParts.jsx"), /paramRows\(expandedSurfaceVolume\?\.crossing \|\| volumeWithheld\(s\) \? withoutVolume\(s\.params\) : s\.params\)/);
});

test("#5853: a shell's volume from a million m³ on is in Mm³, so it stays on one line in the panel", async () => {
  const { shellVolumeText } = await import("../src/lib/paneSteps.js");
  assert.deepEqual([1600000, 9643210, 404000000].map(shellVolumeText), ["1.6 Mm³", "9.64 Mm³", "404 Mm³"]);
  assert.equal(shellVolumeText(801), "801 m³");
  assert.equal(shellVolumeText(288400), `${(288000).toLocaleString()} m³`);
});
