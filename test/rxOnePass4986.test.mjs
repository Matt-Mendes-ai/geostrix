// TASKS.csv #4986 (audit 32, GS-333) — the RX and matched-filter maps fit their background (mean, covariance) on the pixels they are given,
// and the import gave them the picture's sample and then the grid's: in a 4,096 x 1 ten-band cube repeating 1, 9, 2, 8 the first pixel
// scored 0.9995 on the picture and 1.2797 in the grid. Since #4985 the band function runs once, on the grid's read: the grid holds the
// scores of one background, the same as the maps computed on the whole cube. Made-up cube.
import test from "node:test";
import assert from "node:assert/strict";
import { multibandTiff, stubCanvas } from "./helpers/multibandTiff.mjs";
stubCanvas();
const { parseGeoTIFF } = await import("../src/lib/raster.js");
const { matchMap } = await import("../src/lib/spectralMatch.js");
const { b64ToF32 } = await import("../src/lib/inversion.js");
const values = (r) => Array.from(typeof r.grid.values === "string" ? b64ToF32(r.grid.values) : r.grid.values);

const n = 4096;
const cube = Array.from({ length: 10 }, (_, b) => Float32Array.from({ length: n }, (_, i) => [1, 9, 2, 8][i % 4] + 0.01 * b * ((i * 7 + b) % 5)));

for (const [kind, ref] of [["rx", null], ["mf", Array.from({ length: 10 }, (_, b) => 9 + 0.02 * b)]]) {
  test(`${kind}: one background, fitted once, on every pixel`, async () => {
    const sizes = [];
    const r = await parseGeoTIFF(multibandTiff(cube, n, 1), { bandFn: (bands, isNoData) => { sizes.push(bands[0].length); return matchMap(bands, kind, ref, { isNoData }).map; } });
    assert.deepEqual(sizes, [n]);
    const whole = matchMap(cube, kind, ref).map;
    const g = values(r), per = n / g.length; // the kept grid averages `per` pixels a cell
    for (const c of [0, 1, Math.floor(g.length / 2), g.length - 1]) {
      let s = 0; for (let k = 0; k < per; k++) s += whole[c * per + k];
      assert.ok(Math.abs(g[c] - s / per) < 1e-4 * Math.max(1, Math.abs(s / per)), `cell ${c}: ${g[c]} vs ${s / per}`);
    }
  });
}
