// TASKS.csv #5851 (Matt, 2026-12-26) — one rule for a -1 in an assay column: "below 1", unless 1 is at least ten times the column's own detection limit
// (then not assayed); no other limit in the column: below 1. The drill import, the surface import, the composite on import and the sample loaders share it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { build } from "esbuild";
import { renderToStaticMarkup } from "react-dom/server";
import { readAssayCell, columnDetectionLimit, minusOneIsCode, minusOneList } from "../src/lib/geochem.js";
import { scanAssayColumns, minusOneOf } from "../src/lib/assayColumnScan.js";
import { longMinusOnes, pickLongCells } from "../src/lib/longAssays.js";
import { makeCompositor } from "../src/lib/compositeOnRead.js";
import { waAssays, waSurface } from "../src/lib/sampleWa.js";
import { silvertipAssays } from "../src/lib/sampleSilvertip.js";

const BELOW = { value: 0.5, qualifier: "<", kind: "neg_bdl" }, NOT = { value: null, qualifier: null, kind: "neg_missing" };
const read = (cells, raw = "-1", answer = null) => readAssayCell(raw, "bdl", 0, columnDetectionLimit(cells), 0, answer);

test("-1 is not assayed from exactly ten times the column's limit, below 1 under it", () => {
  assert.deepEqual(read(["<0.1", "3", "-1"]), NOT, "ten times exactly");
  assert.deepEqual(read(["<0.11", "3", "-1"]), BELOW);
  assert.deepEqual(read(["<0.2", "-1"]), BELOW);
  assert.deepEqual(read(["<0.01", "-1"]), NOT);
  assert.deepEqual(read(["<2", "4", "-1"]), BELOW, "a coarser batch beside it");
  assert.deepEqual(read(["<1", "-1"]), BELOW);
  assert.deepEqual([0.1, 0.1 + 1e-12, 0.100001, null, 0].map(minusOneIsCode).map(Boolean), [true, true, false, false, false]);
  for (const raw of [-1, "-1", "-1.0", " -1 "]) assert.deepEqual(read(["<0.001"], raw), NOT, String(raw));
});

test("a column with no other limit reads -1 as below 1, as before", () => {
  assert.deepEqual(read(["-1", "-1", "12", "", null]), BELOW);
  assert.deepEqual(read(["-1", "-5", "12"]), BELOW, "-5 is no limit under 1");
});

test("the limit is the column's own number: ppb, ppm and per cent columns", () => {
  assert.deepEqual(read(["<5", "-1", "20"]), BELOW, "Au ppb, limit 5");
  assert.deepEqual(read(["<0.1", "-1", "2"]), NOT, "Au ppb, limit 0.1");
  assert.deepEqual(read(["<0.005", "-1", "0.3"]), NOT, "Au ppm");
  assert.deepEqual(read(["-0.5", "-0.5", "-1", "8"]), BELOW, "Ag ppm, coded -0.5");
  assert.deepEqual(read(["<0.01", "-1", "2.4"]), NOT, "Pb %");
});

test("the other codes stay as they were, and so does 'not assayed' for every negative", () => {
  assert.deepEqual(read(["<2"], "-9"), NOT);
  assert.equal(read(["<9"], "-9").value, 4.5);
  assert.equal(read(["12"], "-9").value, 4.5, "no limit: below 9, as before");
  for (const v of ["-99", "-999", "-9999"]) for (const c of [["<2"], ["<0.01"], ["5"]]) assert.deepEqual(read(c, v), NOT, v);
  assert.deepEqual(readAssayCell("-1", "missing", 0, 2), NOT);
  assert.equal(read(["<0.01"], "-0.02").value, 0.01);
});

test("the user's answer for a column goes before the rule, for -1 alone", () => {
  assert.deepEqual(read(["<2"], "-1", "missing"), NOT);
  assert.deepEqual(read(["<0.001"], "-1", "bdl"), BELOW);
  assert.equal(read(["<2"], "-2", "missing").value, 1);
  assert.deepEqual(read(["<2"], "-9", "bdl"), NOT);
});

test("the windows list the elements with a -1, how many and how read; nothing where the limit is 1", async () => {
  const rows = [["<2", "<0.001", "<1", "5", 7], ["-1", -1, "-1", "-1", 8], ["-1", 0.4, "2", "9", 9]].map(([Bi, Au, Mo, Cr, Fe]) => ({ Bi, Au, Mo, Cr, Fe }));
  const heads = ["Bi", "Au", "Mo", "Cr", "Fe"], scan = await scanAssayColumns(rows, heads);
  const cols = heads.map((symbol) => ({ symbol, ...minusOneOf(scan, symbol) }));
  for (const c of cols.filter((x) => x.n)) assert.equal(c.dl, columnDetectionLimit(rows.map((r) => r[c.symbol])), c.symbol);
  assert.deepEqual(minusOneList(cols, null), [{ symbol: "Bi", n: 2, below: true }, { symbol: "Au", n: 1, below: false }, { symbol: "Cr", n: 1, below: true }]);
  assert.deepEqual(minusOneList(cols, { Bi: "missing", Au: "bdl" }).map((c) => c.below), [false, true, true]);
});

