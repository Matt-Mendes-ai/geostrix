// TASKS.csv #5678 — the Report look of a crowded section: equal results are boxed along the line (not the leftmost holes), each column of boxes
// stands over its own intervals, leaders do not cross, an end depth another hole runs through is left out. Made-up numbers.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import * as lib from "../src/lib/sectionReport.js";

const row = (hole_id, gt, x) => ({ hole_id, gt, x });
const ids = (rows) => rows.map((r) => r.hole_id).join(" ");

test("equal results are taken spread along the line; a better one still comes before a weaker one", () => {
  const tie = [0, 10, 20, 500, 510, 990, 1000].map((x, i) => row(`h${i}`, 30, x));
  assert.equal(ids(lib.spreadTies(tie, 3, (r) => r.x)), "h0 h6 h3");
  const ranked = [row("a", 90, 0), row("b", 80, 5), row("c", 30, 6), row("d", 30, 900), row("e", 10, 400)];
  assert.equal(ids(lib.spreadTies(ranked, 4, (r) => r.x)), "a b d c");
  assert.equal(ids(lib.spreadTies(ranked, 9, (r) => r.x)), "a b d c e");
});

const pathOf = (p, it) => [p.lead, ...(p.via || []), [it.x, it.y]];
const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const cut = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
const grid = (xs, rows = 2) => {
  const items = xs.map((x, i) => ({ key: i, x, y: 400, w: 170, h: 43 }));
  return { items, got: lib.gridBoxes(items, { x: 48, width: 780, top: 0, rowH: 74, rows }) };
};

test("results bunched at one end get their boxes over that end; spread ones stay spread", () => {
  const east = grid([700, 720, 740, 760, 780, 800]).got;
  assert.ok(Math.min(...[...east.values()].map((p) => p.x)) > 250, "not across to the west end");
  const west = grid([60, 80, 100, 120, 140, 160]).got;
  assert.ok(Math.max(...[...west.values()].map((p) => p.x + 170)) < 650);
  const even = grid([100, 220, 380, 500, 660, 800]).got;
  assert.ok(Math.min(...[...even.values()].map((p) => p.x)) < 120 && Math.max(...[...even.values()].map((p) => p.x)) > 600);
});

test("no leader crosses another, and none runs through another box", () => {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let trial = 0; trial < 60; trial++) {
    const xs = Array.from({ length: 6 }, () => 60 + rnd() * 750), { items, got } = grid(xs, trial % 2 ? 2 : 3);
    const boxes = [...got].map(([key, p]) => ({ key, x: p.x, y: p.y }));
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) assert.ok(a.x + 170 <= b.x || b.x + 170 <= a.x || a.y + 43 <= b.y || b.y + 43 <= a.y, `boxes, trial ${trial}`);
    const paths = [...got].map(([key, p]) => ({ key, pts: pathOf(p, items[key]) }));
    for (const [i, a] of paths.entries()) {
      for (let k = 1; k < a.pts.length; k++) for (let t = 0.01; t < 1; t += 0.01) {
        const px = a.pts[k - 1][0] + (a.pts[k][0] - a.pts[k - 1][0]) * t, py = a.pts[k - 1][1] + (a.pts[k][1] - a.pts[k - 1][1]) * t;
        assert.ok(!boxes.some((o) => o.key !== a.key && px > o.x && px < o.x + 170 && py > o.y && py < o.y + 43), `through a box, trial ${trial}`);
      }
      for (const b of paths.slice(i + 1)) for (let k = 1; k < a.pts.length; k++) for (let m = 1; m < b.pts.length; m++) assert.ok(!cut(a.pts[k - 1], a.pts[k], b.pts[m - 1], b.pts[m]), `crossing, trial ${trial}`);
    }
  }
});

test("an end depth another hole runs through is left out; a clear one is written", async (t) => {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "gs-sr5678-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "sr.bundle.mjs");
  writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "SectionReport.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default;
  const { renderToStaticMarkup } = await import("react-dom/server");
  const line = (hole_id, x0, z0, x1, z1) => ({ hole_id, trace: [{ x: x0, y: 0, z: z0, md: 0 }, { x: x1, y: 0, z: z1, md: Math.round(Math.hypot(x1 - x0, z1 - z0)) }] });
  // S ends at (100, 400); T runs straight across just under that end, where its depth would be written. Eight more holes stand well apart.
  const holes = [line("S", 100, 500, 100, 400), line("T", 20, 460, 260, 220) /* long: its name is written far from S */, ...Array.from({ length: 8 }, (_, i) => line(`H${i}`, 250 + i * 80, 500, 250 + i * 80, 300 - i))];
  const points = holes.map((h) => ({ hole_id: h.hole_id, assay: { sym: "Au", from: 10, to: 12, value: 3, u: "ppm" } }));
  const svg = renderToStaticMarkup(React.createElement(SectionReport, { data: { holes, points, section: { ax: 0, ay: 0, bx: 900, by: 0, azimuth: 90 }, bestRule: { sym: "Au", cutoff: 0.5 } }, svgRef: null, geomRef: null }));
  const written = [...svg.matchAll(/<text[^>]*>(\d+) m<\/text>/g)].map((m) => Number(m[1]));
  assert.ok(!written.includes(100), `S's depth is under T: ${written}`);
  assert.ok(written.includes(201), `a hole on its own keeps its depth: ${written}`);
  assert.match(svg, /<title>S · 100 m<\/title>/); // still to be had on pointing at the hole
});
