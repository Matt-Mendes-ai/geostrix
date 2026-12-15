// TASKS.csv #4992 (audit 32, GS-339) — the latest-clear-scene fetch took a scene with no scene classification, or one whose classification
// had no valid pixel over the area, as 0 % cloud: the newest scene was kept at once and the next one (measured 5 %) never read. Cloud is
// now unknown (null) unless at least half of the area is classified; an unknown scene is never accepted as clear, the next candidates are
// read, a measured scene is preferred, and the note says when the cloud is unknown. Made-up classifications.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { sclCover, pickClearScene } from "../src/lib/imageryFetch.js";

const scl = (codes) => Uint8Array.from(codes);

test("the classification counts: measured, empty, sparse", () => {
  const c = sclCover(scl([4, 4, 8, 3, 5, 5, 5, 5, 4, 4]), 10);
  assert.equal(c.cloud, 0.1); assert.equal(c.shadow, 0.1); assert.equal(c.valid, 1);
  const empty = sclCover(scl(new Array(10).fill(0)), 10);
  assert.equal(empty.cloud, null); assert.equal(empty.shadow, null); assert.equal(empty.valid, 0);
  const sparse = sclCover(scl([4, 4, 0, 0, 0, 0, 0, 0, 0, 0]), 10); // 20 % classified
  assert.equal(sparse.cloud, null);
  const half = sclCover(scl([4, 9, 4, 4, 4, 0, 0, 0, 0, 0]), 10);
  assert.equal(half.cloud, 0.2);
});

const scenes = [{ date: "2026-08-20" }, { date: "2026-08-10" }, { date: "2026-07-30" }];
const reader = (covers) => { const read = []; return { read, fetchOne: async (s) => { read.push(s.date); return { masked: covers[s.date] }; } }; };

for (const [why, first] of [["no classification", null], ["no valid pixel", { cover: { cloud: null, shadow: null, valid: 0 } }]]) {
  test(`${why} on the newest scene: the next scene is read and the measured one kept`, async () => {
    const r = reader({ "2026-08-20": first, "2026-08-10": { cover: { cloud: 0.05, shadow: 0, valid: 1 } } });
    const got = await pickClearScene(scenes, r.fetchOne, { tries: 3, maxAreaCloud: 0.1 });
    assert.deepEqual(r.read, ["2026-08-20", "2026-08-10"]);
    assert.equal(got.scene.date, "2026-08-10");
    assert.equal(got.bad, 0.05);
    assert.deepEqual(got.tried.map((t) => t.bad), [null, 0.05]);
  });
}

test("a measured cloudy first scene still triggers the second read (unchanged)", async () => {
  const r = reader({ "2026-08-20": { cover: { cloud: 0.3, shadow: 0, valid: 1 } }, "2026-08-10": { cover: { cloud: 0.05, shadow: 0, valid: 1 } } });
  const got = await pickClearScene(scenes, r.fetchOne, { tries: 3, maxAreaCloud: 0.1 });
  assert.equal(got.scene.date, "2026-08-10");
});

test("a measured cloudy scene is preferred to an unknown one; all unknown keeps the newest, with no figure", async () => {
  const a = reader({ "2026-08-20": null, "2026-08-10": { cover: { cloud: 0.4, shadow: 0, valid: 1 } }, "2026-07-30": null });
  assert.equal((await pickClearScene(scenes, a.fetchOne, { tries: 3 })).scene.date, "2026-08-10");
  const b = reader({});
  const got = await pickClearScene(scenes, b.fetchOne, { tries: 3 });
  assert.equal(got.scene.date, "2026-08-20");
  assert.equal(got.bad, null);
  assert.equal(b.read.length, 3);
});

test("the fetch and the import use them, and an unknown cloud is never shown as clear", () => {
  const f = fs.readFileSync(new URL("../src/lib/imageryFetch.js", import.meta.url), "utf8");
  assert.match(f, /await pickClearScene\(candidates,/);
  assert.match(f, /masked = \{ cover: sclCover\(scl, n\) \}/);
  assert.doesNotMatch(f, /r\.masked\?\.cover \|\| \{ cloud: 0, shadow: 0 \}/);
  const m = fs.readFileSync(new URL("../src/modules/RasterModule.jsx", import.meta.url), "utf8");
  assert.match(m, /Number\.isFinite\(r\.areaCloud\) && r\.areaCloud <= 0\.1/);
});
