// TASKS.csv #4758 — a plain TIFF DEM was refused with 'select its world file', and the terrain reader never read one (the Maps picker did not
// even let it be selected). Made-up TIFFs with no georeferencing of their own.
import { moved } from "./helpers/panelSource.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseDEMFiles } from "../src/lib/raster.js";
import { groundSplit } from "../src/lib/startChecklist.js";

// a little-endian float32 TIFF, one strip, no GeoTIFF tags
function plainTiff(values, w, h, name = "dem.tif") {
  const n = 9, ifd = 8, dataAt = ifd + 2 + n * 12 + 4;
  const buf = new DataView(new ArrayBuffer(dataAt + values.length * 4));
  buf.setUint16(0, 0x4949, true); buf.setUint16(2, 42, true); buf.setUint32(4, ifd, true); buf.setUint16(ifd, n, true);
  let at = ifd + 2;
  const tag = (id, type, count, v) => { buf.setUint16(at, id, true); buf.setUint16(at + 2, type, true); buf.setUint32(at + 4, count, true); if (type === 3) buf.setUint16(at + 8, v, true); else buf.setUint32(at + 8, v, true); at += 12; };
  tag(256, 4, 1, w); tag(257, 4, 1, h); tag(258, 3, 1, 32); tag(262, 3, 1, 1); tag(273, 4, 1, dataAt); tag(277, 3, 1, 1); tag(278, 4, 1, h); tag(279, 4, 1, values.length * 4); tag(339, 3, 1, 3);
  values.forEach((v, i) => buf.setFloat32(dataAt + i * 4, v, true));
  return new File([buf.buffer], name);
}
// the ground is linear in x and y, so every node read back can be checked wherever it lands
const ground = (x, y) => 1000 + (x - 500000) / 10 + (y - 6000000);
const W = 9, H = 7;
// a world file with columns running east (a > 0) or west, rows running south (e < 0) or north, and the DEM written in that file order
function dem(a, e) {
  const c = a > 0 ? 500005 : 500005 - a * (W - 1), f = e < 0 ? 6000005 - e * (H - 1) : 6000005;
  const values = [];
  for (let row = 0; row < H; row++) for (let col = 0; col < W; col++) values.push(ground(c + a * col, f + e * row));
  return [new File([`${a}\n0\n0\n${e}\n${c}\n${f}\n`], "dem.tfw"), plainTiff(values, W, H)]; // the world file first, as a file picker may list it
}
function assertOnGround(t, label) {
  const [x0, y0, x1, y1] = t.bbox;
  for (let r = 0; r < t.gridH; r++) for (let c = 0; c < t.gridW; c++) {
    const x = x0 + (c / (t.gridW - 1)) * (x1 - x0), y = y1 - (r / (t.gridH - 1)) * (y1 - y0);
    assert.ok(Math.abs(t.elevations[r * t.gridW + c] - ground(x, y)) < 0.01, `${label} node ${r},${c}: ${t.elevations[r * t.gridW + c]} for ${ground(x, y)}`);
  }
}

for (const [a, e, label] of [[10, -10, "north-up"], [-10, -10, "columns westward"], [10, 10, "rows northward"], [-10, 10, "both reversed"]]) {
  test(`#4758 a plain TIFF DEM is placed by its world file: ${label}`, async () => {
    const t = await parseDEMFiles(dem(a, e), 26909, null, { gridMax: 9 });
    assert.deepEqual(t.bbox, [500005, 6000005, 500085, 6000065]); // the pixel centres
    assertOnGround(t, label);
  });
  test(`#4758 the same, cropped to part of it: ${label}`, async () => {
    const t = await parseDEMFiles(dem(a, e), 26909, null, { gridMax: 9, cropTo: [500020, 6000010, 500047, 6000032] });
    assert.ok(t.cropped && t.bbox[0] >= 500005 && t.bbox[2] <= 500065 && t.bbox[3] <= 6000045, String(t.bbox));
    assertOnGround(t, label);
  });
}

test("#4758 with no world file it is still refused with the way out, cropped or not; a rotated one is refused", async () => {
  const [, tif] = dem(10, -10);
  await assert.rejects(parseDEMFiles([tif], 26909), /no readable georeferencing.*Select its world file/);
  await assert.rejects(parseDEMFiles([tif], 26909, null, { cropTo: [500020, 6000010, 500047, 6000032] }), /no readable georeferencing.*Select its world file/);
  await assert.rejects(parseDEMFiles([tif, new File(["10\n1\n1\n-10\n500005\n6000065\n"], "dem.tfw")], 26909), /rotates/);
});

test("#4758 a .prj beside the world file names the CRS", async () => {
  const prj = new File(['PROJCS["NAD83 / UTM zone 9N",AUTHORITY["EPSG","26909"]]'], "dem.prj");
  const t = await parseDEMFiles([...dem(10, -10), prj], 26909, null, { gridMax: 9 });
  assert.equal(t.epsgTag, 26909);
});

test("#4758 every way in can bring the world file: the Maps picker, the Geophysics drop, the start dialog", () => {
  const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
  const geo = (src("modules/GeophysicsModule.jsx") + moved("GeophysicsModule"));
  assert.match(geo, /ref=\{terrainInput\}[\s\S]{0,200}accept="[^"]*\.tfw,\.tifw,\.tiffw,\.wld/);
  assert.match(geo, /importTerrain\(\[\.\.\.demTifs, \.\.\./);
  assert.match(src("components/StartDialogs.jsx"), /DropArea busy=\{busy\} accept="[^"]*\.tfw,\.tifw,\.tiffw,\.wld[\s\S]{0,200}onFiles=\{onGroundFiles\}/);
  const s = groundSplit([{ name: "dem.tif" }, { name: "dem.tfw" }, { name: "dem.tiffw" }, { name: "holes.csv" }]);
  assert.deepEqual(s.terrain.map((f) => f.name), ["dem.tif", "dem.tfw", "dem.tiffw"]);
});
