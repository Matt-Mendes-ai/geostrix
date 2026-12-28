// TASKS.csv #5643 — a block model GeoStrix wrote with partial blocks came back as whole blocks: the reader left COVERAGE and VOLUME_M3 out, so
// volume, tonnes and metal grew without a word. The CSV, the OMF and the .geoh5 now give back the share, the counts, the support and the domain;
// another program's volume column is offered, never assumed. SYNTHETIC blocks.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Papa from "papaparse";
import * as csv from "../src/lib/blockModelCsv.js";
import { blockModelCsvTextSync, blockModelParamLines } from "../src/lib/blockModelExport.js";
import { gradeTonnageTable, gradeTonnageByBench } from "../src/lib/gradeTonnage.js";
import { parseTableText } from "../src/lib/tabular.js";
import { stampLines, withStamp } from "../src/lib/provenance.js";
import { volumeElementFromModel, writeOMF } from "../src/lib/omfWriter.js";
import { omfToProjectObjects } from "../src/lib/omfImport.js";
import { readZipEntries } from "../src/lib/shapefile.js";
import { SUPPORT_CODES } from "../src/lib/estimation.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // TASKS.csv #5944

const near = (a, b, m, rel = 1e-3) => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), `${m}: ${a} vs ${b}`);
const CUTS = [0, 2, 4, 6, 8], RHO = 2.5;
const table = (cells, o = {}) => gradeTonnageTable(cells, { cutoffs: CUTS, density: RHO, unit: "ppm", ...o });
const benches = (cells, benchH) => gradeTonnageByBench(cells, { cutoff: 0, benchH, datum: 0, density: RHO, unit: "ppm" });
const same = (a, b, what) => {
  assert.equal(a.length, b.length, `${what}: rows`);
  a.forEach((r, i) => { near(r.tonnes, b[i].tonnes, `${what} row ${i} tonnes`); near(r.metal ?? 0, b[i].metal ?? 0, `${what} row ${i} metal`); near(r.volumeM3, b[i].volumeM3, `${what} row ${i} volume`); });
};

// 4 x 4 x 4 blocks of 10 x 10 x 5 m; the grade is that of its 2 x 2 x 2 group, so merging the groups changes no cut-off
const CLASS = ["interpolated", "extrapolated"];
function model() {
  const cells = [];
  for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const g = (i >> 1) + 2 * (j >> 1) + 4 * (k >> 1), n = cells.length;
    cells.push({ x: 5 + 10 * i, y: 5 + 10 * j, z: 2.5 + 5 * k, dx: 10, dy: 10, dz: 5, value: 1 + g, coverage: [1, 0.5, 0.25, 0.8][n % 4], nSamples: 4 + (n % 3), nHoles: 1 + (n % 2), support: CLASS[g % 2], supportIndex: 0.4, nearestSampleM: 7, holeShare: 0.6, ...(g === 0 && i === 0 ? { oneSided: true } : {}), domain: k < 2 ? "Upper" : "Lower" });
  }
  return { name: "bm", source: "estimate-idw", params: { element: "Au", unit: "ppm" }, cells };
}
const reader = (text, stamped) => { const t = parseTableText(text); return { ...t, guess: csv.guessBlockModelMapping(t.headers, t.rows, { stamped }) }; };
const load = (text, { attr = "Au_ppm", max = 1e6, volume, stamped = false } = {}) => {
  const t = reader(text, stamped), mapping = volume === undefined ? t.guess.mapping : { ...t.guess.mapping, volume };
  return csv.importBlockModelAttrs(t.rows, "bm", mapping, [attr], max)[0];
};

test("our own CSV comes back with the same tonnes and metal by cut-off and by bench", () => {
  const m = model(), back = load(blockModelCsvTextSync(m));
  same(table(back.cells), table(m.cells), "by cut-off");
  same(benches(back.cells, 5), benches(m.cells, 5), "by bench");
  same(table(back.cells, { interpolatedOnly: true }), table(m.cells, { interpolatedOnly: true }), "interpolated blocks only");
  assert.ok(table(m.cells)[0].tonnes < 0.7 * 64 * 500 * RHO, "the case is one that whole blocks would get wrong");
  const micromine = load(blockModelCsvTextSync(m, "micromine"));
  same(table(micromine.cells), table(m.cells), "Micromine names");
});

test("the counts, the support class and the domain come back too", () => {
  const m = model(), back = load(blockModelCsvTextSync(m)).cells;
  for (const f of ["nSamples", "nHoles", "support", "supportIndex", "nearestSampleM", "holeShare", "oneSided", "domain"]) assert.deepEqual(back.map((c) => c[f]), m.cells.map((c) => c[f]), f);
  assert.deepEqual(csv.SUPPORT_CLASSES, Object.keys(SUPPORT_CODES).sort((a, b) => SUPPORT_CODES[a] - SUPPORT_CODES[b]));
});

