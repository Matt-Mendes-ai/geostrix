// TASKS.csv #5569 — a column of tens of thousands of distinct codes: each new code past the palette rescanned every code before it
import test from "node:test";
import assert from "node:assert/strict";
import { beyondPalette, CATEGORICAL_SAFE_COLORS } from "../src/lib/layers.js";

// beyondPalette as it was up to v0.2.40, kept as the reference: every code keeps the colour it had
const head = (k) => k.split(/[_\-\s]+/)[0];
function hsl(c) {
  const m = /^hsl\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*\)$/i.exec(String(c || "").trim());
  if (m) return { h: +m[1], s: +m[2], l: +m[3] };
  const x = /^#?([0-9a-f]{6})$/i.exec(String(c || "").trim());
  if (!x) return null;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(x[1].slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d > 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return { h, s: s * 100, l: l * 100 };
}
function reference(cache, k) {
  const parent = head(k);
  if (parent && parent !== k && cache.has(parent)) {
    const p = hsl(cache.get(parent));
    if (p) {
      const used = [p.l];
      for (const [key, c] of cache) if (key !== parent && head(key) === parent) { const o = hsl(c); if (o) used.push(o.l); }
      const clamp = (v) => Math.max(18, Math.min(86, Math.round(v)));
      const l = [18, -16, 30, -28, 9, -8, 40, -38, 24, -22].map((d) => clamp(p.l + d)).find((v) => used.every((u) => Math.abs(u - v) >= 6));
      if (l != null) return `hsl(${Math.round(p.h)}, ${Math.round(Math.max(30, p.s))}%, ${l}%)`;
    }
  }
  const n = cache.size - CATEGORICAL_SAFE_COLORS.length;
  return `hsl(${Math.round((25 + n * 137.508) % 360)}, 58%, ${[50, 66, 36][n % 3]}%)`;
}

// thousands of made-up codes: bases, sub-codes before and after their parent, several separators, ones starting with a separator
function codes() {
  let seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const parents = ["did", "bas", "grn", "v3b", "i1c", "s3", "m8", "and", "qfp", "dia", "tuf", "sch"], out = [];
  for (let i = 0; i < 3500; i++) {
    const p = parents[rnd(parents.length)], kind = rnd(8);
    out.push(kind === 0 ? p : kind === 1 ? `${p}_${rnd(900)}` : kind === 2 ? `${p}-${rnd(900)}x` : kind === 3 ? `${p} ${rnd(900)}` : kind === 4 ? `${p}_u_${rnd(90)}` : kind === 5 ? `_${p}${rnd(90)}` : kind === 6 ? `c${rnd(3000)}` : `c${rnd(3000)}_${rnd(9)}`);
  }
  return [...new Set(out)];
}
class Counted extends Map {
  steps = 0;
  *#count(it) { for (const v of it) { this.steps++; yield v; } }
  entries() { return this.#count(super.entries()); }
  [Symbol.iterator]() { return this.entries(); }
  keys() { return this.#count(super.keys()); }
  values() { return this.#count(super.values()); }
  forEach(f) { for (const [k, v] of this.entries()) f(v, k, this); }
}
function fill(list, next, cache = new Counted()) {
  for (const k of list) if (!cache.has(k)) cache.set(k, cache.size < CATEGORICAL_SAFE_COLORS.length ? CATEGORICAL_SAFE_COLORS[cache.size] : next(cache, k));
  return cache;
}

test("every code keeps the colour it had", () => {
  const list = codes(), was = fill(list, reference), now = fill(list, beyondPalette);
  assert.ok(list.length > 2000);
  const differ = list.filter((k) => Map.prototype.get.call(now, k) !== was.get(k));
  assert.deepEqual(differ, []);
});

test("the codes before are read once each, not once per new code", () => {
  const list = codes(), cache = fill(list, beyondPalette);
  assert.ok(cache.steps <= cache.size, `${cache.steps} entries read for ${cache.size} codes`);
});

test("a second set of codes, and more codes later, are read the same way", () => {
  const a = fill(["did", "did_a"], beyondPalette, fill(codes().slice(0, 40), beyondPalette));
  const b = fill(codes().slice(0, 40), reference);
  fill(["did", "did_a"], reference, b);
  for (const [k, c] of Map.prototype.entries.call(b)) assert.equal(Map.prototype.get.call(a, k), c, k);
});
