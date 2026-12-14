// TASKS.csv #4832 — beyond 600 observations the layer-cake's exact field is inverse distance over the 12 nearest, found on a bucket grid;
// the search stopped one ring after the list first filled, which on an elongated survey (cells 5,600 m wide and 100 m tall) left out nearer
// points: at (1, 1), with twelve 100s 20 m away and twelve 0s 150 m away, it returned 0. It now stops when no unvisited cell can hold a
// point nearer than the 12th found, so it matches a brute-force search.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fieldThrough } from "../src/lib/layerCake.js";

const brute = (obs, x, y, K = 12) => {
  const d = obs.map((o) => ({ d2: (o.x - x) ** 2 + (o.y - y) ** 2, v: o.v })).sort((a, b) => a.d2 - b.d2).slice(0, K);
  if (d[0].d2 < 1e-12) return d[0].v;
  let sw = 0, sv = 0;
  for (const o of d) { sw += 1 / o.d2; sv += o.v / o.d2; }
  return sv / sw;
};

test("the audit's elongated survey: the twelve nearest are the 100s", () => {
  const obs = [];
  for (let i = 0; i < 12; i++) obs.push({ x: 1, y: 21 + i * 0.1, v: 100 });
  for (let i = 0; i < 12; i++) obs.push({ x: 150 + i, y: 1, v: 0 });
  obs.push({ x: 0, y: 100, v: 0 });
  for (let i = 0; i < 601; i++) obs.push({ x: 5000 + i, y: i % 101, v: 0 });
  assert.equal(obs.length, 626);
  const f = fieldThrough(obs);
  assert.ok(Math.abs(f(1, 1) - 100) < 1e-9, `${f(1, 1)}`);
});

test("elongated, rotated and square surveys over 600 picks match brute force", () => {
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const sets = {
    elongated: Array.from({ length: 900 }, () => ({ x: rnd() * 8000, y: rnd() * 60, v: rnd() * 50 })),
    rotated: Array.from({ length: 900 }, () => { const s = rnd() * 6000, t = rnd() * 80; return { x: s * 0.8 - t * 0.6, y: s * 0.6 + t * 0.8, v: rnd() * 50 }; }),
    square: Array.from({ length: 900 }, () => ({ x: rnd() * 1000, y: rnd() * 1000, v: rnd() * 50 })),
    clustered: [...Array.from({ length: 700 }, () => ({ x: 4000 + rnd() * 50, y: rnd() * 50, v: rnd() * 50 })), ...Array.from({ length: 30 }, () => ({ x: rnd() * 100, y: rnd() * 2000, v: rnd() * 50 }))],
  };
  for (const [name, obs] of Object.entries(sets)) {
    const f = fieldThrough(obs);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const o of obs) { x0 = Math.min(x0, o.x); x1 = Math.max(x1, o.x); y0 = Math.min(y0, o.y); y1 = Math.max(y1, o.y); }
    for (let k = 0; k < 300; k++) {
      const x = x0 - 50 + rnd() * (x1 - x0 + 100), y = y0 - 50 + rnd() * (y1 - y0 + 100);
      assert.ok(Math.abs(f(x, y) - brute(obs, x, y)) < 1e-9, `${name} at (${x}, ${y}): ${f(x, y)} vs ${brute(obs, x, y)}`);
    }
  }
});
