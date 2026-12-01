// TASKS.csv #4258 (Kendal review, Modelling A) — an Explicit surface's 'Follow the terrain' shape: the base of cover picked a few metres down five
// holes on a hillside was interpolated as elevations and came out above the ground over half its area and tens of metres deep elsewhere. The
// depth below the ground is fitted instead and the surface hangs that far under the terrain. Synthetic terrain and picks.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fitExplicitSurface } from "../src/lib/explicitSurface.js";
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// a ridge: 120 m of relief over 1 km, inside 0..1000 E / N (NaN outside)
const ground = (x, y) => (x < -50 || y < -50 || x > 1050 || y > 1050 ? NaN : 500 + 120 * Math.sin((Math.PI * x) / 1000) + 0.05 * y);
// five holes from two pads (two pairs 6 m apart), the base of cover 6 to 16 m down
const picks = [[300, 300, 8], [306, 300, 12], [700, 320, 6], [500, 700, 16], [504, 703, 10]].map(([x, y, d]) => ({ x, y, z: ground(x, y) - d, src: "pick" }));

const depths = (res) => { const P = res.positions, out = []; for (let k = 0; k < P.length; k += 3) out.push(ground(P[k], P[k + 1]) - P[k + 2]); return out; };

test("#4258 elevations interpolated: the surface leaves the ground; followed: it stays between the picks' depths", () => {
  const flat = fitExplicitSurface(picks, { resolution: 40, frame: "map" });
  const fd = depths(flat).filter(Number.isFinite);
  assert.ok(Math.min(...fd) < -20 || Math.max(...fd) > 40, `elevation fit depths ${Math.min(...fd).toFixed(1)} to ${Math.max(...fd).toFixed(1)} m`);
  const res = fitExplicitSurface(picks, { resolution: 40, follow: true, groundAt: ground });
  assert.deepEqual([res.follow.lo, res.follow.hi], [6, 16]);
  const above = fitExplicitSurface([...picks, { x: 900, y: 900, z: ground(900, 900) + 2, src: "pick" }], { resolution: 30, follow: true, groundAt: ground });
  assert.equal(above.follow.lo, 6, "an input above the ground does not set the floor at 0 m");
  const d = depths(res);
  assert.ok(d.every((v) => v >= 6 - 1e-6 && v <= 16 + 1e-6), `depths ${Math.min(...d).toFixed(2)} to ${Math.max(...d).toFixed(2)} m: within the picks' own`);
  assert.ok(res.follow.heldPct > 0 && res.warnings.some((w) => /% held within the inputs' depths \(6\.0 to 16\.0 m\)\./.test(w)), res.warnings.join(" | "));
  // through the picks: the nearest vertex's depth is close to each pick's
  for (const p of picks) {
    const P = res.positions; let best = Infinity, bd = 0;
    for (let k = 0; k < P.length; k += 3) { const h = Math.hypot(P[k] - p.x, P[k + 1] - p.y); if (h < best) { best = h; bd = ground(P[k], P[k + 1]) - P[k + 2]; } }
    assert.ok(Math.abs(bd - (ground(p.x, p.y) - p.z)) < 3, `pick at ${p.x}, ${p.y}: ${bd.toFixed(1)} m`);
  }
  assert.ok(res.quality.looRmsM < 20, `leave-one-out ${res.quality.looRmsM} m of depth`);
});

test("#4258 no terrain, or inputs off it", () => {
  assert.throws(() => fitExplicitSurface(picks, { follow: true }), /needs a terrain/);
  const off = [...picks, { x: 2000, y: 2000, z: 400, src: "pick" }];
  const res = fitExplicitSurface(off, { resolution: 30, follow: true, groundAt: ground });
  assert.ok(res.warnings.some((w) => /1 input\(s\) off the terrain were left out/.test(w)));
  assert.equal(res.n, 5);
});

test("#4258 wiring: the Shape choice, the terrain sent, the worker and the fallback", () => {
  const p = src("components/ExplicitSurfacePanel.jsx");
  assert.ok(p.includes('<option value="ground">'));
  assert.ok(p.includes('follow: def.shape === "ground"'));
  assert.ok(p.includes('(def.cutAtTerrain || def.shape === "ground") && hasTerrain ? terrain : null'));
  assert.ok(src("lib/explicitSurface.worker.js").includes("const groundAt = cut && terrain ?"), "the worker passes the ground whenever a terrain is sent");
});
