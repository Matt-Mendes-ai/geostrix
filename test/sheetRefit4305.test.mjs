// TASKS.csv #4305 (Kendal review, #4292 item 5; design note docs/ideas/layout-sheet-fitting.md 1.2) — a one-click sheet laid out again when its page changes paper: a Plan map made on A4 and switched
// to Letter kept its plan and legend where A4 put them. page.sheet = { kind, stamp } names the builder; the sheet's own elements whose box still equals what the old paper gave follow the new paper, one the
// user moved or changed stays. SYNTHETIC holes and pictures.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { planSheet, sectionSheet, logSheet, interceptsSheet, refitSheet, sheetLayout, SHEET_FURNITURE } from "../src/lib/layoutSheets.js";
import { refitStarterOf } from "../src/lib/layoutCredits.js";
import { poolLayoutImages, expandLayoutImages } from "../src/lib/layoutImagePool.js";
import { offSheetElements } from "../src/lib/layoutEdges.js";
import { pagePx } from "../src/lib/pageFormats.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const PRESETS = [500, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 15000, 20000, 25000, 50000];
const collars = Array.from({ length: 12 }, (_, i) => ({ hole_id: `DH-${100 + i}`, x: 500000 + (i % 4) * 150, y: 5500000 + Math.floor(i / 4) * 200, z: 300, azimuth: 90, dip: -60, length: 150 }));
const KEY = [["Drilled hole", "#1a2028"], ["Planned hole", "#2f6fe0"]];
const A4 = { size: "a4", orientation: "landscape" }, A3 = { size: "a3", orientation: "landscape" }, LETTER = { size: "letter", orientation: "portrait" };
const geo = (e) => [e.x, e.y, e.w, e.h];
const byId = (els, id) => els.find((e) => e.id === id);
const plan = (format) => planSheet({ format, collars, legendItems: KEY, presets: PRESETS, stamp: 7 }).elements;
const ctx = { collars, presets: PRESETS };

test("a Plan map switched to other paper: the title, the plan and its key follow; the arrow, bar and credit are the starter's (refitStarterOf)", () => {
  const onA4 = plan(A4), want = plan(A3), sheet = { kind: "plan", stamp: 7 };
  const r = refitSheet(onA4, sheet, A4, A3, ctx);
  assert.ok(r.refitted >= 3, String(r.refitted)); // title, plan, legend
  for (const id of ["title", "drillplan_7", "legend_7"]) assert.deepEqual(geo(byId(r.elements, id)), geo(byId(want, id)), id);
  assert.deepEqual([byId(r.elements, "drillplan_7").scale, byId(r.elements, "drillplan_7").centre], [byId(want, "drillplan_7").scale, byId(want, "drillplan_7").centre]);
  for (const id of SHEET_FURNITURE) assert.equal(byId(r.elements, id), byId(onA4, id), `${id} is left to the starter's refit`); // the same object
  // with the starter's refit after it, the page is what the new paper gives, and nothing lies off it
  const credits = [{ id: "credits", type: "text", x: 40, y: 739, w: 1043, text: "Data: a provider" }];
  const full = refitStarterOf([...r.elements, ...credits], A4, A3, "Data: a provider");
  assert.deepEqual(geo(byId(full, "north")).slice(0, 2), geo(byId(want, "north")).slice(0, 2));
  assert.equal(byId(full, "scale").y, byId(want, "scale").y);
  assert.deepEqual(offSheetElements(r.elements, pagePx(A3)), []);
  // Letter portrait: still on the sheet
  assert.deepEqual(offSheetElements(refitSheet(onA4, sheet, A4, LETTER, ctx).elements, pagePx(LETTER)).filter((e) => !SHEET_FURNITURE.has(e.id)), []);
});

test("what the user moved or changed stays; the rest follows", () => {
  const sheet = { kind: "plan", stamp: 7 }, onA4 = plan(A4), want = plan(A3);
  // a legend dragged elsewhere
  const moved = onA4.map((e) => (e.id === "legend_7" ? { ...e, x: e.x - 60, y: e.y + 40 } : e));
  const r = refitSheet(moved, sheet, A4, A3, ctx);
  assert.deepEqual(geo(byId(r.elements, "legend_7")), geo(byId(moved, "legend_7")), "the moved legend stays");
  assert.deepEqual(geo(byId(r.elements, "drillplan_7")), geo(byId(want, "drillplan_7")), "the plan follows");
  // a plan the user resized stays whole (its scale and centre too)
  const resized = onA4.map((e) => (e.id === "drillplan_7" ? { ...e, w: e.w - 100 } : e));
  const r2 = refitSheet(resized, sheet, A4, A3, ctx);
  assert.equal(byId(r2.elements, "drillplan_7"), byId(resized, "drillplan_7"));
  // a scale the user chose: the frame follows the paper and the scale stays
  const rescaled = onA4.map((e) => (e.id === "drillplan_7" ? { ...e, scale: 2500 } : e));
  const r3 = refitSheet(rescaled, sheet, A4, A3, ctx);
  assert.equal(byId(r3.elements, "drillplan_7").scale, 2500);
  assert.deepEqual(geo(byId(r3.elements, "drillplan_7")), geo(byId(want, "drillplan_7")));
  // an element the sheet did not make is never touched
  const own = { id: "note", type: "text", x: 50, y: 50, w: 100, text: "mine" };
  assert.equal(byId(refitSheet([...onA4, own], sheet, A4, A3, ctx).elements, "note"), own);
});

