// TASKS.csv #6092 — a drill plan's own scale in its lower left corner, as a view's: off by default, on when the plan is added beside a map at another scale, the note on a page with several scales,
// and the coordinate number that stood in that corner moved aside, never hidden. Synthetic holes only; the element itself is rendered.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { frameScaleText, pageScaleTexts } from "../src/lib/layoutGeometry.js";
import { bottomEastings, emptiestCorner } from "../src/lib/drillPlan.js";

const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-scale6092-")), out = path.join(dir, "parts.mjs");
writeFileSync(out, buildSync({ stdin: { contents: 'export { default as Plan } from "./DrillPlanElement.jsx"; export { ScaleHint } from "./LayoutScaleHint.jsx";', resolveDir: path.join(here, "..", "src", "components"), loader: "js" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react"], loader: { ".js": "jsx" }, logLevel: "silent", banner: { js: 'import { createRequire as cr } from "node:module"; const require = cr(import.meta.url);' } }).outputFiles[0].text);
const { Plan, ScaleHint } = await import(pathToFileURL(out).href);
test.after(() => rmSync(dir, { recursive: true, force: true }));

const collars = Array.from({ length: 24 }, (_, i) => ({ hole_id: `ZZRC${100 + i}`, x: 400000 - 1300 + (i % 6) * 520, y: 6500000 - 1100 + Math.floor(i / 6) * 700, z: 400, azimuth: 90, dip: -60, length: 150 }));
const el = (o) => ({ id: "p", type: "drillplan", w: 400, h: 300, scale: 25000, centre: { x: 400000, y: 6500000 }, labels: "all", fontPt: 7, ...o });
const draw = (e) => renderToStaticMarkup(React.createElement(Plan, { el: e, collars, gridCaption: "GDA94 / MGA zone 51 (EPSG:28351)" }));
const texts = (svg) => { let fs = 0; const r = []; for (const m of svg.matchAll(/<(\/?)(g|text)([^>]*)>([^<]*)/g)) { const size = /font-size="([\d.]+)"/.exec(m[3]); if (m[2] === "g") { if (size) fs = Number(size[1]); continue; } if (m[1]) continue; const n = (k) => Number(new RegExp(`\\b${k}="([-\\d.]+)"`).exec(m[3])?.[1] ?? 0), s = size ? Number(size[1]) : fs, w = m[4].length * s * 0.5, x = n("x"), a = /text-anchor="(\w+)"/.exec(m[3])?.[1]; r.push({ text: m[4], x0: a === "end" ? x - w : a === "middle" ? x - w / 2 : x, x1: a === "end" ? x : a === "middle" ? x + w / 2 : x + w, y0: n("y") - 0.72 * s, y1: n("y") }); } return r; };
const boxOf = (svg) => { const m = /data-plan-scale=""><rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(svg); return m && { x0: +m[1], y0: +m[2], x1: +m[1] + +m[3], y1: +m[2] + +m[4] }; };
const meet = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const numbers = (ts) => ts.filter((t) => /^[\d,]+ [EN]$/.test(t.text));

test("off by default; on: the scale in a box in the lower left corner, no name, note or number under it", () => {
  assert.equal(boxOf(draw(el())), null, "a saved sheet prints as before");
  for (const o of [{}, { scale: 5000 }, { w: 260, h: 200 }, { w: 600, h: 420, scale: 10000 }, { fontPt: 11 }, { framed: 2 }, { fontFamily: "Verdana" }]) for (let dy = 0; dy < 500; dy += 90) { // the grid's lines pass the corner at every height
    const e = el({ ...o, centre: { x: 400000 + dy / 2, y: 6500000 + dy } }), plain = texts(draw(e)), svg = draw({ ...e, scaleCaption: true }), ts = texts(svg), b = boxOf(svg), own = frameScaleText(e);
    assert.ok(b && b.x0 < 6 && b.y1 > e.h - 6 && b.x1 < e.w / 2 && b.y0 > 0, "lower left");
    const inBox = ts.filter((t) => meet(t, b));
    assert.deepEqual(inBox.map((t) => t.text), [own], `${JSON.stringify(o)} +${dy}: ${inBox.map((t) => t.text)}`);
    assert.ok(inBox[0].x0 > b.x0 && inBox[0].x1 < b.x1, "the text is inside its box");
    assert.deepEqual(numbers(ts).map((t) => t.text).sort(), numbers(plain).map((t) => t.text).sort(), "every coordinate number is still there");
  }
});

test("an easting written along the foot stands above the box; the key's lower left corner is above it", () => {
  const corner = { x: 4, y: 280, w: 60, h: 16 }, hidden = [{ px: 20, label: "400,000 E" }];
  assert.deepEqual(bottomEastings(hidden, { gf: 8, w: 400, h: 300 }).map((p) => p.y), [294]);
  assert.deepEqual(bottomEastings(hidden, { gf: 8, w: 400, h: 300, corner }).map((p) => p.y), [276], "moved up, not left out");
  const holes = [{ id: "a", ax: 40, ay: 40 }, { id: "b", ax: 380, ay: 40 }, { id: "c", ax: 380, ay: 270 }];
  assert.equal(emptiestCorner(holes, 400, 300, 100, 60).y, 234);
  assert.equal(emptiestCorner(holes, 400, 300, 100, 60, null, { leftClear: 26 }).y, 214);
});

const view = { id: "v", type: "viewport", trueScale: true, fixedScale: 5000, capturedFixedScale: 5000 };
test("the page's scales, each once", () => {
  const n = (v) => `1 : ${v.toLocaleString()}`;
  assert.deepEqual(pageScaleTexts([el(), view, { type: "text" }, { type: "viewport" }, el()]), [n(25000), n(5000)]);
  assert.deepEqual(pageScaleTexts([el(), el()]), [n(25000)]);
});

test("the note: on a page with several scales, for a plan that does not print its own", () => {
  const html = (sel, elements) => renderToStaticMarkup(React.createElement(ScaleHint, { sel, elements, updateSelected() {} }));
  assert.match(html(el(), [el(), view]), /different scales \(1 : 25,000, 1 : 5,000\)[\s\S]*Print it/);
  assert.equal(html(el({ scaleCaption: true }), [el(), view]), "");
  assert.equal(html(el(), [el(), { ...el(), id: "q" }]), "", "one scale: nothing to say");
  assert.match(html(view, [view, el()]), /different scales/, "a view beside a drill plan too");
});

test("wired: a plan added beside a map at another scale starts with it on; the note stands over the plan's scale, the switch in Fine-tune", () => {
  const m = readFileSync(path.join(here, "..", "src", "modules", "LayoutModule.jsx"), "utf8");
  assert.match(m, /if \(pageScaleTexts\(\[\.\.\.elements, base\]\)\.length > 1\) base\.scaleCaption = true;/);
  assert.match(m, /<ScaleHint sel=\{sel\} elements=\{elements\} updateSelected=\{updateSelected\} \/>\s*<Row label=\{tr\("Scale"\)\}/);
  assert.equal(m.match(/<Switch label=\{tr\("Print its scale in the frame"\)\}/g).length, 2, "the plan's and the view's");
});
