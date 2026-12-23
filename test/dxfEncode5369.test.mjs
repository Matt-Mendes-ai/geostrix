// TASKS.csv #5369 — accented and Arabic names in DXF. GeoStrix writes R12, whose text readers (GDAL / QGIS, AutoCAD) take as the Windows code page
// that $DWGCODEPAGE names, Windows-1252 when none is named: UTF-8 bytes came out as "BÃ salt". A file of plain letters stays byte for byte.
// Reading is tested on bytes: AutoCAD 2007 and later is UTF-8 whatever it names; an older file is UTF-8 when its bytes are, else its code page.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildDXF, parseDXF } from "../src/lib/dxf.js";
import { dxfFileContent, dxfText, readDXF } from "../src/lib/dxfEncode.js";
import { parseSolidFileStream } from "../src/lib/solidImport.js";

const FR = "Bàsalt", PT = "Mineralização", AR = "صخر";
const file = (names) => buildDXF({ comment: "Project CRS: EPSG:26909", geomType: "line",
  features: names.map((n, i) => ({ geometry: [[i, 0], [i, 1]], attributes: { hole_id: n } })) });
const utf8 = (s) => new TextEncoder().encode(s);
const latin1 = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0)); // Windows-1252 for the letters used here
const bytesOf = (c) => (typeof c === "string" ? utf8(c) : c);
const layersIn = (bytes) => [...new Set(parseDXF(dxfText(bytes)).layers)];
// what a strict R12 reader does
const strict = (content) => {
  const bytes = bytesOf(content);
  const page = /\$DWGCODEPAGE\n3\nANSI_(\d+)/.exec(new TextDecoder("latin1").decode(bytes.subarray(0, 4000)))?.[1] || "1252";
  return new TextDecoder(`windows-${page}`).decode(bytes);
};
const strictLayers = (content) => [...new Set(parseDXF(strict(content)).layers)];
// a line on one layer, under a header of this version and code page (either may be left out)
const dxf = (layer, { version, page, header = true } = {}) => [
  ...(header ? ["0", "SECTION", "2", "HEADER", ...(version ? ["9", "$ACADVER", "1", version] : []), ...(page ? ["9", "$DWGCODEPAGE", "3", page] : []), "0", "ENDSEC"] : []),
  "0", "SECTION", "2", "ENTITIES", "0", "LINE", "8", layer, "10", "0", "20", "0", "11", "1", "21", "1", "0", "ENDSEC", "0", "EOF", ""].join("\n");

test("French and Portuguese names read right in a strict R12 reader: Windows-1252, named in the header", () => {
  const out = dxfFileContent(file([FR, PT]));
  assert.match(strict(out), /\$ACADVER\n1\nAC1009\n9\n\$DWGCODEPAGE\n3\nANSI_1252\n/);
  assert.deepEqual(strictLayers(out), [FR, PT]);
  assert.deepEqual(layersIn(out), [FR, PT]);
});

test("Arabic names go in Windows-1256, with French beside them; Cyrillic and central European have their own pages", () => {
  const out = dxfFileContent(file([AR, FR]));
  assert.match(strict(out), /ANSI_1256/);
  assert.deepEqual(strictLayers(out), [AR, FR]);
  assert.deepEqual(layersIn(out), [AR, FR]);
  for (const name of ["Порода", "Łupek"]) {
    assert.deepEqual(strictLayers(dxfFileContent(file([name]))), [name]);
    assert.deepEqual(layersIn(dxfFileContent(file([name]))), [name]);
  }
});

test("a letter no single page holds is written \\U+XXXX, and GeoStrix reads it back", () => {
  const out = dxfFileContent(file([FR, PT, AR]));
  assert.ok(strict(out).includes("\\U+00E3"), "the one letter Windows-1256 lacks");
  assert.deepEqual(layersIn(out), [FR, PT, AR]);
});

test("reading: AutoCAD 2007+ is UTF-8 though it names ANSI_1252; an old Windows-1252 file; an old UTF-8 one under a code page", () => {
  assert.deepEqual(layersIn(utf8(dxf(PT, { version: "AC1032", page: "ANSI_1252" }))), [PT]);
  assert.deepEqual(layersIn(latin1(dxf(PT, { version: "AC1009", page: "ANSI_1252" }))), [PT]);
  assert.deepEqual(layersIn(utf8(dxf(PT, { version: "AC1015", page: "ANSI_1252" }))), [PT]);
});

test("reading: no code page, an unknown one, no header at all", () => {
  for (const o of [{ version: "AC1009" }, { version: "AC1009", page: "ANSI_9999" }, { header: false }]) {
    assert.deepEqual(layersIn(latin1(dxf(PT, o))), [PT], JSON.stringify(o));
    assert.deepEqual(layersIn(utf8(dxf(PT, o))), [PT], JSON.stringify(o));
  }
  assert.deepEqual(layersIn(utf8("\uFEFF" + dxf(PT, { version: "AC1009" }))), [PT]);
});

