// TASKS.csv #4794 — a 2D GeoPackage geometry was read with a height of 0, which replaced the table's own z / elevation column
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { blob, withBlobs } from "./helpers/gpkgRaw.mjs";
register("./helpers/viteUrlLoader.mjs", import.meta.url);
const { buildGeoPackage, parseGeoPackage, gpkgFeaturesToRows } = await import("../src/lib/gpkg.js");

// one row with the given attributes and geometry, written and read back
async function row(attributes, type, coords) {
  const made = await buildGeoPackage([{ name: "t", features: [{ geometry: [[0, 0, 0]], attributes }], geomType: "point", epsg: 26910 }]);
  const { layers } = await parseGeoPackage(await withBlobs(made, "t", [blob(type, coords)]));
  return { ...gpkgFeaturesToRows(layers[0]), layer: layers[0] };
}

test("#4794 a geometry with no height leaves the table's z: XY, XYM, and a Z of 0", async () => {
  for (const [type, coords] of [[1, [1, 2]], [2001, [1, 2, 9]], [1001, [1, 2, 0]], [3001, [1, 2, 0, 9]]]) {
    const r = await row({ z: 742 }, type, coords);
    assert.deepEqual([r.rows[0].x, r.rows[0].y, r.rows[0].z], [1, 2, 742], `WKB ${type}`);
  }
});

test("#4794 a 2D geometry is read with no third ordinate", async () => {
  assert.equal((await row({ z: 742 }, 1, [1, 2])).layer.features[0].geometry[0].length, 2);
});

test("#4794 a geometry's own height wins, and a different table z is kept beside it", async () => {
  for (const [type, coords] of [[1001, [1, 2, 500]], [3001, [1, 2, 500, 9]]]) {
    const r = await row({ z: 742 }, type, coords);
    assert.deepEqual([r.rows[0].z, r.rows[0].z_table], [500, 742], `WKB ${type}`);
    assert.ok(r.headers.includes("z_table"));
  }
  assert.ok(!(await row({ z: 500 }, 1001, [1, 2, 500])).headers.includes("z_table"), "no conflict, no extra column");
});

test("#4794 a 2D line keeps the table's z and invents none for its far end", async () => {
  const r = await row({ z: 811 }, 2, [[1, 2], [3, 4]]);
  assert.deepEqual([r.rows[0].z, r.rows[0].x2, r.rows[0].y2], [811, 3, 4]);
  assert.ok(!("z2" in r.rows[0]));
  const own = await row({ z: 811, z2: 790 }, 2, [[1, 2], [3, 4]]);
  assert.deepEqual([own.rows[0].z, own.rows[0].z2], [811, 790]);
  assert.equal((await row({ z2: 790 }, 2, [[1, 2], [3, 4]])).rows[0].z2, 790);
});

test("#4794 a height column under another name is not shadowed by a z of 0", async () => {
  for (const name of ["elevation", "RL", "Elev", "Z"]) {
    const r = await row({ [name]: 742 }, 1, [1, 2]);
    assert.ok(!r.headers.includes("z"), name);
    assert.equal(r.rows[0][name], 742);
  }
});

test("#4794 with no height anywhere the z column is 0, as for a 2D shapefile", async () => {
  assert.equal((await row({ name: "a" }, 1, [1, 2])).rows[0].z, 0);
});
