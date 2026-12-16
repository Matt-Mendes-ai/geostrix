// TASKS.csv #4829 — a Sentinel-2 L2A .SAFE folder (or loose band files) read directly: the bands found by name, the offset and
// quantification read from MTD_MSIL2A.xml (not guessed), the tile's grid from MTD_TL.xml, 20 / 60 m bands resampled bilinear onto
// the 10 m grid (after Grant Boxer, Sent2_Processing_Plugin v1.23.0). SYNTHETIC metadata and pixels only.
import test from "node:test";
import assert from "node:assert/strict";
import { parseS2Metadata, parseTileGeocoding, s2BandOf, discoverS2Files, bilinearOnto, toReflectance, s2Window, buildS2Stack } from "../src/lib/sentinel2Safe.js";

const MTD = (baseline, offsets) => `<?xml version="1.0" encoding="UTF-8"?>
<n1:Level-2A_User_Product xmlns:n1="https://psd-14.sentinel2.eo.esa.int/PSD/User_Product_Level-2A.xsd">
 <n1:General_Info><Product_Info><PROCESSING_BASELINE>${baseline}</PROCESSING_BASELINE></Product_Info>
 <Product_Image_Characteristics><QUANTIFICATION_VALUES_LIST>
  <BOA_QUANTIFICATION_VALUE unit="none">10000</BOA_QUANTIFICATION_VALUE><AOT_QUANTIFICATION_VALUE unit="none">1000.0</AOT_QUANTIFICATION_VALUE>
 </QUANTIFICATION_VALUES_LIST>
 ${offsets ? `<BOA_ADD_OFFSET_VALUES_LIST>${Array.from({ length: 13 }, (_, k) => `<BOA_ADD_OFFSET band_id="${k}">-1000</BOA_ADD_OFFSET>`).join("")}</BOA_ADD_OFFSET_VALUES_LIST>` : ""}
 </Product_Image_Characteristics></n1:General_Info>
</n1:Level-2A_User_Product>`;

const TL = `<?xml version="1.0"?><n1:Level-2A_Tile_ID xmlns:n1="x"><n1:Geometric_Info><Tile_Geocoding metadataLevel="Brief">
<HORIZONTAL_CS_NAME>WGS84 / UTM zone 10N</HORIZONTAL_CS_NAME><HORIZONTAL_CS_CODE>EPSG:32610</HORIZONTAL_CS_CODE>
<Size resolution="10"><NROWS>6</NROWS><NCOLS>6</NCOLS></Size><Size resolution="20"><NROWS>3</NROWS><NCOLS>3</NCOLS></Size><Size resolution="60"><NROWS>1</NROWS><NCOLS>1</NCOLS></Size>
<Geoposition resolution="10"><ULX>500000</ULX><ULY>6100060</ULY><XDIM>10</XDIM><YDIM>-10</YDIM></Geoposition>
<Geoposition resolution="20"><ULX>500000</ULX><ULY>6100060</ULY><XDIM>20</XDIM><YDIM>-20</YDIM></Geoposition>
<Geoposition resolution="60"><ULX>500000</ULX><ULY>6100060</ULY><XDIM>60</XDIM><YDIM>-60</YDIM></Geoposition>
</Tile_Geocoding></n1:Geometric_Info></n1:Level-2A_Tile_ID>`;

test("#4829 MTD_MSIL2A.xml: baseline, quantification and every band's offset (band_id 8 is B8A); none before baseline 04.00", () => {
  const m = parseS2Metadata(MTD("05.09", true));
  assert.equal(m.baseline, "05.09");
  assert.equal(m.quantification, 10000);
  assert.deepEqual(Object.keys(m.offsets).sort(), ["B1", "B10", "B11", "B12", "B2", "B3", "B4", "B5", "B6", "B7", "B8", "B8A", "B9"]);
  assert.equal(m.offsets.B8A, -1000);
  const old = parseS2Metadata(MTD("03.01", false));
  assert.equal(old.baseline, "03.01");
  assert.deepEqual(old.offsets, {});
  assert.equal(parseS2Metadata("<not xml").quantification, null);
});