test("a strings DXF exported by v0.2.35 (UTF-8, no code page) reads as before", () => {
  const old = "999\nGeoStrix | Project CRS: EPSG:26909\n0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n6\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n"
    + `0\nPOLYLINE\n8\n${PT}\n66\n1\n70\n8\n0\nVERTEX\n8\n${PT}\n10\n0\n20\n0\n30\n5\n70\n32\n0\nVERTEX\n8\n${PT}\n10\n1\n20\n1\n30\n5\n70\n32\n0\nSEQEND\n0\nENDSEC\n0\nEOF\n`;
  assert.deepEqual(layersIn(utf8(old)), [PT]);
});

test("plain letters: the same file, byte for byte; bytes from the mesh writer are converted too", () => {
  const plain = file(["SYN-1"]), bytes = utf8(plain);
  assert.equal(dxfFileContent(plain), plain);
  assert.equal(dxfFileContent(bytes), bytes);
  assert.ok(!plain.includes("DWGCODEPAGE"));
  assert.deepEqual(strictLayers(dxfFileContent(utf8(file([FR, PT])))), [FR, PT]);
});

// a mesh of n faces on one layer
const mesh = (layer, n = 2, { version = "AC1009", page } = {}) => dxf("x", { version, page }).replace(/0\nLINE[\s\S]*?(?=0\nENDSEC\n0\nEOF)/,
  Array.from({ length: n }, (_, i) => `0\n3DFACE\n8\n${layer}\n10\n${i}\n20\n0\n30\n0\n11\n${i + 1}\n21\n0\n31\n0\n12\n${i}\n22\n1\n32\n0\n13\n${i}\n23\n1\n33\n0\n`).join(""));
const solidLayers = async (bytes) => (await parseSolidFileStream(new File([bytes], "s.dxf"))).parts.map((p) => p.layer);

test("meshes: the same rules on a streamed file, also when the first odd byte comes late", async () => {
  assert.deepEqual(await solidLayers(latin1(mesh(PT, 2, { page: "ANSI_1252" }))), [PT]);
  assert.deepEqual(await solidLayers(utf8(mesh(PT))), [PT]);
  assert.deepEqual(await solidLayers(utf8(mesh(PT, 2, { version: "AC1027", page: "ANSI_1252" }))), [PT]);
  assert.deepEqual(await solidLayers(dxfFileContent(utf8(mesh(AR)))), [AR]);
  assert.deepEqual(await solidLayers(utf8(mesh("a\\U+00E9"))), ["aé"]);
  // 3,000 plain faces (over 256 kB, several chunks), then one accented layer in Windows-1252
  const late = mesh("SYN", 3000).replace("0\nENDSEC\n0\nEOF", `0\n3DFACE\n8\n${PT}\n10\n0\n20\n0\n30\n1\n11\n1\n21\n0\n31\n1\n12\n0\n22\n1\n32\n1\n13\n0\n23\n1\n33\n1\n0\nENDSEC\n0\nEOF`);
  assert.deepEqual(await solidLayers(latin1(late)), ["SYN", PT]);
});

test("readDXF takes a File; every DXF reader in the app uses it", async () => {
  assert.equal(await readDXF(new File([latin1(dxf(PT))], "a.dxf")), dxf(PT));
  const src = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
  for (const [p, n] of [["components/DesignStringsPane.jsx", 1], ["components/ExplicitSurfacePanel.jsx", 1], ["modules/GeophysicsModule.jsx", 3], ["modules/viewer/importPipelineImpl.js", 1]]) {
    assert.equal(src(p).match(/readDXF\(file\)/g)?.length, n, p);
    assert.doesNotMatch(src(p), /(parseDXF|dxfToBoundaries|stringsFromDxf)\(await file\.text\(\)/, p);
  }
  assert.match(src("lib/desktop.js"), /\\\.dxf\$\/i[^\n]*dxfFileContentPaced\(content\)/);
});

// GDAL reads ANSI_1252 as Latin-1: the marks 1252 has at 0x80-0x9F (GeoStrix's own "file — layer") would be control characters in QGIS
test("in a 1252 file dashes, quotes and the euro sign are written as ASCII; other pages keep their dash", () => {
  const one = (name) => dxfFileContent(["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1009", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES", "0", "LINE", "8", name, "0", "ENDSEC", "0", "EOF", ""].join("\n"));
  const bytes = one("a — Minéralisation “x” € Š −2 …");
  assert.ok(bytes.every((b) => b < 0x80 || b >= 0xa0), "nothing in the range GDAL turns into control characters");
  assert.match(new TextDecoder("windows-1252").decode(bytes), /\na - Minéralisation "x" EUR S -2 \.\.\.\n/);
  assert.match(new TextDecoder("windows-1256").decode(one("صخر — a")), /\nصخر — a\n/);
});
