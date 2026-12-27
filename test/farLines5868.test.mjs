// TASKS.csv #5868 — a finished interpretation line was gone from the 3D view over the Blake River gravity grid: it was painted 6 m wide into a picture tens of kilometres
// across, and the picture's smaller sizes (what a far view shows) averaged it away. Line and point layers now paint each smaller size themselves, lines as wide as on the Maps plan.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { drawMapLayer, mapMipCanvases, mapDrapeBox } from "../src/lib/mapLayers.js";
import { DEFAULT_LINE_PX } from "../src/lib/lineWidth.js";
import { syncMapLayers } from "../src/lib/viewer/sceneBuilders.js";

// a canvas that writes down the width of each stroke, the radius of each dot and the vertices drawn
const canvas = (width = 1, height = 1) => {
  const c = { width, height, strokes: [], dots: [], vertices: 0 };
  const ctx = { set lineWidth(v) { ctx.lw = v; }, clearRect() {}, beginPath() {}, moveTo() { c.vertices++; }, lineTo() { c.vertices++; }, closePath() {}, fill() {}, stroke() { c.strokes.push(ctx.lw); }, arc(x, y, r) { c.dots.push(r); } };
  c.getContext = () => ctx;
  return c;
};
globalThis.document = { createElement: () => canvas() };

const X = 638000, Y = 5341000;
const layer = (geomType, part, more = {}) => ({ id: "L", interpretation: true, geomType, styleField: null, color: "#e03131", lineWidthM: 6, opacity: 1, drapeMode: "terrain", elevation: 300, features: [{ attributes: {}, parts: [part] }],
  bbox: [Math.min(...part.map((p) => p[0])), Math.min(...part.map((p) => p[1])), Math.max(...part.map((p) => p[0])), Math.max(...part.map((p) => p[1]))], ...more });
const bent = [[X - 15000, Y + 4000], [X, Y], [X + 15000, Y + 3000]];
const draped = (l) => {
  const group = new THREE.Group(), cache = {};
  syncMapLayers(group, cache, [l], { origin: { x: X, y: Y, z: 300 }, terrain: null, renderer: null });
  return cache.L;
};

test("a line is as wide as on the Maps plan in every smaller size of its picture, down to one pixel", () => {
  const mips = draped(layer("polyline", bent)).material.map.mipmaps;
  assert.ok(mips.length > 1, "the layer gives its own smaller sizes");
  assert.equal(mips[0].width, 4096);
  for (let i = 1; i < mips.length; i++) {
    assert.deepEqual([mips[i].width, mips[i].height], [Math.max(1, mips[i - 1].width >> 1), Math.max(1, mips[i - 1].height >> 1)]);
    assert.ok(mips[i].strokes.length && mips[i].strokes.every((w) => w === DEFAULT_LINE_PX || (w === 1 && mips[i].width < 128)), `size ${i}: ${mips[i].strokes}`);
  }
  assert.deepEqual([mips.at(-1).width, mips.at(-1).height], [1, 1]);
});

test("the full size, seen from near, is as before", () => {
  const mips = draped(layer("polyline", bent)).material.map.mipmaps;
  assert.deepEqual(mips[0].strokes, [1]); // 6 m at 7.3 m a pixel: the one-pixel floor, not two
  const near = draped(layer("polyline", [[X, Y], [X + 900, Y + 500]])).material.map.mipmaps[0];
  assert.ok(near.strokes[0] > 3.9 && near.strokes[0] <= 4, String(near.strokes[0]));
});

test("a line running due east or due north has room in its picture for the wider line", () => {
  for (const part of [[[X - 15000, Y], [X + 15000, Y]], [[X, Y - 15000], [X, Y + 15000]]]) {
    const b = mapDrapeBox(layer("polyline", part)), thin = Math.min(b[2] - b[0], b[3] - b[1]), long = Math.max(b[2] - b[0], b[3] - b[1]);
    assert.ok(thin >= 1200 - 1e-6 && long < 30040, `${thin} ${long}`);
    assert.ok(Math.abs((b[0] + b[2]) / 2 - (part[0][0] + part[1][0]) / 2) < 1e-6, "still centred on the line");
  }
  const l = layer("polyline", bent), pad = 30000 / 2000 + 1; // a layer that is not thin: the box it always had
  assert.deepEqual(mapDrapeBox(l), [l.bbox[0] - pad, l.bbox[1] - pad, l.bbox[2] + pad, l.bbox[3] + pad]);
});

test("dots stay dots at every size; polygons keep the picture they had", () => {
  const mips = draped(layer("point", bent)).material.map.mipmaps;
  assert.ok(mips.length > 1 && mips[0].dots.every((r) => r === 2) && mips.slice(1).every((c) => c.dots.length && c.dots.every((r) => r === 1)));
  const ring = [[X, Y], [X + 9000, Y], [X + 9000, Y + 100]], poly = layer("polygon", ring);
  assert.equal(draped(poly).material.map.mipmaps.length, 0); // three.js makes them, as before
  assert.equal(mapMipCanvases(poly, poly.bbox, canvas(64, 64), canvas), null);
  const b = mapDrapeBox(poly); assert.ok(Math.abs(b[3] - b[1] - (100 + 2 * 5.5)) < 1e-6);
});

test("where so many lines would run together they are 1 pixel wide", () => {
  const parts = Array.from({ length: 200 }, (_, i) => [[X, Y + i * 100], [X + 20000, Y + i * 100]]); // a line every 100 m
  const l = { ...layer("polyline", parts.flat()), features: [{ attributes: {}, parts }] }, mips = draped(l).material.map.mipmaps;
  const at = (w) => new Set(mips.find((c) => c.width === w).strokes);
  assert.deepEqual([...at(2048)], [DEFAULT_LINE_PX]); // 10 m a pixel: a line every ten
  assert.deepEqual([...at(512)], [1]); // 39 m a pixel: a line every two and a half
});

test("a detailed line drops only vertices nobody could see in the smaller sizes, never its ends", () => {
  const part = Array.from({ length: 2001 }, (_, i) => [X + i * 5, Y + 20 * Math.sin(i / 9)]), l = layer("polyline", part), box = mapDrapeBox(l);
  const full = canvas(4096, 200), small = canvas(64, 4);
  drawMapLayer(full.getContext("2d"), l, box, 4096, 200); assert.equal(full.vertices, 2001);
  drawMapLayer(small.getContext("2d"), l, box, 64, 4, { minLinePx: 2, thin: true });
  assert.ok(small.vertices > 60 && small.vertices < 140, String(small.vertices));
});

test("a restyled layer repaints every size", () => {
  const group = new THREE.Group(), cache = {}, o = { origin: { x: X, y: Y, z: 300 }, terrain: null, renderer: null }, l = layer("polyline", bent);
  syncMapLayers(group, cache, [l], o); const a = cache.L.material.map.mipmaps;
  syncMapLayers(group, cache, [{ ...l, opacity: 0.4 }], o); assert.equal(cache.L.material.map.mipmaps, a); // opacity is the material's
  syncMapLayers(group, cache, [{ ...l, color: "#1971c2" }], o); assert.notEqual(cache.L.material.map.mipmaps, a);
});
