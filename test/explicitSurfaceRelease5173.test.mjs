// TASKS.csv #5173 (audit GS-508) — the explicit surface worker kept the last terrain grid and fault mesh for ever: a later fit with neither input
// only stopped using them and sent no release, so a large terrain stayed on both sides. A fit without them now clears them (both sides), and
// releaseExplicitSurface() clears everything and settles what is waiting; the original inputs are sent again when a fit needs them.
import test from "node:test";
import assert from "node:assert/strict";

const posts = [];
globalThis.Worker = class { constructor() { this.onmessage = null; this.onerror = null; } postMessage(m) { posts.push(m); if (m.id) setTimeout(() => this.onmessage?.({ data: { id: m.id, res: { ok: m.id } } }), 0); } terminate() {} };
const { fitExplicitSurfaceAsync, releaseExplicitSurface } = await import("../src/lib/explicitSurfaceClient.js");

const pts = [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }];
const terrain = { bbox: [0, 0, 1, 1], gridW: 2, gridH: 2, elevations: new Float32Array(4) };
const trim = { key: "f1", side: 1, mesh: () => ({ positions: new Float32Array(9) }) };
const kinds = () => posts.map((m) => m.type || "fit");

test("#5173 a fit without terrain or fault clears both, and the same inputs are sent again later", async () => {
  await fitExplicitSurfaceAsync(pts, {}, terrain, trim);
  assert.ok(kinds().includes("terrain") && kinds().includes("fault"));
  posts.length = 0;
  await fitExplicitSurfaceAsync(pts, {}, null, null);
  const clear = posts.filter((m) => m.type);
  assert.deepEqual(clear.map((m) => [m.type, m.terrain ?? m.mesh ?? null]).sort(), [["fault", null], ["terrain", null]]);
  posts.length = 0;
  await fitExplicitSurfaceAsync(pts, {}, null, null);
  assert.deepEqual(kinds(), ["fit"], "nothing more to clear");
  posts.length = 0;
  await fitExplicitSurfaceAsync(pts, {}, terrain, trim);
  assert.deepEqual(kinds().sort(), ["fault", "fit", "terrain"], "the original inputs are sent again");
});

test("#5173 releasing clears both sides and settles a waiting fit", async () => {
  posts.length = 0;
  const waiting = fitExplicitSurfaceAsync(pts, {}, null, null);
  releaseExplicitSurface();
  assert.equal(await waiting, null, "settled, not left waiting");
  assert.ok(posts.some((m) => m.type === "release"));
  posts.length = 0;
  await fitExplicitSurfaceAsync(pts, {}, terrain, trim);
  assert.deepEqual(kinds().sort(), ["fault", "fit", "terrain"]);
});
