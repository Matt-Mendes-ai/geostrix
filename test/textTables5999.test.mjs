// TASKS.csv #5999 — drill tables saved as .txt or .tsv were refused by their extension ("Rename it to .csv"). They are read as tables, the separator found from
// the file; a .txt that is no table keeps the advice it had. Made-up tables.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DROP_KNOWN, DROP_TABLE, textTables } from "../src/lib/dropFormats.js";
import { startDropSplit, whatIsThis } from "../src/lib/startChecklist.js";
import { orderImportFiles } from "../src/lib/viewer/importHelpers.js";
import { mapsDropRoutes } from "../src/lib/mapLayerBuild.js";
import { drop, runImport, said } from "./helpers/importPipeline.mjs";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const file = (name, text) => new File([text], name);
const reads = async (text) => (await textTables([file("a.txt", text)])).size === 1;

const COLLARS = [["hole_id", "easting", "northing", "elevation", "length"], ["Q1", 500000, 6200000, 100, 60], ["Q2", 500050, 6200000, 101, 60]];
const LITHO = [["hole_id", "from", "to", "lithology", "comment"], ["Q1", 0, 20, "ANDS", ""], ["Q1", 20, 60, "RHYL", "pale"], ["Q2", 0, 60, "GRAN", ""]];
const as = (t, d) => t.map((r) => r.join(d)).join("\r\n");
const README = "Drill data for the south zone, 2024.\nThe collars are in UTM, the logs are by J. Smith.\n\nPlease ask before you use the assays, they are not final.\nThe rest is in the zip.";

test("a .txt is a table by its lines: any separator, words or numbers, notes above, UTF-16", async () => {
  for (const d of ["\t", ",", ";"]) { assert.ok(await reads(as(LITHO, d)), JSON.stringify(d)); assert.ok(await reads(as(COLLARS, d)), JSON.stringify(d)); }
  assert.ok(await reads(as(COLLARS, "   ")), "spaces");
  assert.ok(await reads("# exported 2024\r\nSouth zone\r\n" + as(LITHO, "\t")), "notes above");
  assert.ok(await reads(as(COLLARS.slice(0, 2), "\t")), "one hole");
  assert.ok(await reads(as(LITHO, "\t") + "\r\n" + "\t\t\t\t\r\n".repeat(40)), "empty rows under it");
  const utf16 = new Uint8Array([0xff, 0xfe, ...new Uint8Array(Uint16Array.from(as(LITHO, "\t"), (c) => c.charCodeAt(0)).buffer)]);
  assert.equal((await textTables([new File([utf16], "u.txt")])).size, 1);
});

test("prose, a list, a grid of heights and bytes are not; only .txt files are looked at", async () => {
  for (const t of [README, "one\ntwo\nthree", "", "a, b, c", "ncols 3\nnrows 2\nxllcorner 0\nyllcorner 0\ncellsize 5\nNODATA_value -9999\n1 2 3\n4 5 6", "a\u0000b,c,d\n1,2,3"]) assert.equal(await reads(t), false, t.slice(0, 30));
  assert.equal((await textTables([file("a.xyz", as(COLLARS, "\t")), file("a.asc", as(COLLARS, "\t")), file("a.csv", as(COLLARS, ","))])).size, 0);
});

test("the start window and the drop share it: a table goes in, a note is asked about", async () => {
  const list = [file("collars.txt", as(COLLARS, "\t")), file("litho.tsv", as(LITHO, "\t")), file("readme.txt", README)];
  const { send, ask } = startDropSplit(list, await textTables(list));
  assert.deepEqual([send.map((f) => f.name), ask.map((a) => a.files[0].name)], [["collars.txt", "litho.tsv"], ["readme.txt"]]);
  assert.match(ask[0].where, /Save another table format as CSV/);
  assert.ok(DROP_TABLE.test("a.TSV") && DROP_KNOWN.test("a.tsv") && whatIsThis("a.tsv") === null);
  assert.ok(whatIsThis("points.asc")?.where, ".asc as before"); assert.equal(whatIsThis("line.xyz"), null, ".xyz as before");
  assert.deepEqual(mapsDropRoutes(["a.tsv", "b.txt", "c.txt"], ["b.txt"]), { raster: [], vector: [], table: ["a.tsv", "b.txt"], other: ["c.txt"] });
});

test("the collars go first whatever they are called", async () => {
  for (const d of ["\t", ",", "  "]) assert.deepEqual((await orderImportFiles([file("a.txt", as(LITHO.map((r) => r.slice(0, 4)), d)), file("b.txt", as(COLLARS, d))])).map((f) => f.name), ["b.txt", "a.txt"], JSON.stringify(d));
});

const dropped = (files, start = {}) => runImport(start, async (P, S) => {
  await P.handleDrop({ preventDefault() {}, dataTransfer: { files } });
  for (let i = 0; i < 60 && !(S.layers.litho?.length || S.asked.length || S.notices.length > 1); i++) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 200));
});

test("dropped on the 3D View: the tables go in with their rows, and the note is still named", async () => {
  const S = await dropped([file("litho.txt", as(LITHO, "\t")), file("collars.tsv", as(COLLARS, "\t")), file("readme.txt", README)], { collars: [] });
  assert.equal(S.collars.length, 2, said(S)); assert.equal(S.layers.litho.length, 3, said(S));
  assert.match(said(S), /1 unrecognized file\(s\) skipped: readme\.txt/); assert.doesNotMatch(said(S), /Rename it to \.csv/);
});

test("a .txt that is no table, alone, and another text table (.sur) say what they said", async () => {
  assert.match(said(await dropped([file("readme.txt", README)])), /Not imported from this drop: readme\.txt/);
  assert.match(said(await dropped([file("dh.sur", as(COLLARS, ","))])), /dh\.sur: looks like a text table\. Rename it to \.csv/);
});

test("the queue reads a .tsv as it reads a .csv, and a layer made from it is named without the ending", async () => {
  const S = await drop({ "collars.tsv": as(COLLARS, "\t"), "litho.txt": as(LITHO, "\t") }, {}, (s) => s.layers.litho?.length);
  assert.deepEqual([S.collars.length, S.layers.litho.length], [2, 3]);
  assert.match(read("src/modules/viewer/importPipelineImpl.js"), /String\(fileName\)\.replace\(DELIMITED, ""\)\}: \$\{mapping\.value\}/);
});

test("the file pickers offer them", () => {
  assert.match(read("src/modules/ViewerModule.jsx"), /accept="\.csv,\.tsv,\.txt,\.xlsx,\.zip/);
  assert.equal([...read("src/modules/GeochemModule.jsx").matchAll(/accept="\.csv,\.tsv,\.txt,\.xlsx/g)].length, 3);
  assert.match(read("src/components/StartDialogs.jsx"), /const tables = await textTables\(files\);/);
});
