// TASKS.csv #6075 (Matt's yes, 2026-12-29) — buildZip did not say that its names are UTF-8, so Explorer read "Seção Água.shp" as "Se├º├úo ├ügua.shp". Met in a shapefile .zip converted by the file tool
// (it keeps the names it was given) and in a problem report's attachments (#6070); the other exports write plain names. The mark is bit 11 (0x0800) in both headers, as in kmzZip.js.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { buildZip, buildShapefileZip, readZipEntries, listZipNames, parseShapefileZip } from "../src/lib/shapefile.js";
import { reprojectShapefileZip } from "../src/lib/fileReproject.js";
import { parseKMZ } from "../src/lib/kml.js";
import { tableZipFiles } from "../src/lib/tableZip.js";
import { buildProblemReport } from "../src/lib/problemReport.js";

const enc = new TextEncoder(), dec = new TextDecoder(), NAME = "Seção Água صورة";
const marks = (bytes) => { // name -> [in the list at the end, in the entry's own header]
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), out = {}; let at = d.getUint32(bytes.length - 6, true);
  for (let n = d.getUint16(bytes.length - 12, true); n > 0; n--) { const len = d.getUint16(at + 28, true); out[dec.decode(bytes.subarray(at + 46, at + 46 + len))] = [d.getUint16(at + 8, true), d.getUint16(d.getUint32(at + 42, true) + 6, true)]; at += 46 + len; }
  return out;
};
const PLAIN = [["doc.kml", "<kml/>"], ["files/a b (2)~!'.csv", "x,y\r\n1,2\r\n"], ["empty.txt", ""]].map(([name, t]) => ({ name, data: enc.encode(t) }));

test("plain names: byte for byte the .zip of v0.2.50", () => {
  const b = buildZip(PLAIN); assert.equal(b.length, 338); assert.equal(createHash("sha256").update(b).digest("hex"), "2040c2ee7010efbac7215599573c50eaa052d79f552091230b3bb43f77f09f5f");
});

test("the mark is on the names that need it, in both headers, and on no other; the content is untouched", async () => {
  const odd = [`${NAME}.csv`, "é", "日本.txt", "🪨.png"], b = buildZip([...PLAIN, ...odd.map((name) => ({ name, data: enc.encode(name) }))]), m = marks(b);
  for (const { name } of PLAIN) assert.deepEqual(m[name], [0, 0], name); for (const name of odd) assert.deepEqual(m[name], [0x0800, 0x0800], name);
  const z = await readZipEntries(b, /./); assert.deepEqual(Object.keys(z), [...PLAIN.map((f) => f.name), ...odd]); for (const name of odd) assert.equal(dec.decode(z[name]), name); assert.equal(dec.decode(z["files/a b (2)~!'.csv"]), "x,y\r\n1,2\r\n");
});

const layer = { features: [{ geometry: [[500000, 8000000]], attributes: { id: "é1" } }], geomType: "point", epsg: 32722 };
const renamed = async (bytes, name) => buildZip(Object.entries(await readZipEntries(bytes, /./)).map(([k, data]) => ({ name: name + k.slice(k.lastIndexOf(".")), data })));

test("GeoStrix opens both kinds: a shapefile, a KMZ, a .zip of tables", async () => {
  for (const name of ["plain", NAME]) {
    const p = await parseShapefileZip(await renamed(buildShapefileZip(layer), name)); assert.equal(p.layerName, name); assert.equal(JSON.stringify(p).includes("é1"), true);
    const kml = `<kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><name>${name}</name><Point><coordinates>-50,-18,0</coordinates></Point></Placemark></kml>`;
    assert.match(JSON.stringify(await parseKMZ(buildZip([{ name: `${name}.kml`, data: enc.encode(kml) }, { name: `files/${name}.png`, data: new Uint8Array(3) }]))), new RegExp(name));
    const t = await tableZipFiles(new File([buildZip([{ name: `${name}.csv`, data: enc.encode("hole_id,x\nH1,1\n") }])], "tables.zip")); assert.deepEqual(t.map((f) => f.name), [`${name}.csv`]); assert.equal(await t[0].text(), "hole_id,x\nH1,1\n");
  }
});

test("a problem report's attachments: marked where the name needs it", () => {
  const m = marks(buildProblemReport({ what: "x", files: [`${NAME}.png`, `${NAME}.png`, "plain.png"].map((name) => ({ name, data: enc.encode(name) })) }).bytes);
  for (const n of [`${NAME}.png`, `${NAME} (2).png`]) assert.deepEqual(m[`attachments/${n}`], [0x0800, 0x0800], n); for (const n of ["attachments/plain.png", "report.txt"]) assert.deepEqual(m[n], [0, 0], n);
});

test("the file tool: a converted shapefile keeps its accented names, marked, and opens again", async () => {
  const { bytes } = await reprojectShapefileZip(await renamed(buildShapefileZip(layer), NAME), null, 32723), names = await listZipNames(bytes); assert.ok(names.length >= 4); for (const n of names) assert.ok(n.startsWith(NAME), n);
  for (const [n, m] of Object.entries(marks(bytes))) assert.deepEqual(m, [0x0800, 0x0800], n); assert.equal((await parseShapefileZip(bytes)).layerName, NAME);
});
