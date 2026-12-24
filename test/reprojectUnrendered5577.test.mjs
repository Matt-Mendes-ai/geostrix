// TASKS.csv #5577 — a reprojection reads the rendered fields and applies over them: a write still waiting to render (a run's result landing in the same
// moment) was lost, as at a tab switch before #5476. Forced here at both points: before the fields are read, and after the last await (the raster warp).
import test from "node:test";
import assert from "node:assert/strict";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";

// the warp: a stand-in that does what the test says while "the pictures are being moved"
const stubWarp = { name: "stub-warp", setup(b) {
  b.onResolve({ filter: /rasterImagesReproject\.js$/ }, () => ({ path: "warp", namespace: "warp" }));
  b.onLoad({ filter: /.*/, namespace: "warp" }, () => ({ loader: "js", contents: "export async function reprojectRasterImages(rs) { globalThis.__inWarp?.(); return rs; }" }));
} };
const B = await buildStore("", { plugins: [stubWarp] });

const line = (name) => ({ name, polylines: [[{ x: 500000, y: 6100000 }, { x: 500010, y: 6100010 }]] });
const names = (list) => (list || []).map((x) => x.name);
async function project({ raster = false } = {}) {
  globalThis.__inWarp = null;
  const v = await mount(B);
  v.s.setEpsg(32610);
  v.s.setCollars([{ hole_id: "A-1", x: 500000, y: 6100000, z: 320 }]);
  if (raster) v.s.addRaster({ id: "R", name: "R", dataUrl: "data:image/png;base64,AAAA", bbox: [499900, 6099900, 500100, 6100100], width: 2, height: 2 });
  await wait(200);
  return v;
}
const MOVES = {
  "the whole project": (s) => s.reprojectProjectTo(32611),
  "one object": (s) => s.reprojectObjectTo({ kind: "drillholes" }, 32611),
};

for (const [what, move] of Object.entries(MOVES)) {
  test(`${what}: a write not yet rendered when the move starts is kept`, async () => {
    const v = await project();
    const x = v.s.collars[0].x;
    v.s.addBoundary(line("just written")); // no render between
    await move(v.s);
    await until(() => v.s.collars[0].x !== x, "the move");
    await wait(100);
    assert.deepEqual(names(v.s.boundaries), ["just written"]);
  });
}

const WARPED = {
  "the whole project": (s) => s.reprojectProjectTo(32611),
  "one raster": (s) => s.reprojectObjectTo({ kind: "rasters", id: s.rasters[0].id }, 32611),
};
for (const [what, move] of Object.entries(WARPED)) {
  test(`${what}: a write not yet rendered when the move is applied is not overwritten`, async () => {
    const v = await project({ raster: true });
    // written as the warp ends, to a field the move writes: the move is refused and the write stays
    globalThis.__inWarp = () => { globalThis.__inWarp = null; v.s.addRaster({ id: "late", name: "late", dataUrl: "", bbox: [0, 0, 1, 1], width: 1, height: 1 }); };
    await assert.rejects(() => move(v.s), /changed meanwhile/);
    await wait(100);
    assert.deepEqual(names(v.s.rasters), ["R", "late"]);
    assert.equal(v.s.project.epsg, 32610);
  });
}
