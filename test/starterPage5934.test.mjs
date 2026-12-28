// TASKS.csv #5934 (Codex's usability review of v0.2.47) — a fresh Layout, Plan map, Export PDF gave two pages, the first with only the starter's furniture.
// A sheet made while the open page is the app's own untouched starter takes its place; a page the user made or changed never goes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_LAYOUT_ELEMENTS } from "../src/lib/projectFields.js";
import { refitStarterOf, starterLayout } from "../src/lib/layoutCredits.js";
import { addPagesOnPaper, withPagesAdded } from "../src/lib/pageFormats.js";
import { untouchedStarter } from "../src/lib/starterPage.js";

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const A4 = { size: "a4", orientation: "landscape" }, LONG = "Contains information from a made-up provincial survey. ".repeat(12);
const start = (more = {}) => ({ id: "page_1", name: "Page 1", elements: DEFAULT_LAYOUT_ELEMENTS, ...more });
const but = (id, patch) => start({ elements: DEFAULT_LAYOUT_ELEMENTS.map((e) => (e.id === id ? { ...e, ...patch } : e)) });

test("the app's own first page is an untouched starter: new, read back from a file, and moved up for a long credit", () => {
  assert.equal(untouchedStarter(start(), ""), true);
  assert.equal(untouchedStarter(JSON.parse(JSON.stringify(start())), ""), true, "a saved project");
  assert.equal(untouchedStarter(start({ format: A4 }), ""), true);
  const moved = refitStarterOf(DEFAULT_LAYOUT_ELEMENTS, A4, A4, LONG, "");
  assert.notEqual(moved, DEFAULT_LAYOUT_ELEMENTS); assert.ok(starterLayout(A4, LONG).scale.y < 681);
  assert.equal(untouchedStarter(start({ elements: moved }), LONG), true);
  assert.equal(untouchedStarter(start({ elements: moved }), "another credit"), false, "cannot tell: kept");
});

test("a page the user made or changed is not", () => {
  for (const [why, page] of Object.entries({
    "added with +": start({ name: "Page 2" }), renamed: start({ name: "Figure" }), "another paper": start({ format: { size: "a3", orientation: "landscape" } }), portrait: start({ format: { size: "a4", orientation: "portrait" } }),
    "a one-click sheet": start({ sheet: { kind: "plan" } }), "an atlas page": start({ batch: "atlas_1" }), "a title typed": but("title", { text: "Figure 1" }), "the arrow moved": but("north", { x: 700 }), "the arrow turned": but("north", { rotation: 12 }),
    "the bar's length": but("scale", { meters: 200 }), "the bar tied": but("scale", { boundTo: "v1" }), "the credit's size": but("credits", { fontSize: 9 }), "a colour": but("title", { color: "#123456" }),
    "a text added": start({ elements: [...DEFAULT_LAYOUT_ELEMENTS, { id: "t1", type: "text" }] }), "one removed": start({ elements: DEFAULT_LAYOUT_ELEMENTS.slice(1) }), empty: start({ elements: [] }) })) assert.equal(untouchedStarter(page, ""), false, why);
  assert.equal(untouchedStarter(undefined, ""), false);
});

test("the new pages stand where the starter stood; without one, or with it gone, they go last", () => {
  const a = { id: "a" }, b = { id: "b" }, n = { id: "n" }, m = { id: "m" };
  assert.deepEqual(withPagesAdded([a, b], [n, m], "a"), [n, m, b]);
  assert.deepEqual(withPagesAdded([a, b], [n]), [a, b, n]); assert.deepEqual(withPagesAdded([a, b], [n], "gone"), [a, b, n]);
  const calls = []; addPagesOnPaper((pages, inPlaceOf) => { calls.push([pages.length, inPlaceOf]); return ["x"]; }, () => {}, [{ name: "P" }], A4, "a");
  assert.deepEqual(calls, [[1, "a"]]);
});

test("every way a sheet is made passes it: the four sheets, a snapshot's own page, Best intercepts, an AI app's table, a view with no room; '+' never does", () => {
  const l = read("modules/LayoutModule.jsx"), s = read("lib/store.jsx");
  assert.match(l, /const starterId = untouchedStarter\(activePage && \{ \.\.\.activePage, elements \}, credits\) \? activePage\.id : null;/);
  assert.equal((l.match(/, starterId\);/g) || []).length, 2, "makeSheet and the snapshot's own page"); assert.match(l, /pgs, activePage\?\.format, starterId\)/, "an atlas");
  assert.match(l, /starterFor\(fmt, creditsRef\.current\) \}\]\);/, "+ adds a page beside the starter");
  assert.match(s, /setLayoutPages\(\(p\) => withPagesAdded\(p, withIds, inPlaceOf\)\);/); assert.match(s, /layoutKit\.untouchedStarter\(/, "a 3D view with no room on the starter");
  assert.match(read("components/BestIntercepts.jsx"), /untouchedStarter\(/); assert.match(read("lib/mcpActions.js"), /untouchedStarter\(/);
});

test("Export PDF says how many pages it makes", () => {
  assert.match(readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8"), /store\.layoutPages\.length > 1 \? tr\("Exports the \{n\} Layout pages/, "the top bar's button");
  const l = read("modules/LayoutModule.jsx");
  assert.match(l, /label="Export PDF" tone="output" title=\{pdfTitle\}/);
  assert.match(l, /layoutPages\.length > 1 \? tr\("Export the \{n\} pages as one PDF, each at its own paper size and orientation", \{ n: layoutPages\.length \}\) : tr\("Export the page as a PDF"\)/);
});
