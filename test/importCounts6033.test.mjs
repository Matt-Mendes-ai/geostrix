// TASKS.csv #6033 — the import window counted rows the import leaves out: a second line of headings gave "Import 8 rows" for 7. Every table's count is held here against
// the rows the import itself stores, from messy files. Made-up holes.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { runImport, said } from "./helpers/importPipeline.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, "..");
const read = (p) => readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");
mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-counts6033-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const abs = (p) => JSON.stringify(path.join(root, p).replace(/\\/g, "/")), entry = path.join(dir, "entry.jsx"), out = path.join(dir, "m.mjs");
writeFileSync(entry, ["{ StoreProvider } from " + abs("src/lib/store.jsx"), "{ default as M } from " + abs("src/components/ImportMappingModal.jsx"), "{ rowsComing } from " + abs("src/lib/importRows.js"), "{ assayRowsComing, sampleRowsComing } from " + abs("src/lib/importRowsGeochem.js")].map((l) => `export ${l};\n`).join(""));
writeFileSync(out, buildSync({ entryPoints: [entry], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", loader: { ".wasm": "empty" }, external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse"], logLevel: "silent" }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const { StoreProvider, M, rowsComing, assayRowsComing, sampleRowsComing } = await import(pathToFileURL(out).href);

const table = (heads, ...rows) => rows.map((r) => Object.fromEntries(heads.map((h, i) => [h, r[i]])));
const modalOf = (target, allRows, mapping, more = {}) => ({ target, fileName: "t.csv", headers: Object.keys(allRows[0]), allRows, sampleRows: allRows.slice(0, 5), rowCount: allRows.length, units: "m", mapping, customFields: [], ...more });
const button = (modal) => Number(/Import (\d+) rows/.exec(renderToStaticMarkup(React.createElement(StoreProvider, null, React.createElement(M, { modal, projectEpsg: 26909, onChange: () => {}, onCommit: () => {}, onCancel: () => {} }))))?.[1]);
const COLLARS = [{ hole_id: "T1", x: 500000, y: 6000000, z: 10, length: 90 }, { hole_id: "T2", x: 500100, y: 6000000, z: 10, length: 90 }];
// the import run for real with that window's choices -> the rows it stored
const stored = async (modal, { collars = COLLARS, of }) => { const S = await runImport({ collars, modal }, (P) => P.commitImport()); return { n: of(S).length, S }; };

const I = ["HOLE", "FROM", "TO", "VAL"], IM = { hole_id: "HOLE", from: "FROM", to: "TO", value: "VAL" };
const layer = (k) => (S) => S.layers[k] || [];
const LOG = table(I, ["Hole_ID", "Depth_From", "Depth_To", "Rock"], ["T1", "0", "5", "SST"], ["T1", "5", "9", "BIF"], ["", "9", "12", "SST"], ["T2", "0", "4", ""], ["T2", "", "6", "SST"], ["T2", "6", "8", "SST"]);
const NUM = table(I, ["Hole_ID", "From", "To", "%"], ["T1", "0", "5", "88"], ["T1", "5", "9", "n/a"], ["T2", "0", "4", ""], ["T2", "4", "6", "0"], ["T2", "6", "8", "-999"], ["T2", "x", "9", "70"]);
const CASES = {
  "collars: a repeated hole, a hole with no place, a line of headings": { modal: modalOf("collars", table(["H", "E", "N", "Z"], ["Hole", "East", "North", "RL"], ["A1", 1000, 2000, 5], ["A1", 1000, 2000, 5], ["A2", "", 2000, 5], ["", 1000, 2000, 5], ["A3", 1100, 2000, ""]), { hole_id: "H", x: "E", y: "N", z: "Z" }), collars: [], of: (S) => S.collars, n: 2 },
  "survey: no azimuth, a hole with no collar, a line of headings": { modal: modalOf("survey", table(["H", "D", "AZ", "DIP"], ["Hole", "Depth", "Azi", "Dip"], ["T1", 0, 90, -60], ["T1", 50, "", -60], ["T2", 0, 90, -60], ["T9", 0, 90, -60], ["", 5, 90, -60]), { hole_id: "H", depth: "D", azimuth: "AZ", dip: "DIP" }, { azimuthRef: "grid" }), of: (S) => S.survey, n: 2 },
  "structures": { modal: modalOf("structure", table(["H", "D", "T", "DIP"], ["Hole", "Depth", "Type", "Dip"], ["T1", 5, "FLT", 40], ["T1", "", "FLT", 40], ["", 9, "FLT", 40], ["T2", 9, "VN", ""]), { hole_id: "H", depth: "D", value: "T", dip: "DIP" }), of: layer("structure"), n: 2 },
  "a rock log: a blank hole id takes the one above, a blank code is left out": { modal: modalOf("litho", LOG, IM), of: layer("litho") },
  "a rock log, blank codes kept": { modal: modalOf("litho", LOG, IM, { keepBlankCodes: true }), of: layer("litho") },
  "a numeric log": { modal: modalOf("geotech", NUM, IM), of: layer("geotech"), n: 2 },
  "readings by depth": { modal: modalOf("magsusc", table(["H", "D", "V"], ["Hole", "Depth", "SI"], ["T1", 1, 0.2], ["T1", 2, ""], ["T2", 3, 0.1]), { hole_id: "H", depth: "D", value: "V" }), of: layer("magsusc"), n: 2 },
  "a layer of your own: no value, reversed": { modal: modalOf("custom", table(I, ["Hole_ID", "From", "To", "Rock"], ["T1", 0, 5, "A"], ["T1", 9, 5, "B"], ["T2", 0, 4, ""], ["T2", 4, "", "A"], ["T2", 4, 6, "A"]), IM), of: (S) => S.customLayers.flatMap((l) => l.rows), n: 2 },
  "core recovery worked out from the metres recovered": { modal: modalOf("recovery", table(["HOLE", "FROM", "TO", "REC_M"], ["Hole", "From", "To", "m"], ["T1", 0, 3, 2.7], ["T1", 3, 6, ""], ["T2", 0, 3, 3]), { hole_id: "HOLE", from: "FROM", to: "TO" }), of: layer("recovery"), n: 2 },
  "a downhole log, one channel": { modal: modalOf("custom", table(["H", "DEPTH", "GAMMA_CPS"], ["Hole", "m", "cps"], ["T1", 1, 50], ["T1", 2, -999.25], ["T1", 3, ""], ["T2", 1, 60], ["", 2, 60]), { hole_id: "H", depth: "DEPTH" }, { logChannels: ["GAMMA_CPS"], logBinM: null }), of: (S) => S.customLayers.flatMap((l) => l.rows), n: 2 },
  "a row filter on top": { modal: modalOf("litho", LOG, IM, { rowFilter: { col: "HOLE", keep: ["T1", "Hole_ID"] } }), of: layer("litho"), n: 2 },
};

for (const [name, c] of Object.entries(CASES)) test(`${name}: the count is what the import stores`, async () => {
  const { n, S } = await stored(c.modal, c);
  assert.ok(n > 0 && n < c.modal.allRows.length, `${n} stored: ${said(S)}`);
  if (c.n) assert.equal(n, c.n, said(S));
  assert.equal(rowsComing(c.modal, c.collars || COLLARS), n);
});
test("the button itself says it", () => {
  assert.equal(button(CASES["a numeric log"].modal), 2);
  assert.equal(button(modalOf("collars", CASES["collars: a repeated hole, a hole with no place, a line of headings"].modal.allRows, { hole_id: "H", x: "E", y: "N", z: "Z" })), 2);
});
test("a mineral column per layer, and all of them in one", async () => {
  const rows = table(["H", "F", "T", "PY_PCT", "CP_PCT"], ["Hole", "From", "To", "%", "%"], ["T1", 0, 5, 1, ""], ["T1", 5, 9, "", 2], ["T1", 9, 12, "", ""], ["T2", 0, 5, 3, 1], ["", 5, 6, 1, 1]), m = { hole_id: "H", from: "F", to: "T" };
  const one = modalOf("mnlgy", rows, { ...m }); const a = await stored(one, { of: layer("mnlgy") });
  assert.equal(rowsComing(one, COLLARS), a.n, said(a.S)); assert.ok(a.n >= 3);
  const each = modalOf("custom", rows, m, { mineralMode: "layers" }), b = await stored(each, { of: (S) => [...new Set(S.customLayers.flatMap((l) => l.rows.map((r) => `${r.hole_id} ${r.from}`)))] });
  assert.equal(rowsComing(each, COLLARS), b.n, said(b.S)); assert.equal(b.n, 3);
});
test("a column not chosen yet leaves the count at the rows kept, and a survey's holes without a collar count when they are kept", () => {
  assert.equal(rowsComing(modalOf("litho", LOG, { hole_id: "HOLE" })), LOG.length);
  const sv = CASES["survey: no azimuth, a hole with no collar, a line of headings"].modal;
  assert.equal(rowsComing({ ...sv, dropUncollared: false }, COLLARS), 3);
});
test("assays: headings and rows with no depth are out, a marked blank is in; a long file counts the ticked elements", () => {
  const rows = table(["H", "F", "T", "ST", "AU"], ["Hole", "From", "To", "Type", "ppm"], ["T1", 0, 1, "CORE", 1], ["T1", "", 2, "CORE", 1], ["", "", "", "BLANK", 0.01], ["", 3, 4, "CORE", 1], ["T2", 0, 1, "CORE", ""]);
  const w = { allRows: rows, headers: Object.keys(rows[0]), mapping: { hole_id: "H", from: "F", to: "T" }, qc: { sample_type: "ST" }, format: "wide", elements: [], rowFilter: null };
  assert.equal(assayRowsComing(w), 3);
  const long = table(["H", "F", "T", "EL", "V"], ["Hole", "From", "To", "Element", "Value"], ["T1", 0, 1, "Au", 1], ["T1", 0, 1, "Cu", 5], ["T1", 1, 2, "Au", 1]);
  assert.equal(assayRowsComing({ allRows: long, headers: Object.keys(long[0]), mapping: { hole_id: "H", from: "F", to: "T", analyte: "EL", value: "V" }, format: "long", elements: [{ symbol: "Au", checked: true }, { symbol: "Cu", checked: false }], rowFilter: null }), 2);
});
test("surface samples: headings and rows with no place are out, QC rows are in and counted beside", () => {
  const rows = table(["ID", "E", "N", "TY"], ["Sample", "East", "North", "Type"], ["S1", 1, 2, "soil"], ["S2", "", 2, "soil"], ["S3", "", "", "BLANK"], ["S4", 3, 4, "soil"]);
  assert.deepEqual(sampleRowsComing({ allRows: rows, headers: Object.keys(rows[0]), mapping: { sample_id: "ID", x: "E", y: "N", medium: "TY" } }), { rows: 3, qc: 1 });
});
test("the import and the counts read one rule; every window's count goes through it", () => {
  const p = read("src/modules/viewer/importPipelineImpl.js"), g = read("src/modules/GeochemModule.jsx");
  for (const k of ["collarOut(", "depthOut(", "stationRead", "intervalOut(", "customOut("]) assert.ok(p.includes(k), k);
  assert.ok(g.includes("assayIn("));
  assert.match(read("src/components/AssayImportModal.jsx"), /assayRowsComing\(/); assert.match(read("src/components/SurfaceImportModal.jsx"), /sampleRowsComing\(/);
});
test("the row filter's line and the structures card say the same rows", () => {
  const w = modalOf("litho", LOG, IM, { rowFilter: { col: "HOLE", keep: ["T1", "Hole_ID"] } });
  const html = renderToStaticMarkup(React.createElement(StoreProvider, null, React.createElement(M, { modal: w, projectEpsg: 26909, onChange: () => {}, onCommit: () => {}, onCancel: () => {} })));
  assert.match(html, /Import 2 rows/); assert.match(html, /<b>2<\/b> of 7 rows/); assert.match(html, /2 of 7 rows will be imported\./);
  const p = read("src/components/SurfaceMappingPanel.jsx");
  assert.match(p, /const usableRows = useMemo\([^\n]*parseStructureRows\(/); assert.match(p, /rows: usableRows\.length \}/);
});