test("a long file: each element by its own limit, in the window and in the choice between two results", () => {
  const m = { analyte: "El", value: "V", method: "M" };
  const rows = [["Au", "<0.01", "FA"], ["Au", "-1", "FA"], ["Bi", "<2", "FA"], ["Bi", "-1", "FA"], ["Bi", "-1", "XRF"], ["Zn", "-1", "FA"]].map(([El, V, M]) => ({ El, V, M }));
  assert.deepEqual(longMinusOnes(rows, ["El", "V", "M"], m, "FA", ["Au", "Bi"]), [{ symbol: "Au", n: 1, dl: 0.01 }, { symbol: "Bi", n: 1, dl: 2 }]);
  const two = [{ s: "1", V: "-1" }, { s: "1", V: "0.4" }], pick = (code) => [...pickLongCells(two, { value: "V" }, (r) => r.s, "bdl", () => 0, () => code).cells.values()];
  assert.deepEqual([pick(true), pick(false)], [["0.4"], ["-1"]], "a -1 that is no result gives way to the one that is");
});

test("the composite on import reads it the same way", () => {
  const run = (cells) => { const c = makeCompositor({ hole: "h", from: "f", to: "t", lengthM: 1 }); cells.forEach((Au, i) => c.add({ h: "A", f: i, t: i + 1, Au_ppm: Au })); return c.finish().rows.map((r) => r.Au_ppm ?? null); };
  assert.deepEqual(run(["<2", "-1", "4"]), ["<2", "<1", 4]);
  assert.deepEqual(run(["<0.01", "-1", "4"]), ["<0.01", null, 4]);
});

test("the sample loaders read it the same way, and keep their element list as it was", () => {
  const drill = "hole_id,from,to,sample_id,Au_ppm,Ag_ppm\nA,0,1,s1,<0.001,<0.5\nA,1,2,s2,-1,-1\nA,2,3,s3,0.2,3";
  const { rows, elements } = waAssays(drill);
  assert.deepEqual(rows[1].values, { Ag: 0.5 });
  assert.deepEqual(rows[1].qualifiers, { Ag: "<" });
  assert.deepEqual(elements.map((e) => Object.keys(e)), [["symbol", "header", "unit", "checked"], ["symbol", "header", "unit", "checked"]]);
  const s = waSurface("sample_id,x,y,medium,Bi (ppm),Au (ppm)\nA,1,2,soil,<2,<0.001\nB,2,2,soil,-1,-1", "soil").samples[1];
  assert.deepEqual([s.values, s.bdl], [{ Bi: 0.5 }, ["Bi"]]);
  assert.deepEqual(silvertipAssays(drill).rows[1].values, { Ag: 0.5 });
});

test("Edinburgh Park, opened or imported by hand: 441 bismuth soils and 134 silver assays below 1, the one gold -1 not assayed", () => {
  const text = (f) => fs.readFileSync(new URL(`../sample_data/gsq_edinburgh_park/${f}`, import.meta.url), "utf8");
  const { samples, qc } = waSurface(text("soils.csv"), "soil"), { rows } = waAssays(text("assays.csv"));
  assert.deepEqual([[...samples, ...qc].filter((r) => r.values.Bi === 0.5 && r.bdl?.includes("Bi")).length, rows.filter((r) => r.values.Ag === 0.5 && r.qualifiers?.Ag === "<").length, rows.filter((r) => r.values.Au === 0.5).length], [441, 134, 0]);
});

test("the line says the count per element with a tick each, and both windows and both imports use the one rule", async () => {
  const src = (f) => fs.readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
  const b = await build({ entryPoints: [new URL("../src/components/AssayImportMinusOne.jsx", import.meta.url).pathname.replace(/^\/([A-Z]:)/i, "$1")], bundle: true, write: false, format: "esm", platform: "node", external: ["react"], jsx: "automatic", loader: { ".json": "json" } });
  const { default: Ask } = await import("data:text/javascript;base64," + Buffer.from(b.outputFiles[0].text.replace(/from "react(\/jsx-runtime)?"/g, (_, j) => `from "${import.meta.resolve("react" + (j || ""))}"`)).toString("base64"));
  const html = renderToStaticMarkup(React.createElement(Ask, { list: [{ symbol: "Bi", n: 1441, below: true }, { symbol: "Au", n: 1, below: false }], onChange() {} }));
  assert.match(html, /checked=""[^>]*>Bi <b>1,?441<\/b>/); assert.match(html, /<input type="checkbox"\/>Au <b>1<\/b>/);
  assert.equal(renderToStaticMarkup(React.createElement(Ask, { list: [], onChange() {} })), "");
  for (const f of ["components/AssayImportModal.jsx", "components/SurfaceImportModal.jsx"]) assert.match(src(f), /<AssayImportMinusOne list=\{minusOnes\} onChange=\{\(sym, v\) => onChange\(\{ \.\.\.modal, minusOne: \{ \.\.\.modal\.minusOne, \[sym\]: v \} \}\)\}/, f);
  const g = src("modules/GeochemModule.jsx");
  assert.equal(g.match(/posMaxOf\((mc\.)?header\), minusOneOf\((sym|e\.symbol)\)\)/g).length, 3);
  assert.match(g, /svDlOf\(e\.header\), 0, modal\.minusOne\?\.\[e\.symbol\] \|\| null\)/);
});