test("#4829 MTD_TL.xml: the tile's EPSG and its grid at 10, 20 and 60 m", () => {
  const g = parseTileGeocoding(TL);
  assert.equal(g.epsg, 32610);
  assert.deepEqual(g.grids[10], { width: 6, height: 6, x0: 500000, y1: 6100060, res: 10 });
  assert.deepEqual(g.grids[20], { width: 3, height: 3, x0: 500000, y1: 6100060, res: 20 });
  assert.equal(parseTileGeocoding("<x/>"), null);
});

test("#4829 band names from L2A, L1C and loose files; the other products are not bands", () => {
  assert.deepEqual(s2BandOf("T10UDV_20230801T190919_B02_10m.jp2"), { band: "B2", res: 10 });
  assert.deepEqual(s2BandOf("T10UDV_20230801T190919_B8A_20m.jp2"), { band: "B8A", res: 20 });
  assert.deepEqual(s2BandOf("T10UDV_20230801T190919_B11.jp2"), { band: "B11", res: null });
  assert.deepEqual(s2BandOf("B04.tif"), { band: "B4", res: null });
  assert.deepEqual(s2BandOf("scene_b12_20m.TIF"), { band: "B12", res: 20 });
  for (const n of ["T10UDV_20230801T190919_TCI_10m.jp2", "T10UDV_20230801T190919_AOT_10m.jp2", "T10UDV_20230801T190919_SCL_20m.jp2", "T10UDV_20230801T190919_WVP_10m.jp2", "MTD_TL.xml", "B13.tif", "notes.txt"]) assert.equal(s2BandOf(n), null, n);
});

test("#4829 a .SAFE tree: each band at its finest resolution, the metadata files found", () => {
  const G = "S2B_MSIL2A_20230801T190919_N0509_R056_T10UDV_20230801T221047.SAFE/GRANULE/L2A_T10UDV_A033456_20230801T191513/IMG_DATA";
  const paths = [
    "S2B_MSIL2A_20230801T190919_N0509_R056_T10UDV_20230801T221047.SAFE/MTD_MSIL2A.xml",
    "S2B_MSIL2A_20230801T190919_N0509_R056_T10UDV_20230801T221047.SAFE/GRANULE/L2A_T10UDV_A033456_20230801T191513/MTD_TL.xml",
    `${G}/R10m/T10UDV_20230801T190919_B02_10m.jp2`, `${G}/R20m/T10UDV_20230801T190919_B02_20m.jp2`, `${G}/R60m/T10UDV_20230801T190919_B02_60m.jp2`,
    `${G}/R20m/T10UDV_20230801T190919_B11_20m.jp2`, `${G}/R60m/T10UDV_20230801T190919_B11_60m.jp2`,
    `${G}/R60m/T10UDV_20230801T190919_B01_60m.jp2`, `${G}/R10m/T10UDV_20230801T190919_TCI_10m.jp2`,
  ];
  const d = discoverS2Files(paths);
  assert.equal(d.bands.B2.res, 10);
  assert.match(d.bands.B2.path, /R10m\/.*_B02_10m\.jp2$/);
  assert.equal(d.bands.B11.res, 20);
  assert.equal(d.bands.B1.res, 60);
  assert.deepEqual(Object.keys(d.bands).sort(), ["B1", "B11", "B2"]);
  assert.match(d.product, /MTD_MSIL2A\.xml$/);
  assert.match(d.tile, /MTD_TL\.xml$/);
});

