// TASKS.csv #5751 — in a project in feet the .glb's axis text said metres and the picture GeoTIFF's note gave its pixel in m. Made-up data only.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { register } from "node:module";
register("./helpers/viteUrlLoader.mjs", import.meta.url);
const { setUnitsProject } = await import("../src/lib/metreUnits.js");
const { installEpsgRegistry } = await import("../src/lib/crsDefs.js");
const { pictureExportNote } = await import("../src/lib/gridExport.js");
const { exportSurfaceGLTF } = await import("../src/lib/meshExport.js");
const THREE = await import("three");

installEpsgRegistry(JSON.parse(fs.readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
after(() => setUnitsProject(null));
globalThis.FileReader ??= class {
  readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onload?.({ target: this }); this.onloadend?.({ target: this }); }); }
};

const picture = () => pictureExportNote({ name: "Chg_100", bbox: [0, 0, 400, 300] }, 4, 3, 2285);
async function axes() {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 100, 0, 0, 100, 0, -100]), 3));
  g.setIndex([0, 1, 2]);
  const u8 = new Uint8Array(await exportSurfaceGLTF("Top", g, { x: 1200000, y: 640000, z: 1000 }));
  const n = new DataView(u8.buffer).getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(u8.slice(20, 20 + n))).nodes[0].extras.axes;
}

test("#5751 feet project: the picture note and the .glb say feet across and metres up", async () => {
  setUnitsProject({ crsSet: true, epsg: 2285 });
  assert.match(picture(), / 100 ft per pixel, in EPSG:2285\./);
  assert.match(await axes(), /z = -northing \(easting and northing in US survey feet, elevations in metres\)$/);
});

test("#5751 a metric project reads as before", async () => {
  setUnitsProject({ crsSet: true, epsg: 26910 });
  assert.match(picture(), / 100 m per pixel/);
  assert.match(await axes(), /z = -northing \(metres\)$/);
});
