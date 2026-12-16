// TASKS.csv #4829 — reading the files themselves: a synthetic .SAFE tree (JP2 containers, the decoder stood in for by a stub that knows
// each codestream's made-up pixels), loose GeoTIFF bands with no metadata, the area's window and the size cap. SYNTHETIC files only.
import test from "node:test";
import assert from "node:assert/strict";
import { fromArrayBuffer } from "geotiff";
import { writeGeoTiff } from "../src/lib/geotiffWrite.js";
import { readS2Files } from "../src/lib/sentinel2Read.js";

const openTiff = async (f) => fromArrayBuffer(await f.arrayBuffer());
const box = (type, body) => { const b = new Uint8Array(8 + body.length); new DataView(b.buffer).setUint32(0, b.length); for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i); b.set(body, 8); return b; };
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let k = 0; for (const x of a) { o.set(x, k); k += x.length; } return o; };
const jp2 = (id) => cat(box("jP  ", Uint8Array.from([0x0d, 0x0a, 0x87, 0x0a])), box("jp2c", Uint8Array.from([0xff, 0x4f, 0xff, 0x51, id])));
const file = (path, body) => { const f = new File([body], path.split("/").pop()); Object.defineProperty(f, "webkitRelativePath", { value: path }); return f; };

const MTD = `<n1:Level-2A_User_Product xmlns:n1="x"><PROCESSING_BASELINE>05.09</PROCESSING_BASELINE><BOA_QUANTIFICATION_VALUE unit="none">10000</BOA_QUANTIFICATION_VALUE>`
  + `<BOA_ADD_OFFSET band_id="3">-1000</BOA_ADD_OFFSET><BOA_ADD_OFFSET band_id="11">-1000</BOA_ADD_OFFSET></n1:Level-2A_User_Product>`;
const TL = `<n1:Level-2A_Tile_ID xmlns:n1="x"><HORIZONTAL_CS_CODE>EPSG:32610</HORIZONTAL_CS_CODE>`
  + `<Size resolution="10"><NROWS>6</NROWS><NCOLS>6</NCOLS></Size><Size resolution="20"><NROWS>3</NROWS><NCOLS>3</NCOLS></Size>`
  + `<Geoposition resolution="10"><ULX>500000</ULX><ULY>6100060</ULY><XDIM>10</XDIM><YDIM>-10</YDIM></Geoposition>`
  + `<Geoposition resolution="20"><ULX>500000</ULX><ULY>6100060</ULY><XDIM>20</XDIM><YDIM>-20</YDIM></Geoposition></n1:Level-2A_Tile_ID>`;
const S = "S2B_MSIL2A_20230801T190919_N0509_R056_T10UDV_20230801T221047.SAFE", G = `${S}/GRANULE/L2A_T10UDV_A033456_20230801T191513`;
const PIX = { 4: { data: new Uint16Array(36).fill(3000), width: 6, height: 6 }, 11: { data: new Uint16Array(9).fill(2000), width: 3, height: 3 } };
const decodeJ2k = async (cs) => { const p = PIX[cs[4]]; if (!p) throw new Error("unknown codestream"); return { ...p, data: p.data.slice() }; };
const safe = () => [
  file(`${S}/MTD_MSIL2A.xml`, MTD), file(`${G}/MTD_TL.xml`, TL),
  file(`${G}/IMG_DATA/R10m/T10UDV_20230801T190919_B04_10m.jp2`, jp2(4)), file(`${G}/IMG_DATA/R20m/T10UDV_20230801T190919_B11_20m.jp2`, jp2(11)),
  file(`${G}/IMG_DATA/R20m/T10UDV_20230801T190919_B04_20m.jp2`, jp2(99)), // a coarser copy of B4: not read
];

test("#4829 a .SAFE folder: the bands decoded, the offset from the metadata, B11 onto the 10 m grid, reflectance", async () => {
  const r = await readS2Files(safe(), ["B4", "B11"], { decodeJ2k, openTiff });
  assert.deepEqual(r.mapping, { B4: 1, B11: 2 });
  assert.equal(r.out.epsg, 32610);
  assert.deepEqual([r.out.width, r.out.height, r.out.x0, r.out.y1, r.out.scaleX], [6, 6, 500000, 6100060, 10]);
  assert.ok(Math.abs(r.out.bands[0][7] - 0.2) < 1e-7 && Math.abs(r.out.bands[1][35] - 0.1) < 1e-7);
  assert.equal(r.encoding, "reflectance");
  assert.equal(r.baseline, "05.09");
});

test("#4829 the area's window (tile CRS) and the size cap", async () => {
  const w = await readS2Files(safe(), ["B4", "B11"], { decodeJ2k, openTiff, box: [500012, 6100002, 500028, 6100018] });
  assert.deepEqual([w.out.width, w.out.height, w.out.x0, w.out.y1], [4, 2, 500000, 6100020]);
  const c = await readS2Files(safe(), ["B4", "B11"], { decodeJ2k, openTiff, maxPx: 3 });
  assert.deepEqual([c.out.width, c.out.height, c.out.scaleX], [3, 3, 20]);
  assert.ok(Math.abs(c.out.bands[1][4] - 0.1) < 1e-7);
});

test("#4829 a band the folder lacks is named; an area off the tile is said", async () => {
  await assert.rejects(readS2Files(safe(), ["B4", "B12"], { decodeJ2k, openTiff }), /B12/);
  await assert.rejects(readS2Files(safe(), ["B4"], { decodeJ2k, openTiff, box: [600000, 6200000, 600100, 6200100] }), /off the tile/);
});

test("#4829 loose GeoTIFF bands with no metadata: their own grids, the values as stored (the encoding left to the index's guess)", async () => {
  const tif = (name, w, h, res, v) => file(name, writeGeoTiff(new Uint16Array(w * h).fill(v), { width: w, height: h, BitsPerSample: [16], SampleFormat: [1], ModelPixelScale: [res, res, 0], ModelTiepoint: [0, 0, 0, 500000, 6100060, 0], GTModelTypeGeoKey: 1, GTRasterTypeGeoKey: 1, ProjectedCSTypeGeoKey: 32610 }));
  const r = await readS2Files([tif("B04.tif", 6, 6, 10, 3000), tif("B11.tif", 3, 3, 20, 2000)], ["B4", "B11"], { openTiff });
  assert.deepEqual([r.out.width, r.out.height, r.out.epsg], [6, 6, 32610]);
  assert.equal(r.encoding, null);
  assert.equal(r.out.bands[0][0], 3000);
  assert.equal(r.out.bands[1][35], 2000);
});

test("#4829 a band Windows cannot open (its full path past 260 characters: 0 bytes, NotFoundError) is named, with the way out", async () => {
  const files = safe();
  const deep = files.findIndex((f) => /_B11_20m/.test(f.name));
  const lost = file(files[deep].webkitRelativePath, new Uint8Array(0));
  lost.arrayBuffer = () => Promise.reject(new DOMException("A requested file or directory could not be found at the time an operation was processed.", "NotFoundError"));
  files[deep] = lost;
  await assert.rejects(readS2Files(files, ["B4", "B11"], { decodeJ2k, openTiff }), /_B11_20m\.jp2 could not be read: use a shorter folder path/);
});
