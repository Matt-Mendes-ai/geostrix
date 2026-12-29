// TASKS.csv #6006 — the line under a listed place as it is drawn: the elevation or the range, the dots, the list to choose from, and Plan grey until a depth is chosen. Made-up cards.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import React from "react";
import TR, { act } from "react-test-renderer";
import { placeDepth } from "../src/lib/evidenceDepth.js";
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules", ".cache");
fs.mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-depth6006-"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const out = path.join(dir, "b.mjs");
fs.writeFileSync(out, (await build({ stdin: { contents: `export { default as DepthLine } from "./src/components/EvidenceOverlayDepth.jsx"; export { default as PlaceRows, PlanButton } from "./src/components/TargetRows.jsx";`, resolveDir: root, sourcefile: "e.js" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react", "react-dom", "three", "lucide-react", "@phosphor-icons/react", "papaparse", "proj4", "xlsx"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty", ".wasm": "empty" }, logLevel: "error" })).outputFiles[0].text);
const L = await import(pathToFileURL(out).href), h = React.createElement;

const grid = { x0: 0, yTop: 20, dx: 10, dy: 10, nx: 3, ny: 3 }, cell = { x: 10, y: 10 }, g9 = (v) => new Float32Array(9).fill(v), up = { shape: "increasing", low: 0, high: 10 };
const gold = (same) => ({ id: "Au", values: g9(9), reach: 100, ...up, pts: [{ x: 10, y: 10, z: 107, value: 9, ...(same ? { same } : {}) }] });
const chg = (v = 9, z = 1) => ({ id: "chg", values: g9(v), ...up, col: { z: g9(z), value: g9(v), block: g9(25), how: "max", name: "Chargeability" } }), soils = { id: "Cu", values: g9(9), ...up };
const about = (id) => ({ short: id === "Au" ? "Au grade" : id, full: `Whole name of ${id}`, unit: id === "Au" ? "g/t" : "" });
const text = (n) => (typeof n === "string" ? n : (n?.children || []).map(text).join(""));
async function draw(d, open, more = {}) { let r; await act(async () => { r = TR.create(h(L.DepthLine, { d, about, inLevel: false, fmt: (v) => String(Math.round(v * 100) / 100), open, onOpen: () => {}, onChoose: () => {}, ...more })); }); return r.root; }
const main = (r) => r.findAll((n) => n.type === "button")[0], ticks = (r) => r.findAll((n) => n.type === "span" && n.props.className === "tl-picked"), dots = (r) => r.findAll((n) => n.type === "i").map((n) => (n.props["data-on"] ? 1 : 0)).join("");

test("disagreeing: the range, three dots of four, and nothing chosen in the list", async () => {
  const picked = [], d = placeDepth(cell, [soils, chg(), gold(), { ...soils, id: "Zn", values: g9(1) }], grid), r = await draw(d, true, { onChoose: (...a) => picked.push(a) });
  assert.equal(text(main(r)), "RL 1–107 m"); assert.equal(ticks(r).length, 0); assert.equal(main(r).props.title, "Choose a depth first"); assert.equal(dots(r), "1110"); assert.match(text(r), /3 of 4/);
  const rows = r.findAll((n) => n.type === "label"), radios = r.findAll((n) => n.type === "input");
  assert.deepEqual(rows.map(text), ["Au gradeRL 107 m ", "chgRL 1 m ", "Cuno depth ", "Znnot high "]); assert.deepEqual(radios.map((x) => x.props.checked), [false, false]);
  await act(async () => { radios[1].props.onChange(); }); assert.deepEqual(picked, [["chg", false]]); assert.doesNotMatch(text(r), /for all places/);
});