test("#4829 bilinear onto the 10 m grid: pixel centres, edges held, no-data (0) left out of the weights", () => {
  const src = { data: Uint16Array.from([100, 200, 300, 400]), width: 2, height: 2, x0: 0, y1: 40, res: 20 };
  const dst = { width: 4, height: 4, x0: 0, y1: 40, res: 10 };
  const out = bilinearOnto(src, dst);
  assert.deepEqual([...out.slice(0, 4)], [100, 125, 175, 200]);
  assert.deepEqual([...out.slice(4, 8)], [150, 175, 225, 250]);
  assert.deepEqual([...out.slice(12, 16)], [300, 325, 375, 400]);
  const hole = bilinearOnto({ ...src, data: Uint16Array.from([0, 200, 300, 400]) }, dst);
  assert.equal(hole[0], 0, "a no-data source pixel alone stays no data");
  assert.ok(Math.abs(hole[5] - (200 * 0.1875 + 300 * 0.1875 + 400 * 0.0625) / 0.4375) < 1e-3, "the weights of the pixels with data, renormalized");
});

test("#4829 reflectance: (DN + offset) / quantification, held at 1 DN like the plugin; DN 0 is no data", () => {
  const r = toReflectance(Uint16Array.from([0, 1000, 2000, 11000, 500]), -1000, 10000);
  assert.ok(Number.isNaN(r[0]));
  assert.ok(Math.abs(r[1] - 0.0001) < 1e-9 && Math.abs(r[4] - 0.0001) < 1e-9);
  assert.ok(Math.abs(r[2] - 0.1) < 1e-7 && Math.abs(r[3] - 1) < 1e-7);
  const pre = toReflectance(Uint16Array.from([2000]), 0, 10000);
  assert.ok(Math.abs(pre[0] - 0.2) < 1e-7);
});

test("#4829 the window: an area snapped outward to the coarsest band's grid, clipped to the tile", () => {
  const g = parseTileGeocoding(TL);
  assert.deepEqual(s2Window(g, [500012, 6100002, 500028, 6100018], 20), { width: 4, height: 2, x0: 500000, y1: 6100020, res: 10 });
  assert.deepEqual(s2Window(g, [499000, 6099000, 501000, 6101000], 60), { width: 6, height: 6, x0: 500000, y1: 6100060, res: 10 });
  assert.equal(s2Window(g, [600000, 6200000, 600100, 6200100], 20), null, "an area off the tile");
});

test("#4829 the stack: every band on the 10 m window, in reflectance, mapped by role", () => {
  const g = parseTileGeocoding(TL);
  const win = s2Window(g, null, 20);
  const b4 = { data: new Uint16Array(36).fill(3000), ...g.grids[10] };
  const b11 = { data: Uint16Array.from([2000, 2000, 2000, 2000, 0, 2000, 2000, 2000, 2000]), ...g.grids[20] };
  const s = buildS2Stack({ B4: b4, B11: b11 }, win, { offsets: { B4: -1000, B11: -1000 }, quantification: 10000 });
  assert.deepEqual(s.mapping, { B4: 1, B11: 2 });
  assert.equal(s.out.width, 6); assert.equal(s.out.height, 6); assert.equal(s.out.scaleX, 10);
  assert.ok(Math.abs(s.out.bands[0][0] - 0.2) < 1e-7);
  assert.ok(Math.abs(s.out.bands[1][0] - 0.1) < 1e-7);
  assert.ok(Math.abs(s.out.bands[1][2 * 6 + 2] - 0.1) < 1e-7, "a 20 m no-data pixel is filled from its neighbours with data, as GDAL's bilinear does");
  const lone = buildS2Stack({ B11: { ...b11, data: new Uint16Array(9) } }, win, { offsets: {}, quantification: 10000 });
  assert.ok(lone.out.bands[0].every(Number.isNaN), "no data anywhere stays no data");
});

