// TASKS.csv #4155 / #4157 / #4158 (the #4143 Complete GeoStrix review on Kendal, Import reviewer): the project's data credit has a field; plain numbers equal to half a
// stated '<' limit and '>' cells are said in the import notice; and the small import slips. SYNTHETIC values only (nothing from the BC ARIS cut).
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { assayImportFindings } from "../src/lib/assayImportFindings.js";
import { coverageInfos } from "../src/lib/dataQcCoverage.js";
import { columnHasNoNumbers } from "../src/lib/importChecks.js";
import { TARGET_SCHEMAS, guessMapping } from "../src/lib/layersImport.js";
import { parseXYZ } from "../src/lib/geosoft.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(path.join(here, "..", p), "utf8").replace(/\r\n/g, "\n");

// ---------- #4157: half-limit numbers beside '<' text, and '>' cells
const row = (i, s, v, q) => ({ hole_id: "H1", from: i, to: i + 1, values: { [s]: v }, ...(q ? { qualifiers: { [s]: q } } : {}) });
test("#4157 a plain value equal to half a limit the same column states with '<' is counted, with the limit; a measured value is not", () => {
  const rows = [
    ...Array.from({ length: 5 }, (_, i) => row(i, "Au", 0.0005, "<")),           // '<0.001' cells, stored at half
    ...Array.from({ length: 7 }, (_, i) => row(10 + i, "Au", 0.0005)),           // the file's own 0.0005, no flag
    ...Array.from({ length: 4 }, (_, i) => row(20 + i, "Au", 0.012 + i * 0.01)), // measured
    ...Array.from({ length: 3 }, (_, i) => row(30 + i, "Pb", 1)),                // no '<' for Pb at all: nothing to compare with
    ...Array.from({ length: 2 }, (_, i) => row(40 + i, "Ga", 5, "<")),           // '<10'
    row(50, "Ga", 5),                                                            // one plain 5
  ];
  const f = assayImportFindings({ rows, elements: [{ symbol: "Au" }, { symbol: "Pb" }, { symbol: "Ga" }], unitOf: (s) => (s === "Au" ? "ppm" : "ppm") });
  const au = f.halfLimit.find((h) => h.symbol === "Au"), ga = f.halfLimit.find((h) => h.symbol === "Ga");
  assert.deepEqual({ n: au.n, value: au.value, limit: au.limit }, { n: 7, value: 0.0005, limit: 0.001 });
  assert.deepEqual({ n: ga.n, value: ga.value, limit: ga.limit }, { n: 1, value: 5, limit: 10 });
  assert.equal(f.halfLimit.find((h) => h.symbol === "Pb"), undefined, "no stated '<' limit in the column: not guessed");
  assert.equal(f.halfLimit.length, 2);
});

test("#4157 several limits in one column: a plain value equal to half of any of them counts", () => {
  const rows = [row(0, "As", 1, "<"), row(1, "As", 2.5, "<"), row(2, "As", 1), row(3, "As", 2.5), row(4, "As", 1.25), row(5, "As", 7)];
  const f = assayImportFindings({ rows, elements: [{ symbol: "As" }], unitOf: () => "ppm" });
  assert.equal(f.halfLimit[0].n, 2, "1 (half of <2) and 2.5 (half of <5); 1.25 is half of a limit the column does not state");
});

test("#4157 '>' cells are counted per element with the limit they were stored at; none when there are none", () => {
  const rows = [...Array.from({ length: 3 }, (_, i) => row(i, "S", 10, ">")), row(5, "S", 4.2), row(6, "S", 8.8)];
  const f = assayImportFindings({ rows, elements: [{ symbol: "S" }, { symbol: "Cu" }], unitOf: (s) => (s === "S" ? "%" : "ppm") });
  assert.deepEqual(f.above, [{ symbol: "S", n: 3, limit: 10, unit: "%" }]);
  assert.deepEqual(assayImportFindings({ rows: [row(0, "S", 4)], elements: [{ symbol: "S" }], unitOf: () => "%" }).above, []);
});

test("#4157 the import notice says both (and not for an element whose flag column states the qualifiers)", () => {
  const g = read("src/modules/GeochemModule.jsx");
  assert.match(g, /f\.halfLimit\.filter\(\(h\) => !flagged\.has\(h\.symbol\)\)/);
  assert.match(g, /f\.above\.filter\(\(a\) => !flagged\.has\(a\.symbol\)\)/);
  assert.match(g, /Values at half a '<' limit, unflagged/);
  assert.match(g, /'>' values stored at the limit/);
});

// ---------- #4155: the data credit field
test("#4155 the data credit is typed in the Project CRS pane and in Layout, one component bound to setProjectDataCredit; a blank removes it", () => {
  const c = read("src/components/DataCreditField.jsx");
  assert.match(c, /setProjectDataCredit\?\.\(e\.target\.value\)/);
  assert.match(c, /value=\{project\?\.dataCredit \?\? ""\}/);
  for (const f of ["src/modules/CartographyModule.jsx", "src/modules/LayoutModule.jsx"]) { // the live run found Layout crashing: used but never imported
    const s = read(f);
    assert.match(s, /<DataCreditField /);
    assert.match(s, /import DataCreditField from "\.\.\/components\/DataCreditField\.jsx";/, f + " imports it");
  }
  assert.match(read("src/lib/store.jsx"), /dataCredit && String\(dataCredit\)\.trim\(\) \? \{ \.\.\.rest, dataCredit: String\(dataCredit\) \} : rest/);
});

