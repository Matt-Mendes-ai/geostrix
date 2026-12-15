// TASKS.csv #4990 (audit 32, GS-337) — the ASTER thermal treatment took the 3 x 3 mean BEFORE leaving out the pixels colder than 0 °C: in
// five 9 x 9 bands of radiance 10 with the centre of band 13 at 1, the mean raised that pixel to 9 (about 295 K) and the mask reported no
// cold pixel, while with smoothing off it was left out. The cold mask is now taken on the destriped bands, before the mean: a cold pixel
// stays blank, and no warm pixel's mean takes a cold value in. Made-up radiances.
import test from "node:test";
import assert from "node:assert/strict";
import { treatTirBands, brightnessTemperature, COLD_K } from "../src/lib/tirDestripe.js";

const W = 9, H = 9;
const stack = (set) => Array.from({ length: 5 }, (_, b) => { const a = new Float32Array(W * H).fill(10); if (b === 3) set(a); return a; });

test("an isolated cold pixel is left out with the default smoothing, as with smoothing off", () => {
  assert.ok(brightnessTemperature(1) < COLD_K && brightnessTemperature(10) > COLD_K);
  for (const smooth of [true, false]) {
    const t = treatTirBands(stack((a) => { a[4 * W + 4] = 1; }), W, H, { smooth });
    assert.equal(t.cold, 1, `smooth ${smooth}`);
    for (const b of t.bands) assert.ok(Number.isNaN(b[4 * W + 4]), `smooth ${smooth}: the cold pixel is blank`);
  }
});

test("a cold block stays blank and its warm neighbours keep warm means", () => {
  const block = []; for (let y = 3; y <= 5; y++) for (let x = 3; x <= 5; x++) block.push(y * W + x);
  const t = treatTirBands(stack((a) => { for (const i of block) a[i] = 1; }), W, H, { smooth: true });
  assert.equal(t.cold, 9);
  for (const i of block) assert.ok(Number.isNaN(t.bands[3][i]));
  for (let i = 0; i < W * H; i++) {
    if (block.includes(i)) continue;
    const v = t.bands[3][i];
    if (Number.isFinite(v)) assert.ok(Math.abs(v - 10) < 1e-3, `pixel ${i}: ${v} took a cold value in`);
  }
  // a pixel next to the block keeps a value when six or more of its neighbours are warm
  assert.ok(Number.isFinite(t.bands[3][2 * W + 4]));
});

test("no cold pixel: nothing is left out and the count of valid pixels is the whole window", () => {
  const t = treatTirBands(stack(() => {}), W, H, { smooth: true });
  assert.equal(t.cold, 0);
  assert.equal(t.valid, W * H);
});
