// TASKS.csv #5738 — the grade x thickness plan grid's GeoTIFF wrote the project's placeholder EPSG when no CRS had been chosen, and left a tied
// local grid's numbers untied. It goes through exportCrs like the other grids. Made-up holes only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fromArrayBuffer } from "geotiff";
import { planGridTiff } from "../src/lib/planGridExport.js";
import { planGrid } from "../src/lib/accumulation.js";

const pts = [{ x: 0, y: 0, gt: 5, thicknessM: 2 }, { x: 100, y: 0, gt: 9, thicknessM: 3 }, { x: 50, y: 80, gt: 7, thicknessM: 2.5 }];
const grid = planGrid(pts, { cell: 20, radius: 90, pad: 40 });
const read = async (buf) => { const img = await (await fromArrayBuffer(buf)).getImage(); return { epsg: img.getGeoKeys()?.ProjectedCSTypeGeoKey, origin: img.getOrigin() }; };

// what the app does when asked for a CRS and the person puts it off
function putOff() {
  const asked = [];
  globalThis.window = new EventTarget();
  window.addEventListener("geostrix-request-project-crs", (e) => { asked.push(e.detail.reason); e.detail.resolve(null); });
  return asked;
}

test("#5738 a project with its CRS: written in it, where the grid is", async () => {
  const out = await planGridTiff(grid, { epsg: 28351, crsSet: true });
  const t = await read(out.buf);
  assert.equal(t.epsg, 28351);
  assert.ok(Math.abs(t.origin[0] - (out.g.x0 - out.g.dx / 2)) < 1e-6);
  assert.equal(out.tie, null);
});

test("#5738 no CRS chosen: asked, and nothing is written if it is put off (never the placeholder 3156)", async () => {
  const asked = putOff();
  assert.equal(await planGridTiff(grid, { epsg: 3156, crsSet: false }), null);
  assert.equal(asked.length, 1);
});

test("#5738 a tied local grid: moved onto the tie's CRS", async () => {
  const tie = { epsg: 28351, a: 1, b: 0, tx: 400000, ty: 6500000, rotationDeg: 0, scale: 1 };
  const out = await planGridTiff(grid, { epsg: 3156, crsSet: false, localGrid: { name: "Mine", tie } });
  const t = await read(out.buf);
  assert.equal(t.epsg, 28351);
  assert.ok(t.origin[0] > 399000 && t.origin[1] > 6499000, `moved: ${t.origin}`);
  assert.equal(out.tie, tie);
});

test("#5738 the dialog's button uses it and says the tie", () => {
  const m = readFileSync(new URL("../src/components/GradeThicknessModal.jsx", import.meta.url), "utf8");
  assert.match(m, /await planGridTiff\(grid, project\)/);
  assert.match(m, /tiedExportNote\(out\.tie\)/);
  assert.doesNotMatch(m, /epsg: project\?\.epsg/);
});
