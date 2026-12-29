// TASKS.csv #5304 — on a project kept on a mine grid: web layers and magnetic inversion say why they do not work there, and a block model's files are written in the
// grid's own numbers and say which grid that is (they asked for a CRS, whose answer would have ended the grid). SYNTHETIC data.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { tieFromOrigin } from "../src/lib/localGridTie.js";
import { needsCrsText } from "../src/lib/needsCrs.js";
import { gridFrameText } from "../src/lib/projectTarget.js";
import { stampLines } from "../src/lib/provenance.js";
import { buildModelExportZip } from "../src/lib/modelExport.js";
import { readZipEntries } from "../src/lib/shapefile.js";
import { fromArrayBuffer } from "geotiff";

const tie = tieFromOrigin({ lx: 10000, ly: 20000, wx: 648000, wy: 5349000, rotationDeg: 24.3, scale: 1, epsg: 26917 });
const onGrid = (more) => ({ crsSet: false, epsg: 26917, localGrid: { name: "Main", tie, ...more } });

test("the sentence names the CRS to use; a project in a CRS, on a grid with no tie or with nothing chosen gets none", () => {
  assert.equal(needsCrsText(onGrid()), "This needs the project in NAD83 / UTM zone 17N, not on a mine grid.");
  for (const p of [{ crsSet: true, epsg: 26917, mineGrid: { name: "Main", tie } }, onGrid({ tie: null }), { crsSet: false, epsg: 3156 }, null]) assert.equal(needsCrsText(p), null);
});

test("web layers, Macrostrat, IGRF and a magnetic run say it in place of asking for a CRS", () => {
  const src = (f) => fs.readFileSync(`src/${f}.jsx`, "utf8"), g = src("modules/GeophysicsModule"), w = src("components/MapLayersPane"), i = src("components/InversionPanel");
  assert.match(g, /<WebLayersPane [^\n]* no=\{webLayersNo\}/); assert.match(g, /if \(webLayersNo\) return;[^\n]*\n\s*if \(project\?\.crsSet === false\)/);
  const pane = w.slice(w.indexOf("export function WebLayersPane")); assert.equal(pane.split("disabled={!!no}").length, 3, "both buttons"); assert.match(pane, /\{no && <div id="web-layers-no"/);
  assert.match(i, /if \(method === "mag" && noCrs\) return \{ problems: \[noCrs\] \};/); assert.match(i, /\{igrfNo && <div className="cp-warn">\{igrfNo\}<\/div>\}/);
});

test("a block model's package, CSV stamp and VTK title name the grid; the slices carry no CRS code", async () => {
  const frame = gridFrameText(onGrid({ rlOffset: 1000 }));
  assert.equal(frame, 'local grid "Main", no EPSG code (tied to EPSG:26917); heights are elevations, grid RL = elevation + 1000 m');
  assert.equal(gridFrameText({ localGrid: {} }), "local grid, no EPSG code");
  assert.ok(stampLines({ tool: "T", epsg: frame }).includes(`Project CRS: ${frame}`)); assert.ok(stampLines({ tool: "T", epsg: 26917 }).includes("Project CRS: EPSG:26917"));
  const cells = [0, 1, 2, 3].map((n) => ({ x: 10010 + 20 * (n % 2), y: 20010 + 20 * (n >> 1), z: 200, dx: 20, dy: 20, dz: 4, value: n })), m = { name: "Fe", source: "estimate-idw2", cells, params: {} };
  for (const [f, says, code] of [[frame, `CRS: ${frame} (all coordinates`, 32767], [26917, "CRS: EPSG:26917 (all coordinates", 26917]]) {
    const r = await buildModelExportZip(m, f), z = await readZipEntries(r.zip, /provenance\.txt$|\.tif$/), of = (re) => z[Object.keys(z).find((k) => re.test(k))];
    assert.ok(new TextDecoder().decode(of(/txt$/)).includes(says));
    const tif = of(/tif$/), img = await (await fromArrayBuffer(tif.buffer.slice(tif.byteOffset, tif.byteOffset + tif.byteLength))).getImage();
    assert.equal(img.getGeoKeys().ProjectedCSTypeGeoKey, code); assert.deepEqual(img.getOrigin().slice(0, 2), [10000, 20040]);
  }
  const src = (f) => fs.readFileSync(`src/components/${f}`, "utf8");
  assert.match(src("blockModelActions.js"), /modelFrame = async \(project\) => \(onLocalGrid\(project\) \? gridFrameText\(project\) : ensureExportCrs\(project\)\)/);
  assert.match(src("blockModelActions.js"), /const epsg = await modelFrame\(project\); if \(!epsg\) return;/); assert.match(src("BlockModelOne.jsx"), /getEpsg=\{\(\) => modelFrame\(project\)\}/);
});