// ---------- #4158
test("#4158 (1) Mineralization's Extra is not an assay table's Al_pct: 'pct' / 'percent' match a whole header only", () => {
  const m = guessMapping("mnlgy", ["Hole_ID", "From", "To", "Mineral", "Al_pct", "Ca_pct", "Fe_pct"]);
  assert.equal(m.extra || "", "", "no Extra guessed from an element's per-cent column");
  assert.equal(guessMapping("mnlgy", ["Hole_ID", "From", "To", "Mineral", "pct"]).extra, "pct", "a plain 'pct' column still maps");
  assert.equal(guessMapping("mnlgy", ["Hole_ID", "From", "To", "Mineral", "Min1_Pct"]).extra, "Min1_Pct", "the full alias still maps");
  assert.ok(TARGET_SCHEMAS.mnlgy.fields.some((f) => f.key === "extra"));
});

test("#4158 (2) Data QC says 7.5 m for three gaps of 2.5 m, not 8", () => {
  const assays = [
    { hole_id: "A", from: 0, to: 1 }, { hole_id: "A", from: 3.5, to: 4.5 }, { hole_id: "A", from: 7, to: 8 }, { hole_id: "A", from: 10.5, to: 11.5 },
  ];
  const msgs = coverageInfos({ collars: [{ hole_id: "A" }], assays }).map((i) => i.message).join("\n");
  assert.match(msgs, /3 unsampled gap\(s\)/);
  assert.match(msgs, /7\.5 m in all/);
  const big = [{ hole_id: "A", from: 0, to: 1 }, { hole_id: "A", from: 251.4, to: 252 }];
  assert.match(coverageInfos({ collars: [{ hole_id: "A" }], assays: big }).map((i) => i.message).join("\n"), /250 m in all/, "past 100 m, whole metres");
});

test("#4158 (4) the surface-sample / assay notice names All tools, where + Add CSV layer is", () => {
  const p = read("src/modules/viewer/importPipelineImpl.js");
  assert.equal((p.match(/use \+ Add CSV layer in StrixViewer's sidebar \(All tools\) to import it as a layer./g) || []).length, 2);
});

test("#4158 (5) no-match certificates point to Surface QAQC when the project has surface samples", () => {
  const g = read("src/modules/GeochemModule.jsx");
  assert.match(g, /noSampleMatch\(\{[^}]*surface: surfaceSamples\.length > 0/);
  assert.match(read("src/lib/geochemErrors.js"), /surface \? tr\(" For surface samples, use Surface QAQC\."\)/); // #5217: the line is written there now
});

test("#4158 (7) a column of 'NULL' text beside numbers is not a column with no numbers", () => {
  const rows = [{ Depth: "NULL" }, { Depth: "NULL" }, { Depth: "na" }, { Depth: "" }, { Depth: "12.5" }];
  assert.equal(columnHasNoNumbers(rows, "Depth"), false);
  assert.equal(columnHasNoNumbers([{ Depth: "NULL" }, { Depth: "NULL" }], "Depth"), false, "nothing but blanks: nothing to say");
  assert.equal(columnHasNoNumbers([{ Depth: "top" }, { Depth: "NULL" }], "Depth"), true, "real words and no numbers: still said");
  assert.equal(columnHasNoNumbers([{ Depth: "1,5" }], "Depth"), false);
});

test("#4158 (9) a 'Tie' line header is a header, not a reading", () => {
  const text = ["/ X Y Z Mag", "Line  1010", "100 200 5 55000", "100 210 5 55001", "Tie  10010.1", "100 220 5 55002", "Tie  10020", "100 230 5 55003", "Line  1020", "110 200 5 55004"].join("\n");
  const g = parseXYZ(text);
  assert.equal(g.rows.length, 5, "five readings, none for the two Tie headers");
  assert.deepEqual(g.rows.map((r) => r._line), ["1010", "1010", "Tie 10010.1", "Tie 10020", "1020"]);
  assert.ok(g.rows.every((r) => r.Mag != null && r.X != null), "no row of nulls");
});

const dir = (() => { mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true }); return mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-kendal4158-")); })();
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
test("#4158 (10) a step passed over shows a dash in the step bar, not a tick; a step done shows the tick", async () => {
  const { buildSync } = await import("esbuild");
  const out = path.join(dir, "sd.mjs");
  writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src/components/StepDialog.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", loader: { ".jsx": "jsx" }, external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse"], logLevel: "silent" }).outputFiles[0].text);
  const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  const { StepBar } = await import(pathToFileURL(out).href);
  const steps = [{ key: "a", label: "Ground", skipped: true }, { key: "b", label: "Data" }, { key: "c", label: "End" }];
  const html = renderToStaticMarkup(React.createElement(StepBar, { steps, at: 2, onAt: () => {}, label: "x" }));
  assert.equal((html.match(/✓/g) || []).length, 1, "only the step that was done");
  assert.match(html, />–<\/(span|button)>\s*Ground/, "the skipped one is a dash");
  const plain = renderToStaticMarkup(React.createElement(StepBar, { steps: steps.map((s) => ({ ...s, skipped: false })), at: 2, onAt: () => {}, label: "x" }));
  assert.equal((plain.match(/✓/g) || []).length, 2);
  assert.match(read("src/components/StartDialogs.jsx"), /label: tr\("Ground"\), skipped: ground === "skip"/);
});

test("#4158 (6) an import that assumed the CRS says so in full (the note is not left behind a fold)", () => {
  const r = read("src/lib/raster.js");
  assert.match(r, /crsAssumed = true;\n\s*crsNote = isGxf/);
  assert.match(r, /keepDetail\)\), crsAssumed \}/);
  const m = read("src/modules/RasterModule.jsx");
  assert.match(m, /whole: !!crsAssumed/);
  assert.match(m, /if \(e\.whole \|\| first === /);
});
