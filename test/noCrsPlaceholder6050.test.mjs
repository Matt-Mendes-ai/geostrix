// TASKS.csv #6050 — a project with no CRS holds a placeholder code (EPSG:3156): a .shp with no .prj was said to be in it, and the Georeferencer named it as the
// project's and converted control points typed in another CRS into it. The real window over the real store; made-up points.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { reprojectXY } from "../src/lib/reproject.js";
import { tieFromOrigin } from "../src/lib/localGridTie.js";
import { boundaryCrsTransform } from "../src/lib/boundaryImport.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs";

const B = await buildStore(`export { default as Georef } from "./src/components/GeoreferencerModal.jsx"; export { projectTargetEpsg as RASTER_FRAME } from "./src/lib/projectTarget.js";`);
const events = new EventTarget();
for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) globalThis[k] = events[k].bind(events);
const canvas = () => ({ style: {}, getContext: () => new Proxy({}, { get: (_, k) => (k === "getImageData" ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => ({})), set: () => true }), toDataURL: () => "data:image/png;base64,AA==" });
Object.defineProperty(globalThis, "document", { configurable: true, value: { activeElement: null, body: { appendChild() {}, removeChild() {} }, documentElement: {}, createElement: canvas, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} } });
globalThis.requestAnimationFrame ??= (f) => setTimeout(f, 5); globalThis.cancelAnimationFrame ??= clearTimeout; globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };
globalThis.ImageData ??= class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
globalThis.Image = class { set src(_) { Object.assign(this, { naturalWidth: 100, naturalHeight: 100 }); setTimeout(() => this.onload(), 5); } };
globalThis.URL.createObjectURL ??= () => "blob:1"; globalThis.URL.revokeObjectURL ??= () => {};
const textOf = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(textOf).join("") : (n?.children || []).map(textOf).join(""));

// the window with a 100 x 100 scan and three points; `answer` is the project CRS chosen when it is asked (null: Decide later)
async function open(t, { setup = null, answer = null, xy }) {
  const asked = [], got = [], v = await mount(B);
  const on = (e) => { asked.push(e.detail); if (answer) v.s.setEpsg(answer); e.detail.resolve(answer); };
  window.addEventListener("geostrix-request-project-crs", on); t.after(() => window.removeEventListener("geostrix-request-project-crs", on));
  if (setup) { setup(v.s); await wait(); }
  v.put((s) => React.createElement(B.Georef, { projectEpsg: B.RASTER_FRAME ? B.RASTER_FRAME(s.project) : s.project?.epsg, onClose() {}, onImport: (r) => got.push(r) }));
  const find = (f) => v.root.findAll((n) => f(n.props || {}, n))[0];
  await until(() => find((p) => p.type === "file"), "the window"); find((p, n) => n.type === "input" && p.type === "file").props.onChange({ target: { files: [new File(["x"], "scan.png")], value: "" } });
  await until(() => find((p) => p.onAdd), "the picture");
  for (const [px, py] of [[0, 100], [100, 100], [0, 0]]) { find((p) => p.onAdd).props.onAdd(px, py); await wait(20); }
  const crs = async (c) => { find((p) => p.near && p.mineGrid && p.onChange).props.onChange(c); await wait(80); };
  const type = async () => { for (const [i, label] of ["Easting", "Northing"].entries()) for (let k = 0; k < 3; k++) { v.root.findAll((n) => n.props?.["aria-label"] === label && n.props.allowEmpty)[k].props.onChange(xy[k][i]); await wait(20); } };
  const go = async () => { const b = await until(() => v.root.findAll((n) => n.type === "button" && textOf(n) === "Import" && !n.props.disabled)[0], "Import"); await b.props.onClick({}); await until(() => got.length, "the picture in the project"); return got[0].bbox; };
  return { v, asked, crs, type, go, text: () => textOf(v.root.findAll((n) => typeof n.type === "string")[0]) };
}
const M = [[500000, 6000000], [501000, 6000000], [500000, 6001000]], near = (a, b, by = 0.5) => assert.ok(a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= by), `${a} is not ${b}`);

