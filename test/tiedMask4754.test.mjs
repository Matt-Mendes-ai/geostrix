// TASKS.csv #4754 — a terrain written through a local grid's tie is resampled onto a new grid (another size, turned to the tie CRS's north),
// but kept the source's no-data mask as it was, so its bits marked the new grid's nodes by the source's numbering: the gap moved and real
// ground was written as no-data. The mask now goes through the same node map as the elevations. Synthetic grids and ties.
import test from "node:test";
import assert from "node:assert/strict";
import { tieFromOrigin } from "../src/lib/localGridTie.js";
import { terrainToWorld, gridMapToWorld } from "../src/lib/tiedExport.js";
import { bytesToB64, b64ToBytes } from "../src/lib/base64.js";

const W = 20, H = 10, bbox = [1000, 2000, 1190, 2090]; // 10 m nodes
const gap = (i) => { const c = i % W, r = Math.floor(i / W); return c < 4 && r < 3; }; // a no-data block in the north-west corner
const bits = new Uint8Array(Math.ceil((W * H) / 8));
for (let i = 0; i < W * H; i++) if (gap(i)) bits[i >> 3] |= 1 << (i & 7);
const elevations = Array.from({ length: W * H }, (_, i) => (gap(i) ? 555 : 300 + (i % W) + 0.5 * Math.floor(i / W))); // 555: the fill
const on = (b, i) => !!b && (b[i >> 3] & (1 << (i & 7))) !== 0;
const asBytes = (m) => (m == null ? null : m instanceof Uint8Array ? m : b64ToBytes(String(m)));

for (const rotationDeg of [0, 12, 90]) {
  const tie = tieFromOrigin({ lx: 1000, ly: 2000, wx: 500000, wy: 6100000, rotationDeg, scale: 1, epsg: 32609 });
  for (const form of ["base64", "bytes"]) {
    test(`a terrain's no-data nodes stay its no-data nodes through a tie turned ${rotationDeg} degrees (mask as ${form})`, () => {
      const t = { name: "DEM", bbox, gridW: W, gridH: H, elevations, noDataMask: form === "base64" ? bytesToB64(bits) : bits };
      const out = terrainToWorld(t, tie);
      const m = gridMapToWorld({ nx: W, ny: H, x0: bbox[0], yTop: bbox[3], dx: 10, dy: 10 }, tie);
      const ob = asBytes(out.noDataMask);
      let gapNodes = 0, ground = 0;
      for (let k = 0; k < out.gridW * out.gridH; k++) {
        const s = m.src[k], wasGap = s >= 0 && gap(s);
        assert.equal(on(ob, k), wasGap, `node ${k} (source ${s})`);
        if (wasGap) gapNodes++;
        else if (s >= 0) { ground++; assert.equal(out.elevations[k], elevations[s]); }
      }
      assert.ok(gapNodes > 0 && ground > gapNodes, `${gapNodes} gap / ${ground} ground nodes`);
      assert.equal(typeof out.noDataMask === "string", form === "base64", "the mask keeps its form");
      assert.ok(Math.abs(out.elevations.filter((v, k) => Number.isFinite(v) && !on(ob, k) && v === 555).length) === 0, "the fill value is never written as ground");
    });
  }
}

test("a terrain with no mask gets none; without a tie the terrain is unchanged", () => {
  const tie = tieFromOrigin({ lx: 1000, ly: 2000, wx: 500000, wy: 6100000, rotationDeg: 30, scale: 1, epsg: 32609 });
  assert.equal(terrainToWorld({ bbox, gridW: W, gridH: H, elevations }, tie).noDataMask ?? null, null);
  const t = { bbox, gridW: W, gridH: H, elevations, noDataMask: bytesToB64(bits) };
  assert.equal(terrainToWorld(t, null), t);
});
