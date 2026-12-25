// TASKS.csv #5732 — a drill plan's name has a white box behind it: the box stood on the hole's own trace, so an inclined hole printed as a dot and
// looked vertical, its results gone. A name's box covers no trace and no collar, its own or another's. Made-up holes only.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { planSheet } from "../src/lib/layoutSheets.js";
import { nameWidth } from "../src/lib/drillPlan.js";

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-names5732-"));
const out = path.join(dir, "dpe.bundle.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "DrillPlanElement.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx", ".jsx": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
const M = await import(pathToFileURL(out).href);
test.after(() => rmSync(dir, { recursive: true, force: true }));

const presets = [500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000];
const A4 = { size: "a4", orientation: "landscape" };
const hole = (hole_id, x, y, azimuth, more = {}) => ({ hole_id, x, y, z: 100, length: 174, azimuth, dip: -61, ...more });

// the white box behind a name, as the element draws it
const boxOf = (l, fontPx, framed) => {
  const w = (framed ? nameWidth(l.id, fontPx) : l.id.length * fontPx * 0.56) + 2, x = l.anchor === "end" ? l.x - w + 1 : l.anchor === "middle" ? l.x - w / 2 : l.x - 1;
  return { x0: x, x1: x + w, y0: l.y - fontPx + 1, y1: l.y + 2 };
};
// does the segment a-b pass through the box?
const through = ([ax, ay], [bx, by], { x0, y0, x1, y1 }) => {
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[ax - bx, ax - x0], [bx - ax, x1 - ax], [ay - by, ay - y0], [by - ay, y1 - ay]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r);
  }
  return t0 < t1;
};
const traceOf = (h) => h.path || [[h.ax, h.ay], [h.bx, h.by]];
// every name of a drawing (the map's and its insets') against every trace and collar under it
function covered(d, framed) {
  const bad = [];
  for (const { names, holes, where } of [{ names: d.labels.placed, holes: d.holes, where: "map" }, ...d.insets.map((i) => ({ names: i.labels, holes: i.holes, where: "inset" }))]) {
    for (const l of names) {
      const b = boxOf(l, d.fontPx, framed);
      for (const h of holes) {
        const t = traceOf(h);
        if (t.some((p, i) => i && through(t[i - 1], p, b))) bad.push(`${where}: ${l.id} on the trace of ${h.id}`);
        if (h.ax > b.x0 && h.ax < b.x1 && h.ay > b.y0 && h.ay < b.y1) bad.push(`${where}: ${l.id} on the collar of ${h.id}`);
      }
    }
  }
  return bad;
}
const planOf = (collars, over = {}) => ({ ...planSheet({ format: A4, collars, presets, stamp: 3, framed: 2 }).elements.find((e) => e.type === "drillplan"), ...over });

test("#5732 a hole running east has its name on the left, one running west on the right, and no trace lies under a name", () => {
  const collars = [hole("EAST-001", 500000, 6000000, 90), hole("WEST-001", 501000, 6000500, 270), hole("NORTH-001", 500500, 6000250, 0)];
  const el = planOf(collars, { scale: 10000 }), d = M.planDrawingOf(el, collars);
  const by = new Map(d.labels.placed.map((l) => [l.id, l]));
  assert.equal(by.size, 3);
  assert.equal(by.get("EAST-001").anchor, "end", "the side the hole does not run to");
  assert.equal(by.get("WEST-001").anchor, "start");
  assert.deepEqual(covered(d, true), []);
  // the same rule on a plan saved before (no frame): the fault was there too
  const { framed, ...old } = el, before = M.planDrawingOf(old, collars);
  assert.equal(before.labels.placed.length, 3);
  assert.deepEqual(covered(before, false), []);
});

// rows of holes east, west and north of each other, close enough that names compete for the same room
const crowd = [];
for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) crowd.push(hole(`H-${i}${j}`, 500000 + i * 130 + (j % 3) * 11, 6000000 + j * 85 + (i % 2) * 17, [90, 270, 0, 135][(i + j) % 4], { length: 120 + 20 * (j % 4) }));

test("#5732 in a crowd no name covers a trace or a collar; a hole with no free place is left unnamed and counted", () => {
  for (const scale of [2500, 5000, 10000]) {
    const el = planOf(crowd, { scale, centre: { x: 500550, y: 6000260 } }), d = M.planDrawingOf(el, crowd);
    assert.deepEqual(covered(d, true), [], `1 : ${scale}`);
    const named = new Set([...d.labels.placed, ...d.insets.flatMap((i) => i.labels)].map((l) => l.id));
    assert.equal(d.holes.filter((h) => h.inside && !named.has(h.id)).length, d.labels.missed.length, `1 : ${scale}: every unnamed hole is counted`);
  }
  const d = M.planDrawingOf(planOf(crowd, { scale: 2500 }), crowd);
  assert.ok(d.labels.placed.length > 20, `names are still placed (${d.labels.placed.length})`);
});

test("#5732 a leader is no longer than 12 mm on paper", () => {
  const knot = Array.from({ length: 60 }, (_, i) => hole(`K-${100 + i}`, 500000 + (i % 10) * 25, 6000000 + Math.floor(i / 10) * 25, 90, { length: 20 }));
  const el = planOf(knot, { scale: 5000 }), d = M.planDrawingOf(el, knot);
  const leaders = [...d.labels.placed, ...d.insets.flatMap((i) => i.labels)].filter((l) => l.leader);
  assert.ok(leaders.length > 4, `${leaders.length} leaders`);
  for (const { leader: q, id } of leaders) assert.ok(Math.hypot(q.x2 - q.x1, q.y2 - q.y1) <= (12 * 96) / 25.4 + 0.5, `${id}: ${Math.hypot(q.x2 - q.x1, q.y2 - q.y1).toFixed(0)} px`);
});

test("#5732 a second inset that would show more than a third of the first one again is left out", async () => {
  const { planInsets } = await import("../src/lib/planInset.js");
  // tight knots, far too many names for one inset: a second window there would lie on the first
  for (const [n, cols, step, scale] of [[240, 24, 3, 10000], [300, 30, 5, 20000], [500, 25, 4, 25000]]) {
  const holes = Array.from({ length: n }, (_, i) => { const x = 250 + (i % cols) * step, y = 200 + Math.floor(i / cols) * step; return { id: `K${i}`, ax: x, ay: y, bx: x + 1, by: y, path: null, inside: true }; });
  const toLabel = holes.map((h) => ({ id: h.id, hole: h.id, x: h.ax, y: h.ay }));
  const got = planInsets({ holes, w: 800, h: 600, scale, fontPx: 9, r: 4, toLabel, labels: { placed: [], missed: toLabel.map((p) => p.id), skipped: n }, place: (boxes, points) => ({ placed: [], missed: points.map((p) => p.id), skipped: points.length }) });
  if (got.insets.length > 1) {
    const [a, b] = got.insets.map((i) => i.win), over = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    assert.ok(over <= (b.w * b.h) / 3, `${n} holes: the second window shows ${Math.round((100 * over) / (b.w * b.h))} % of the first again`);
  }
  assert.ok(got.insets.length >= 1);
  }
});
