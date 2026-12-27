// TASKS.csv #5858 — in the Report a result bar covered part of a hole's name, a name was dropped with free room along its hole, and hole lines ran
// through the elevations at the sides. Made-up holes and grades.
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import * as lib from "../src/lib/sectionReport.js";

const here = path.dirname(fileURLToPath(import.meta.url)), fs = (n) => n;
const line = (x0, y0, x1, y1) => Array.from({ length: 101 }, (_, i) => [x0 + ((x1 - x0) * i) / 100, y0 + ((y1 - y0) * i) / 100]);
const flat = (...xs) => xs.map((x) => ({ x, y: 100, ang: 0 }));
const room = { bars: [], leaders: [], holes: [], rects: [], frame: { x: 0, y: 0, w: 600, h: 300 }, crowded: false };

test("#5858: a name moves only when a bar covers it, and one with no place gets the first that is clear", () => {
  const { settleNames } = lib;
  const a = { id: "MU-01", ...flat(100)[0], written: true, spots: flat(100, 200, 300) }, bar = { pts: line(100, 60, 100, 140), half: 5 };
  assert.equal(settleNames([a], fs, room)[0].x, 100, "nothing in the way: it stays");
  assert.equal(settleNames([a], fs, { ...room, bars: [bar] })[0].x, 200, "a bar over it: the next place");
  assert.equal(settleNames([a], fs, { ...room, bars: [bar], rects: [{ x: 180, y: 80, w: 40, h: 30 }] })[0].x, 300, "not onto a box");
  assert.equal(settleNames([a], fs, { ...room, bars: [bar], leaders: [{ pts: line(200, 60, 200, 140), half: 1 }] })[0].x, 300, "nor onto a leader");
  const all = settleNames([a], fs, { ...room, bars: [100, 200, 300].map((x) => ({ pts: line(x, 60, x, 140), half: 5 })) })[0];
  assert.deepEqual([all.x, all.written], [100, true], "no clear place: it stays, and is drawn over the bar");
  const b = { id: "MU-02", ...flat(110)[0], written: false, spots: flat(110, 230) }, two = settleNames([b, a], fs, room);
  assert.deepEqual(two.map((n) => [n.id, n.x, n.written]), [["MU-02", 230, true], ["MU-01", 100, true]], "clear of the name that was there");
  const other = { id: "MU-03", pts: line(230, 60, 230, 140) };
  assert.equal(settleNames([b, a], fs, { ...room, holes: [other], crowded: true })[0].written, false, "on a crowded section never over another hole");
  assert.equal(settleNames([b, a], fs, { ...room, holes: [other] })[0].written, true);
});

async function report() {
  const cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const out = path.join(mkTemp(path.join(cache, "gs-hn5858-")), "sr.bundle.mjs");
  writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "SectionReport.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent", define: { "import.meta.env.DEV": "false" } }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href), React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  return (data, more = {}) => renderToStaticMarkup(React.createElement(SectionReport, { data, textScale: 1, svgRef: null, contacts: [], labels: {}, ...more }));
}
// three holes down to the east and one to the west that crosses them where the names would stand, with a long result at the crossing
const hole = (id, x, dx) => ({ hole_id: id, trace: [0, 100, 200, 260].map((md) => ({ md, x: x + dx * md * 0.5, y: 5000, z: 300 - md * 0.86 })) });
const data = (() => {
  const holes = [hole("MU-24-001", 1130, 1), hole("MU-24-002", 1060, 1), hole("MU-24-003", 1000, 1), hole("MU-24-004", 1315, -1)];
  const run = (id, from, n, value) => Array.from({ length: n }, (_, i) => ({ hole_id: id, md: from + 2 * i + 1, assay: { sym: "Au", from: from + 2 * i, to: from + 2 * i + 2, value, u: "g/t" } }));
  return { holes, points: [...run("MU-24-004", 160, 16, 4), ...run("MU-24-001", 130, 12, 2), ...run("MU-24-002", 60, 2, 1.5)], intervals: [], contacts: [], labels: {}, title: "Made up", project: { name: "Made up" },
    section: { id: "p", ax: 1000, ay: 5000, bx: 1300, by: 5000, azimuth: 90, corridor: 14, lengthM: 300 }, bestRule: { sym: "Au", cutoff: 1, includeCutoff: "", dilution: 2, minLength: 0 } };
})();
const val = (t, k) => Number(t.match(new RegExp(`\\s${k}="([-\\d.]+)"`))?.[1]);

test("#5858: every hole has its name where there is room, none under a result bar, and the elevations have a white edge", async () => {
  const draw = await report();
  for (const more of [{}, { textScale: 1.31, printing: true }]) {
    const svg = draw(data, more);
    const names = [...svg.matchAll(/<text transform="rotate\(([-\d.]+) ([-\d.]+) ([-\d.]+)\)"[^>]*data-hole-name[^>]*>([^<]*)</g)].map((m) => ({ id: m[4], a: (m[1] * Math.PI) / 180, x: +m[2], y: +m[3], f: val(m[0], "font-size") }));
    assert.deepEqual(names.map((n) => n.id).sort(), data.holes.map((h) => h.hole_id));
    const depths = (svg.match(/text-anchor="middle"[^>]*>260 m</g) || []).length;
    assert.equal(Number(svg.match(/>[^<]*?(\d+) labels? not written/)?.[1] || 0), 4 - depths, "the count is of the end depths left out, no longer of a name");
    const bars = svg.split('data-intercept=""').slice(1).flatMap((g) => [...g.matchAll(/<polyline points="([^"]+)" stroke="#ffffff"/g)].map((m) => m[1].split(" ").map((p) => p.split(",").map(Number)))).flatMap((p) => line(...p[0], ...p.at(-1)));
    assert.ok(bars.length > 200);
    for (const n of names) assert.ok(!bars.some(([px, py]) => { const u = (px - n.x) * Math.cos(n.a) + (py - n.y) * Math.sin(n.a), v = (py - n.y) * Math.cos(n.a) - (px - n.x) * Math.sin(n.a); return Math.abs(u) < (n.id.length * n.f * 0.55) / 2 && v < -n.f * 0.45 && v > -n.f * 1.15; }), `${n.id} is under a bar`);
    assert.ok(svg.lastIndexOf('data-hole-name=""') > svg.lastIndexOf('data-intercept=""'), "the names are drawn over the bars");
    const marks = [...svg.matchAll(/<text [^>]*>\d+ m<\/text>/g)].map((m) => m[0]).filter((t) => /text-anchor="(start|end)"/.test(t) && !/>(0|20|50) m</.test(t));
    assert.ok(marks.length >= 4);
    for (const t of marks) assert.match(t, /paint-order="stroke" stroke="#ffffff" stroke-width="5"/);
  }
});
