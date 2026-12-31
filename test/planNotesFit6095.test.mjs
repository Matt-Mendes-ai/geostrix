// TASKS.csv #6095 — a drill plan's notes in a small frame: the traces note was one line from the lower right corner, cut at the left in a frame about 260 px wide and drawn over hole labels.
// Synthetic holes only; the element itself is rendered, so what is checked is what the page, the print and the exports draw.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { captionPlaces } from "../src/lib/planCaptions.js";

const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-notes6095-")), out = path.join(dir, "dpe.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "DrillPlanElement.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
const { default: DrillPlanElement } = await import(pathToFileURL(out).href);
test.after(() => rmSync(dir, { recursive: true, force: true }));

const GRID = "GDA94 / MGA zone 51 (EPSG:28351)", TRACES = "Traces along the downhole surveys (minimum curvature); planned holes straight from their design";
// two collars by the lower right corner, as on the page the fault was seen on
const at = [[-20, 60], [-60, 30], [-50, 5], [10, 10], [-15, -45], [-12, -45], [15, -72], [15, -90]];
const collars = at.map(([x, y], i) => ({ hole_id: `ZZRC0${10 + i}`, x: 400000 + x * 6, y: 6500000 + y * 6, z: 400, azimuth: 270, dip: -60, length: 120 }));
const survey = collars.flatMap((c) => [0, 60, 120].map((d) => ({ hole_id: c.hole_id, depth: d, azimuth: 270 + d / 20, dip: -60 })));
const plannedHoles = [{ id: "p1", name: "ZP-01", x: 400040, y: 6500420, z: 400, azimuth: 90, dip: -60, length: 150 }];
const el = (o) => ({ id: "p", type: "drillplan", w: 260, h: 200, scale: 25000, centre: { x: 400000, y: 6500000 }, labels: "all", fontPt: 7, ...o });
const EM = 0.5; // ems a character: a little under what Exo 2 takes, so a cut the test sees is a cut on the page
function drawn(e, more = {}) {
  const svg = renderToStaticMarkup(React.createElement(DrillPlanElement, { el: e, collars, survey, plannedHoles, desurveyMethod: "minimum_curvature", gridCaption: GRID, ...more }));
  const texts = [];
  let fs = 0;
  for (const m of svg.matchAll(/<(\/?)(g|text)([^>]*)>([^<]*)/g)) {
    const size = /font-size="([\d.]+)"/.exec(m[3]);
    if (m[2] === "g") { if (size) fs = Number(size[1]); continue; }
    if (m[1]) continue;
    const n = (k) => Number(new RegExp(`\\b${k}="([-\\d.]+)"`).exec(m[3])?.[1] ?? 0), s = size ? Number(size[1]) : fs, text = m[4].replace(/&#x27;/g, "'"), w = text.length * s * EM, x = n("x"), anchor = /text-anchor="(\w+)"/.exec(m[3])?.[1] || "start";
    texts.push({ text, fs: s, x0: anchor === "end" ? x - w : anchor === "middle" ? x - w / 2 : x, x1: anchor === "end" ? x : anchor === "middle" ? x + w / 2 : x + w, y0: n("y") - 0.72 * s, y1: n("y") });
  }
  return { svg, texts };
}
// the notes' lines: everything that is no hole's name, no grid number and no line of the key
const isNote = (t) => !/^ZZRC|^ZP-01|^Planned hole$|^[\d,]+ [EN]$|^1 : /.test(t.text);
const meet = (a, b) => a.x0 < b.x1 - 0.5 && b.x0 < a.x1 - 0.5 && a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5;
function check(e, more) {
  const { texts } = drawn(e, more), notes = texts.filter(isNote), names = texts.filter((t) => /^ZZRC|^ZP-01/.test(t.text));
  assert.ok(notes.length, "the notes are printed");
  for (const t of notes) assert.ok(t.x0 >= 0 && t.x1 <= e.w && t.y0 >= 0 && t.y1 <= e.h, `cut at the frame: "${t.text}" ${Math.round(t.x0)}..${Math.round(t.x1)}`);
  for (const t of notes) for (const q of names) assert.ok(!meet(t, q), `"${t.text}" over ${q.text}`);
  for (const t of notes) for (const q of texts.filter((x) => /^[\d,]+ N$/.test(x.text))) assert.ok(!meet(t, q), `"${t.text}" over the number ${q.text}`);
  return { notes, names, said: notes.map((t) => t.text).join(" ") };
}

test("a 260 px frame: the traces note is whole, in the frame and clear of the names", () => {
  const { said, names } = check(el());
  assert.ok(said.includes(TRACES), said);
  assert.ok(said.includes(`, ${GRID}`), said);
  assert.equal(names.length, collars.length + 1, "every hole keeps its name");
});

test("larger text, a tall narrow frame, a small one and other typefaces", () => {
  for (const o of [{ fontPt: 10 }, { fontPt: 12 }, { w: 170, h: 320 }, { w: 200, h: 140 }, { fontFamily: "Verdana" }, { fontFamily: "Courier New" }]) {
    const { said } = check(el(o));
    assert.ok(said.includes(GRID.split(" ")[0]) && said.includes("minimum curvature"), JSON.stringify(o));
  }
});

test("notes in Arabic wrap the same way", () => {
  const long = "المسارات على امتداد مسوحات الثقوب (الانحناء الأدنى)؛ الثقوب المخططة مستقيمة من تصميمها", opts = { w: 260, h: 200, fontPx: 8, minPx: 7 };
  const [p] = captionPlaces([long, GRID], opts);
  assert.ok(p.rows.length > 2, "wrapped");
  assert.equal(p.rows.slice(0, -1).map((q) => q.text).join(" "), long, "every word kept, in order");
  assert.ok(p.box.x0 >= 0 && p.box.y0 >= 0 && p.box.x1 <= 260 && p.box.y1 <= 200);
});

test("where one line each has room, they stay where they were: one line each, right to left of the lower right corner", () => {
  const e = el({ w: 760, h: 480, scale: 25000, centre: { x: 400000, y: 6499000 } }), notes = check(e).notes.sort((a, b) => a.y1 - b.y1);
  assert.equal(notes.length, 2);
  assert.deepEqual(notes.map((t) => t.text), [TRACES, notes[1].text]);
  assert.ok(notes.every((t) => Math.abs(t.x1 - (e.w - 6)) < 0.01), "right edge 6 px from the frame");
  assert.ok(Math.abs(notes[1].y1 - (e.h - 6)) < 0.01, "the last line 6 px from its foot");
});

test("the panel counts the names the page draws: both ask with the grid's caption", () => {
  const m = readFileSync(path.join(here, "..", "src", "modules", "LayoutModule.jsx"), "utf8");
  assert.equal(m.match(/planDrawingOf\([^\n]*?gridCaptionOf\(project\)\)/g)?.length, 3);
});