test("chosen: that card's elevation, how it was read, and the same card for every place", async () => {
  const picked = [], d = placeDepth(cell, [chg(), gold()], grid, null, [{ x: 10, y: 10, card: "Au", z: 107 }]), r = await draw(d, true, { onChoose: (...a) => picked.push(a) });
  assert.equal(text(main(r)), "RL 107 m"); assert.match(main(r).props.title, /^Whole name of Au: 9 g\/t\nRL 107 m: its most favourable value within 50 m \(0 m away in plan\)$/);
  assert.equal(ticks(r).length, 1); assert.deepEqual([ticks(r)[0].props.title, ticks(r)[0].props.role], ["Picked by hand", "img"]);
  const all = r.findAll((n) => n.type === "button" && /for all places/.test(text(n)))[0]; assert.equal(text(all), "Au grade for all places"); await act(async () => { all.props.onClick(); }); assert.deepEqual(picked, [["Au", true]]);
});

test("one card of three is marked; no depth, the Level's middle and a weak depth are said", async () => {
  let r = await draw(placeDepth(cell, [soils, chg(2), { ...gold(), values: g9(NaN) }], grid), false);
  assert.equal(text(main(r)), "No depth"); assert.ok(r.findAll((n) => n.type === "span" && n.props["data-few"]).length); assert.match(main(r).props.title, /type the target elevation/);
  r = await draw(placeDepth(cell, [soils, chg(2)], grid, { zMin: 80, zMax: 120 }), false); assert.equal(text(main(r)), "RL 100 m · Level"); assert.equal(r.findAll((n) => n.props["data-few"]).length, 0, "of two cards one is not few");
  r = await draw(placeDepth(cell, [gold({ n: 4, lo: 20, hi: 107 })], grid), false); assert.equal(text(main(r)), "RL 107 m(20 to 107)"); assert.equal(ticks(r).length, 0, "nobody picked it"); assert.match(main(r).props.title, /4 samples with equal values: could be RL 20 to 107 m$/);
});

test("a place both picked and uncertain says both, and the list says the range beside that evidence alone", async () => {
  const d = placeDepth(cell, [chg(), gold({ n: 4, lo: 20, hi: 107 })], grid, null, [{ x: 10, y: 10, card: "Au", z: 107 }]), r = await draw(d, true);
  assert.equal(text(main(r)), "RL 107 m(20 to 107)"); assert.equal(ticks(r).length, 1); assert.deepEqual(r.findAll((n) => n.type === "label").map(text), ["Au gradeRL 107 m (20 to 107)", "chgRL 1 m "]);
});

test("Plan waits: grey, reached by the keyboard, and a click opens the list instead", async () => {
  const did = []; let r; const make = (wait) => h(L.PlanButton, { n: 1, title: "x", onClick: () => did.push("plan"), wait });
  await act(async () => { r = TR.create(make(() => did.push("list"))); }); let b = r.root.findByType("button"); assert.equal(b.props["aria-disabled"], true); assert.equal(b.props.disabled, undefined); b.props.onClick();
  await act(async () => { r.update(make(null)); }); b = r.root.findByType("button"); assert.equal(b.props["aria-disabled"], undefined); b.props.onClick(); assert.deepEqual(did, ["list", "plan"]);
});

test("the line wraps where the elevation and the dots do not fit side by side (the default text size, a longer language), never one over the other", () => {
  const css = fs.readFileSync(path.join(root, "src/styles/app.css"), "utf8");
  assert.match(css, /\.tl-depth \{[^}]*flex-wrap: wrap;/); assert.match(css, /\.tl-depths label \{[^}]*flex-wrap: wrap;/); assert.match(css, /\.tl-depths label > span:nth-child\(2\) \{ max-width: calc\(100% - 22px\); \}/); // the list: the whole name, its elevation under it
  assert.match(css, /\.tl-depth > span \{[^}]*flex-shrink: 0; margin-inline-start: auto;/); assert.match(css, /\.tl-depths label > span:last-child > \*, \.tl-places \.tl-depth > button \{ white-space: nowrap; \}/);
  assert.match(css, /\.tl-places \.tl-depth > button \{ display: inline-flex; flex-wrap: wrap;[^}]*max-width: 100%;/); // over 1,000 m the range goes under the elevation
});