test("merged to fit the budget: the same tonnes and metal by cut-off and by bench", () => {
  const m = model(), back = load(blockModelCsvTextSync(m), { max: 8 });
  assert.equal(back.cells.length, 8); assert.deepEqual(back.factors, { fx: 2, fy: 2, fz: 2 });
  same(table(back.cells), table(m.cells), "by cut-off");
  same(benches(back.cells, 10), benches(m.cells, 10), "by bench");
  near(back.sourceM3, table(m.cells)[0].volumeM3, "the source volume is the partial one");
  // what a merged block says is the weakest of its parts; a domain only when they share it
  for (const c of back.cells) { assert.equal(c.nHoles, 1); assert.equal(c.nSamples, 4); assert.ok(["Upper", "Lower"].includes(c.domain)); }
  assert.equal(back.cells.filter((c) => c.oneSided).length, 1);
  const mixed = csv.coarsenBlockCells([{ x: 5, y: 5, z: 5, dx: 10, dy: 10, dz: 10, value: 1, support: "interpolated", nHoles: 3, domain: "A" }, { x: 15, y: 5, z: 5, dx: 10, dy: 10, dz: 10, value: 3, support: "extrapolated", domain: "B" }], 1).cells[0];
  assert.equal(mixed.support, "extrapolated"); assert.equal(mixed.domain, undefined); assert.equal(mixed.nHoles, undefined, "one part does not say: unknown");
});

test("a kept density: merged blocks keep the tonnes and the metal", () => {
  const cells = [{ x: 5, y: 5, z: 5, dx: 10, dy: 10, dz: 10, value: 1, density: 2, coverage: 0.5 }, { x: 15, y: 5, z: 5, dx: 10, dy: 10, dz: 10, value: 5, density: 4, coverage: 1 }];
  const t = (cs) => cs.reduce((s, c) => { const w = c.coverage * c.dx * c.dy * c.dz * c.density; return [s[0] + w, s[1] + w * c.value]; }, [0, 0]);
  const [T, M] = t(cells), [T1, M1] = t(csv.coarsenBlockCells(cells, 1).cells);
  near(T1, T, "tonnes", 1e-9); near(M1, M, "metal", 1e-9);
  // a block with nothing in it adds nothing, and makes no block of its own
  assert.equal(csv.coarsenBlockCells([...cells, { ...cells[0], x: 95, coverage: 0 }], 2).cells.every((c) => Number.isFinite(c.value)), true);
});

test("COVERAGE and VOLUME_M3 that do not agree are said", () => {
  const lines = blockModelCsvTextSync(model()).split("\r\n"), h = lines[0].split(","), at = h.indexOf("VOLUME_M3");
  assert.equal(load(lines.join("\r\n")).part.clash, 0);
  const cut = lines[1].split(","); cut[at] = String(Number(cut[at]) / 2); lines[1] = cut.join(",");
  const r = load(lines.join("\r\n"));
  assert.equal(r.part.clash, 1);
  assert.equal(r.part.column, "VOLUME_M3");
  near(r.cells[0].coverage, 0.5, "the volume is the one used");
});

test("a file with its figures withheld has the share alone: read when the stamp says the file is ours", () => {
  const t = Papa.parse(blockModelCsvTextSync({ name: "m", property: "AU", cells: model().cells.map(({ x, y, z, dx, dy, dz, value, coverage }) => ({ x, y, z, dx, dy, dz, value, coverage })) }), { header: true });
  const text = Papa.unparse(t.data.map((r) => { const o = { ...r }; delete o.VOLUME_M3; return o; }));
  const stamped = withStamp(text, stampLines({ tool: "Block model", version: "0" }));
  assert.equal(csv.isStamped(stamped), true); assert.equal(csv.isStamped(text), false); assert.equal(csv.isStamped("# made by hand\nXC"), false);
  same(table(load(stamped, { attr: "AU", stamped: true }).cells), table(model().cells), "share alone");
  assert.ok(!reader(text, false).guess.mapping.volume, "without the stamp it is only offered");
  assert.deepEqual(csv.partialColumns(reader(text).headers, reader(text).rows, reader(text).guess.mapping).map((c) => c.name), ["COVERAGE"]);
});