// a JP2 container: signature, ftyp, an asoc box with the GML, then the codestream (made-up bytes standing in for one)
const box = (type, body) => { const b = new Uint8Array(8 + body.length); new DataView(b.buffer).setUint32(0, b.length); for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i); b.set(body, 8); return b; };
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let k = 0; for (const x of a) { o.set(x, k); k += x.length; } return o; };
const txt = (s) => new TextEncoder().encode(s);
const GML = (pos) => `<gml:FeatureCollection xmlns:gml="http://www.opengis.net/gml"><gml:featureMember><gml:FeatureCollection><gml:featureMember><gml:RectifiedGridCoverage dimension="2" gml:id="RGC0001"><gml:rectifiedGridDomain><gml:RectifiedGrid dimension="2"><gml:limits><gml:GridEnvelope><gml:low>0 0</gml:low><gml:high>5 5</gml:high></gml:GridEnvelope></gml:limits><gml:axisName>x</gml:axisName><gml:axisName>y</gml:axisName><gml:origin><gml:Point gml:id="P0001" srsName="urn:ogc:def:crs:EPSG::32610"><gml:pos>${pos}</gml:pos></gml:Point></gml:origin><gml:offsetVector srsName="urn:ogc:def:crs:EPSG::32610">10 0</gml:offsetVector><gml:offsetVector srsName="urn:ogc:def:crs:EPSG::32610">0 -10</gml:offsetVector></gml:RectifiedGrid></gml:rectifiedGridDomain></gml:RectifiedGridCoverage></gml:featureMember></gml:FeatureCollection></gml:featureMember></gml:FeatureCollection>`;
const JP2 = (pos) => cat(box("jP  ", Uint8Array.from([0x0d, 0x0a, 0x87, 0x0a])), box("ftyp", txt("jp2 \0\0\0\0jp2 ")), box("asoc", cat(box("lbl ", txt("gml.data")), box("asoc", cat(box("lbl ", txt("gml.root-instance")), box("xml ", txt(GML(pos))))))), box("jp2c", Uint8Array.from([0xff, 0x4f, 0xff, 0x51, 1, 2, 3, 0xff, 0xd9])));

test("#4829 a JP2 container: the codestream and the GML boxes; a bare codestream passes through", async () => {
  const { jp2Boxes, gmlGrid } = await import("../src/lib/sentinel2Safe.js");
  const b = jp2Boxes(JP2("500000 6100060"));
  assert.deepEqual([...b.codestream], [0xff, 0x4f, 0xff, 0x51, 1, 2, 3, 0xff, 0xd9]);
  assert.equal(b.xml.length, 1);
  assert.deepEqual(gmlGrid(b.xml[0]), { epsg: 32610, width: 6, height: 6, x0: 500000, y1: 6100060, res: 10 }, "Sentinel-2's origin on a 60 m corner: the corner");
  assert.deepEqual(gmlGrid(GML("500005 6100055")), { epsg: 32610, width: 6, height: 6, x0: 500000, y1: 6100060, res: 10 }, "an origin half a pixel in: the first pixel's centre (the GMLJP2 rule)");
  const raw = Uint8Array.from([0xff, 0x4f, 0xff, 0x51, 9]);
  assert.equal(jp2Boxes(raw).codestream, raw);
  assert.equal(jp2Boxes(Uint8Array.from([1, 2, 3])).codestream, null);
  assert.equal(gmlGrid("<x/>"), null);
});

test("#4829 a dropped Sentinel-2 band (.jp2) is pointed to Spectral index, not refused; any other JPEG 2000 still is", async () => {
  const { unreadableFormatAdvice } = await import("../src/lib/unreadableFormats.js");
  for (const n of ["T10UDV_20230801T190919_B04_10m.jp2", "T10UDV_20230801T190919_B8A_20m.jp2", "T10UDV_20230801T190919_B11.jp2"]) {
    const a = unreadableFormatAdvice(n);
    assert.match(a, /Spectral index/, n);
    assert.doesNotMatch(a, /cannot read/, n);
  }
  for (const n of ["ortho_2019.jp2", "T10UDV_20230801T190919_TCI_10m.jp2", "b.jp2"]) assert.match(unreadableFormatAdvice(n), /convert it to a GeoTIFF first/, n);
});
