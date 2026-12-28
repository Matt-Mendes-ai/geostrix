// TASKS.csv #5976 — Maps > GeoTIFF / GXF was steps with a bar, Next and Back: a filter was two presses from the list of rasters and the bar took the top of a narrow panel. It is three
// cards now: Import, Filter and the rasters, each one click away; one is open at a time. Every control is still there. The real panel over the real store; made-up grids.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";

const B = await buildStore(`export { default as Rasters } from "./src/modules/RasterModule.jsx";`);
const events = new EventTarget(); for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) globalThis[k] = events[k].bind(events); // a card's icon asks for the filter through one
globalThis.document ??= { activeElement: null, body: {} };
globalThis.document.createElement = () => ({ getContext: () => ({ putImageData() {}, createImageData: (w, h) => ({ data: new Uint8ClampedArray(4 * w * h) }) }), toDataURL: () => "data:image/png;base64,AA==" });
globalThis.ImageData ??= class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
const values = (n = 16) => Buffer.from(Float32Array.from({ length: n * n }, (_, i) => Math.sin(i / 7) * 40 + i / 9).buffer).toString("base64");
const grid = (name, more = {}) => ({ name, bbox: [0, 0, 1600, 1600], dataUrl: "", surveyMethod: "mag", units: "nT", grid: { nx: 16, ny: 16, x0: 50, yTop: 1550, dx: 100, dy: 100, values: values(), valid: 256 }, ...more });
const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));
const panel = async (v) => {
  v.put(() => React.createElement(B.Rasters, { embedded: true })); await wait();
  const all = (f) => v.root.findAll((n) => typeof n.type === "string" && f(n));
  const body = (key) => all((n) => n.props["data-step-body"] === key)[0];
  const heads = () => all((n) => n.type === "button" && n.props["aria-expanded"] != null && n.props.className === "cp-head");
  return { all, body, heads, head: (re) => heads().find((n) => re.test(words(n))), shown: () => ["import", "filter", "rasters"].filter((k) => !body(k).findAll((n) => n.props.className === "cp-body")[0].props.hidden),
    button: (re, at) => (at || v.root).findAll((n) => n.type === "button" && re.test(words(n)))[0] };
};

test("no raster yet: Import is open with its CRS and its button; no step bar, no Next or Back", async () => {
  const v = await mount(B), p = await panel(v);
  assert.equal(p.all((n) => n.props.role === "tablist" || n.props.role === "tab").length, 0);
  assert.ok(!p.button(/^(Next|Back|← Back|Next →)/));
  assert.deepEqual(p.shown(), ["import", "rasters"]); assert.ok(p.button(/^Import a grid…$/)); assert.match(words(p.body("rasters")), /No rasters imported yet\./);
  assert.match(words(p.body("filter")), /No grid to filter yet\./);
});

test("with rasters: the list is open, Import and Filter are one line each over it, one click away; opening one folds the other two", async () => {
  const v = await mount(B); v.s.addRaster(grid("Mag")); v.s.addRaster(grid("Mag")); await wait();
  const p = await panel(v); assert.deepEqual(p.shown(), ["rasters"]);
  assert.deepEqual(p.heads().map((n) => words(n)).slice(0, 2), ["Import", "FilterMag"], "over the list, however long it is; the filter's line says which grid");
  p.head(/^Filter/).props.onClick(); await wait(); assert.deepEqual(p.shown(), ["filter"]); assert.ok(p.button(/^Compute the filtered grid$/, p.body("filter")));
  p.head(/^Rasters/).props.onClick(); await wait(); assert.deepEqual(p.shown(), ["rasters"]);
  p.head(/^Import/).props.onClick(); await wait(); assert.deepEqual(p.shown(), ["import"]);
});

test("a card's filter icon opens the filter on that grid; a run folds the cards and shows what it added; the list is one click away", async () => {
  const v = await mount(B); v.s.addRaster(grid("Mag A")); v.s.addRaster(grid("Mag B")); await wait();
  const p = await panel(v), icons = p.all((n) => n.type === "button" && /filter/i.test(n.props["aria-label"] || n.props.title || "") && n.props.className !== "cp-head");
  assert.ok(icons.length >= 2, "an icon on each card"); icons.at(-1).props.onClick({ stopPropagation() {} }); await wait();
  assert.deepEqual(p.shown(), ["filter"]); const picked = p.body("filter").findAll((n) => n.type === "select")[0]; assert.equal(v.s.rasters.find((r) => r.id === picked.props.value)?.name, icons.length && "Mag B");
  p.body("filter").findAll((n) => n.type === "select")[1].props.onChange({ target: { value: "tilt" } }); await wait();
  p.button(/^Compute the filtered grid$/).props.onClick(); await until(() => v.s.rasters.length === 3 && p.body("result"), "the filtered grid"); await wait();
  assert.deepEqual(p.shown(), []); assert.match(words(p.body("result")), /Added "Mag B — Tilt derivative"/);
  p.head(/^Rasters/).props.onClick(); await wait(); assert.deepEqual(p.shown(), ["rasters"]); assert.match(words(p.body("rasters")), /Tilt derivative/);
});