test("another program's file: a volume column smaller than the block is offered, not assumed; its other columns stay its own", () => {
  const rows = [];
  for (let i = 0; i < 8; i++) rows.push({ xc: 5 + 10 * i, yc: 5, zc: 5, xinc: 10, yinc: 10, zinc: 10, AU: i, VOLUME: i % 2 ? 1000 : 400, N_HOLES: 2, DOMAIN: "ore", TOTAL_VOL: 9e6 });
  const headers = Object.keys(rows[0]), g = csv.guessBlockModelMapping(headers, rows);
  assert.ok(!g.mapping.volume && !g.mapping.own);
  assert.deepEqual(csv.partialColumns(headers, rows, g.mapping), [{ name: "VOLUME", smaller: 4 }]);
  const asIs = csv.importBlockModelAttrs(rows, "x", g.mapping, ["AU"], 100)[0];
  assert.ok(asIs.cells.every((c) => c.coverage === undefined && c.nHoles === undefined && c.domain === undefined));
  const taken = csv.importBlockModelAttrs(rows, "x", { ...g.mapping, volume: "VOLUME" }, ["AU"], 100)[0];
  near(table(taken.cells)[0].volumeM3, 5600, "the picked volume counts");
  assert.ok(taken.cells.every((c) => c.nHoles === undefined && c.domain === undefined), "unknown stays unknown");
  // a percentage or a fraction is not a volume in m3
  for (const name of ["VOL_PCT", "VOL%", "vol_frac"]) assert.deepEqual(csv.partialColumns([...headers, name], rows.map((r) => ({ ...r, VOLUME: 1000, [name]: 40 })), g.mapping), [], name);
  // every block full: nothing to offer
  assert.deepEqual(csv.partialColumns(headers, rows.map((r) => ({ ...r, VOLUME: 1000 })), g.mapping), []);
  // blank, negative or too large: counted whole, and said
  const odd = csv.importBlockModelAttrs(rows.map((r, i) => (i < 3 ? { ...r, VOLUME: ["", -5, 2000][i] } : r)), "x", { ...g.mapping, volume: "VOLUME" }, ["AU"], 100)[0];
  assert.equal(odd.part.bad, 3);
});

test("OMF: the share, the counts, the class and the domain come back, also over the cell budget", async () => {
  const m = model(), file = await writeOMF({ name: "p", elements: [volumeElementFromModel(m).element] });
  const read = async (max) => (await omfToProjectObjects(file.buffer, max)).voxelModels[0].cells;
  const back = await read(1e6);
  same(table(back), table(m.cells), "OMF by cut-off"); same(benches(back, 5), benches(m.cells, 5), "OMF by bench");
  const at = (cs) => new Map(cs.map((c) => [`${c.x},${c.y},${c.z}`, c])), want = at(m.cells);
  for (const [k, c] of at(back)) for (const f of ["nSamples", "nHoles", "support", "domain", "oneSided"]) assert.deepEqual(c[f], want.get(k)[f], `${f} at ${k}`);
  const merged = await read(8);
  assert.ok(merged.length <= 8); near(table(merged)[0].tonnes, table(m.cells)[0].tonnes, "OMF merged tonnes"); near(table(merged)[0].metal, table(m.cells)[0].metal, "OMF merged metal");
  // another program's volume with an attribute called coverage is left alone
  const el = volumeElementFromModel(m).element, other = await writeOMF({ name: "p", elements: [{ ...el, description: "From elsewhere" }] });
  assert.ok((await omfToProjectObjects(other.buffer, 1e6)).voxelModels[0].cells.every((c) => c.coverage === undefined && c.support === undefined));
});

test("geoh5: the same, from the file's own contributor", async () => {
  const { writeGeoh5, omfVolumeToGeoh5 } = await import("../src/lib/geoh5Write.js"), { geoh5ToProjectObjects } = await import("../src/lib/geoh5Import.js");
  const m = model(), v = volumeElementFromModel(m), read = async (o) => { const { bytes } = await writeGeoh5([omfVolumeToGeoh5(v.element, v.shape)], o); return (await geoh5ToProjectObjects(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), 1e6)).voxelModels[0].cells; };
  const back = await read();
  same(table(back), table(m.cells), "geoh5 by cut-off");
  assert.equal(back.filter((c) => c.support === "interpolated").length, 32); assert.ok(back.every((c) => c.nHoles >= 1));
  assert.ok((await read({ contributors: ["Someone else"] })).every((c) => c.coverage === undefined));
});

test("the zip for other software: a sub-blocked model's cell list carries the share; the UBC note says it cannot", async () => {
  const { buildModelExportZip } = await import("../src/lib/modelExport.js");
  const m = model(), sub = { ...m, cells: [...m.cells, { ...m.cells[0], x: 42.5, y: 2.5, z: 1.25, dx: 5, dy: 5, dz: 2.5, coverage: 0.5 }] };
  const text = async (zip, re) => { const f = await readZipEntries(zip, re); return new TextDecoder().decode(Object.values(f).find(Boolean)); };
  const a = await buildModelExportZip(sub, 26909), b = await buildModelExportZip(m, 26909);
  assert.ok(!a.error && !b.error, a.error || b.error);
  const list = await text(a.zip, /_cells\.csv$/);
  assert.match(list, /x,y,z,dx,dy,dz,value,[^\n]*COVERAGE,VOLUME_M3/);
  same(table(load(list, { attr: "value" }).cells), table(sub.cells), "cell list");
  assert.match(await text(b.zip, /provenance\.txt$/), /UBC .*whole blocks/);
});

test("the export says what COVERAGE is, and the dialog and the import use it", () => {
  assert.ok(blockModelParamLines(model()).some((l) => /^COVERAGE: the share of each block/.test(l) && !/imported model/.test(l)));
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
  assert.match(read("../src/components/BlockModelMappingModal.jsx"), /partialColumns\(/);
  const geo = geophysicsSource();
  for (const s of ["part?.partial", "part?.bad", "part?.clash) { clash = true;", "stamped: isStamped(head)", "info: !refused && !clash"]) assert.ok(geo.includes(s), s);
});