test("no CRS: control points named in a CRS ask for the project's; the placeholder is neither named nor converted into", async (t) => {
  const w = await open(t, { answer: 32609, xy: M.map(([x, y]) => { const p = reprojectXY(x, y, 32609, 4326); return [p.x, p.y]; }) });
  assert.doesNotMatch(w.text(), /3156/);
  await w.crs("4326"); assert.equal(w.asked.length, 1); assert.match(w.asked[0].reason, /No CRS is set for this project/); assert.equal(w.v.s.project.epsg, 32609);
  await w.type(); near(await w.go(), [500000, 6000000, 501000, 6001000]); assert.equal(w.asked.length, 1, "once in the window");
});
test("no CRS, put off: the numbers stay as typed", async (t) => {
  const w = await open(t, { xy: M });
  await w.crs("32610"); await w.type(); near(await w.go(), [500000, 6000000, 501000, 6001000]);
  assert.equal(w.asked.length, 1); assert.equal(w.asked[0].suggested, 32610); assert.doesNotMatch(w.text(), /3156/); assert.equal(w.v.s.project.crsSet, false);
});
test("no CRS and none named: asked at Import, with where the points are", async (t) => {
  const w = await open(t, { answer: 32609, xy: M });
  await w.type(); assert.equal(w.asked.length, 0); near(await w.go(), [500000, 6000000, 501000, 6001000]);
  assert.deepEqual(w.asked.map((a) => a.points.map((p) => [p.x, p.y])), [M]);
});
test("a project with a CRS: as before, converted, not asked", async (t) => {
  const w = await open(t, { setup: (s) => s.setEpsg(32609), xy: M.map(([x, y]) => { const p = reprojectXY(x, y, 32609, 4326); return [p.x, p.y]; }) });
  assert.match(w.text(), /EPSG:32609/); await w.crs("4326"); await w.type(); near(await w.go(), [500000, 6000000, 501000, 6001000]); assert.equal(w.asked.length, 0);
});
test("a local mine grid: its own numbers as before, never asked; a named CRS goes through the tie", async (t) => {
  const G = [[1000, 2000], [1100, 2000], [1000, 2100]];
  for (const pick of ["", "mine"]) { const w = await open(t, { setup: (s) => s.setLocalGrid("Mine"), xy: G }); if (pick) await w.crs(pick); await w.type(); near(await w.go(), [1000, 2000, 1100, 2100]); assert.equal(w.asked.length, 0); assert.doesNotMatch(w.text(), /3156/); }
  const w = await open(t, { setup: (s) => s.setLocalGridTie(tieFromOrigin({ lx: 1000, ly: 2000, wx: 500000, wy: 6000000, epsg: 32609 })), xy: M });
  await w.crs("32609"); await w.type(); near(await w.go(), [1000, 2000, 2000, 3000]); assert.equal(w.asked.length, 0);
});
test("#6073 what the control points are in: the project's coordinates while it has no CRS, its CRS once it has one", async (t) => {
  for (const [setup, says] of [[null, /Control points are in\s*the project's coordinates(?! ·)/], [(s) => s.setLocalGrid("Mine"), /Control points are in\s*the project's coordinates(?! ·)/], [(s) => s.setEpsg(32609), /Control points are in\s*the project's CRS · EPSG:32609/]]) assert.match((await open(t, { setup, xy: M })).text(), says);
});
test("#6073 the sentence joins in every language, whatever follows", () => {
  for (const l of ["es", "pt", "fr", "ar"]) {
    const L = JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8")), head = L["Control points are in"]; assert.ok(head, l);
    for (const what of ["the project's CRS", "the project's coordinates", "Local mine grid (no CRS)"]) { assert.ok(L[what], `${l}: ${what}`); assert.doesNotMatch(`${head} ${L[what]}`, /(^|\s)(de el|a el|(em|de|por|a) (o|a|os|as)|(en|de|à) (le|les))\s/i, l); }
  }
});
test("a .shp with no .prj: the placeholder is not named; with a project CRS the words are as before", async () => {
  assert.match((await boundaryCrsTransform({ box: [500000, 6000000, 500100, 6000100] })).note, /^neither the file nor the project states a coordinate system: the coordinates were kept as they are, check where it lies$/); // what is then said
  const g = geophysicsSource();
  assert.match(g, /const into = batch\.epsg \|\| projectTargetEpsg\(project\);[^\n]*\n\s*if \(into && name\.endsWith\("\.shp"\)[^\n]*\{ dst: into \}\);/); assert.doesNotMatch(g, /dst: project\?\.epsg \}|target \|\| project\?\.epsg/);
  assert.match(readFileSync(new URL("../src/modules/RasterModule.jsx", import.meta.url), "utf8"), /<GeoreferencerModal\s+projectEpsg=\{projectTargetEpsg\(project\) /);
});