test("nothing to do: the same paper, no sheet, a source that is gone — the elements come back as they are", () => {
  const onA4 = plan(A4);
  assert.equal(refitSheet(onA4, { kind: "plan", stamp: 7 }, A4, A4, ctx).elements, onA4);
  assert.equal(refitSheet(onA4, null, A4, A3, ctx).elements, onA4); // an older page has no sheet: today's behaviour
  assert.equal(refitSheet(onA4.filter((e) => e.type !== "drillplan"), { kind: "plan", stamp: 7 }, A4, A3, ctx).refitted, 0);
  assert.equal(refitSheet(onA4, { kind: "plan", stamp: 99 }, A4, A3, ctx).refitted, 0); // another stamp: no such sheet here
  assert.equal(sheetLayout({ kind: "nope", stamp: 1 }, { format: A4, elements: onA4 }), null);
});

test("the other three sheets refit from their own picture or table copy", () => {
  const sec = { id: "s1", type: "image", label: "Section A", worldWidthAtCaptureM: 800, naturalW: 1600, naturalH: 900, legendItems: KEY, sectionAzimuth: 45, sectionTabId: "t1", src: "data:" };
  const secEls = sectionSheet({ format: A4, source: sec, presets: PRESETS, stamp: 2 }).elements, secWant = sectionSheet({ format: A3, source: sec, presets: PRESETS, stamp: 2 }).elements;
  const r = refitSheet(secEls, { kind: "section", stamp: 2 }, A4, A3, ctx);
  assert.ok(r.refitted >= 2);
  assert.deepEqual(geo(byId(r.elements, "image_2")), geo(byId(secWant, "image_2")));
  const log = { id: "l1", type: "image", label: "Strip log H1", naturalW: 300, naturalH: 1900, aspect: 0.158, depthHeightAtCaptureM: 400, src: "data:", legendItems: KEY };
  const portrait = { size: "a4", orientation: "portrait" }, logWant = logSheet({ format: LETTER, source: log, stamp: 3 }).elements;
  const logR = refitSheet(logSheet({ format: portrait, source: log, stamp: 3 }).elements, { kind: "log", stamp: 3 }, portrait, LETTER, ctx);
  assert.deepEqual(geo(byId(logR.elements, "image_3")), geo(byId(logWant, "image_3")));
  const table = { id: "t", type: "table", source: "static", w: 700, columns: ["Hole", "Grade"], rows: [["H1", "1"]], fontPt: 7 };
  const tEls = interceptsSheet({ format: A4, source: table, stamp: 4 }).elements, tR = refitSheet(tEls, { kind: "intercepts", stamp: 4 }, A4, LETTER, ctx);
  assert.ok(tR.refitted >= 1);
  assert.ok(byId(tR.elements, "table_4").w <= pagePx(LETTER).w - 80);
});

test("the page state round-trips: the store keeps it, a save and a reopen keep it, an undo step holds the same page object", () => {
  const page = { id: "p1", name: "Plan map", elements: plan(A4), sheet: { kind: "plan", stamp: 7 } };
  const back = expandLayoutImages(JSON.parse(JSON.stringify(poolLayoutImages([page, { ...page, id: "p2" }]))));
  assert.deepEqual(back[0].sheet, { kind: "plan", stamp: 7 });
  assert.deepEqual(back[1].sheet, { kind: "plan", stamp: 7 });
  assert.ok(read("src/lib/store.jsx").includes("...(pg.sheet ? { sheet: pg.sheet } : {})"));
  // a step of the undo history holds the pages list by reference, so a page keeps its sheet there as well (layoutPageUndo.js)
  const undoSrc = read("src/lib/layoutPageUndo.js");
  assert.ok(undoSrc.includes("a step holds references to the same page objects"));
});

test("wired: the sheet button stamps the page; a paper change refits it, once, and says so", () => {
  const l = read("src/modules/LayoutModule.jsx");
  assert.match(l, /\[\{ name, elements: res\.elements, sheet: \{ kind, stamp, \.\.\.\(kind === "plan" \|\| kind === "section" \? \{ frame: 2 \} : \{\}\), \.\.\.\(kind === "log" && sheetSrc\.logEnd != null \? \{ end: sheetSrc\.logEnd \} : \{\}\) \} \/\* #4305/);
  assert.match(l, /const sheet = activePage\?\.sheet \|\| null;/);
  assert.match(l, /s = sheet \? refitSheet\(t\.refitted \? t\.elements : prev \|\| \[\], sheet, oldFormat, f, \{ credit, \.\.\.sheetCtx \}\) : null/);
  assert.match(l, /setFormatNote\(r\.refitted \|\| sr\.refitted \? tr\("Refitted to the new paper\."\) : ""\);/);
});
