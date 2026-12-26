// TASKS.csv #5705 — a Cross-section sheet reads on paper: grade classes told apart, the lowest one thin, leaders off all writing, holes off the
// elevation marks, end depths apart, a key of what is drawn, an even panel. Made-up numbers.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { sectionSheetData, sheetSectionFit, sheetSectionKey, sheetClassColours, classStep, SHEET_SIDE, SHEET_PAD } from "../src/lib/sectionSheetData.js";
import { assayLegendGroups } from "../src/lib/legendGroups.js";
import { sheetBoxElements } from "../src/lib/sheetFrame.js";
import { sectionSheet } from "../src/lib/layoutSheets.js";
import { M_PER_PAGE_PX } from "../src/lib/captureScale.js";

const PRESETS = [500, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 25000, 50000];
const DARK = ["#fde4c4", "#e49f00", "#7d5300", "#5c3d00", "#4f3400", "#4f3400"]; // a major element's classes as the view seeds them: the last three alike
const LIMITS = [20, 30, 40, 50, 60, 66];
const colourOf = (v) => DARK[LIMITS.findIndex((l) => v <= l)];
const assay = (hole_id, from, to, value) => ({ hole_id, md: (from + to) / 2, color: colourOf(value), label: `Fe: ${value}`, assay: { sym: "Fe", from, to, value, u: "%" } });
const vertical = (hole_id, x, depth, more = {}) => ({ hole_id, trace: [0, 1, 2, 3, 4].map((i) => ({ x, y: 5000, z: 500 - (depth / 4) * i, md: (depth / 4) * i })), ...more });
const holes = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => vertical(`ZZRC-0${i}`, 1040 + 26 * i, i % 3 === 2 ? 52 : 64));
const twins = [vertical("ZZRC-10", 1042, 64), vertical("ZZRC-11", 1145, 58)];
const DATA = {
  section: { ax: 1000, ay: 5000, bx: 1260, by: 5000, azimuth: 90, lengthM: 260, corridor: 25 }, title: "Section through ZZRC-01 (az 90°)",
  holes: [...holes, ...twins],
  points: [...holes, ...twins].flatMap((h, i) => [assay(h.hole_id, 0, 8, 12), assay(h.hole_id, 8, 16, 26), assay(h.hole_id, 16, 24, 36), assay(h.hole_id, 24, 32, 46), assay(h.hole_id, 32, 40, 55), assay(h.hole_id, 40, 48, 61 + (i % 4))]),
  assayLegend: [{ key: "assay_Fe", label: "Fe (%)", grade: true, limits: LIMITS, items: LIMITS.map((l, i) => [i ? `${LIMITS[i - 1]}–${l} %` : `≤ ${l} %`, DARK[i]]) }],
  bestRule: { sym: "Fe", cutoff: 58, includeCutoff: "", dilution: 2, minLength: 0 },
  project: { name: "Made up" },
};

test("class colours: every neighbour a clear step apart, for any number of classes; colours already apart stay", () => {
  for (let n = 2; n <= 10; n++) {
    const got = sheetClassColours(Array(n).fill("#4f3400"));
    assert.equal(got.length, n);
    for (let i = 1; i < n; i++) assert.ok(classStep(got[i - 1], got[i]), `${n} classes: ${got[i - 1]} and ${got[i]}`);
  }
  const fine = ["#c9a06a", "#feb734", "#d29100", "#a06d00", "#714c00"];
  assert.deepEqual(sheetClassColours(fine), fine);
  assert.ok(sheetClassColours(DARK).every((c, i, all) => !i || classStep(all[i - 1], c)));
  assert.ok(parseInt(sheetClassColours(["#fdf0e0", "#a06d00"])[0].slice(5), 16) < 0xe0, "a near-white lowest class is darkened: it is drawn thin");
});

test("the drawing and the key take their colours from one place, by value, and the lowest class is thin", () => {
  const sd = sectionSheetData(DATA);
  assert.equal(sd.classes.length, 6);
  const cols = sd.classes.map((c) => c[1]);
  for (let i = 1; i < cols.length; i++) assert.ok(classStep(cols[i - 1], cols[i]), `${cols[i - 1]} ${cols[i]}`);
  for (const m of sd.marks) assert.ok(cols.includes(m.color));
  const top = sd.marks.filter((m) => m.hole_id === "ZZRC-00").sort((a, b) => a.from - b.from);
  assert.deepEqual(top.map((m) => cols.indexOf(m.color)), [0, 1, 2, 3, 4, 5]); // two classes of one view colour told apart
  assert.deepEqual(top.map((m) => !!m.thin), [true, false, false, false, false, false]);
  const key = sheetSectionKey(sd, "grade").filter((k) => / Fe$/.test(k[0]));
  assert.deepEqual(key.map((k) => k[1]), cols);
  assert.ok(key[0][2].svg.includes('height="3"') && !key[1][2], "the lowest class is a thin bar in the key too");
});

test("the sheet's legend says each class's limit, so a value finds its class", () => {
  const [g] = assayLegendGroups({ assays: [{ hole_id: "a", values: { Fe: 30 } }], assayElements: [{ symbol: "Fe", unit: "%" }], assayVisible: true, assayDisplayElements: ["Fe"], assayStyle: { Fe: { breaks: LIMITS.map((max, i) => ({ max, color: DARK[i] })) } }, asStored: true });
  assert.deepEqual(g.limits, LIMITS);
});

test("the key lists only what is drawn: Projected when something is, the assumed path in words only", () => {
  const whole = sectionSheetData({ ...DATA, holes: [vertical("A", 1100, 60, { runs: [[0, 60]] }), vertical("B", 1200, 60, { assumed: [{ from: 0, to: 60 }] })] });
  assert.ok(!sheetSectionKey(whole, "grade").some((k) => k[0] === "Projected" || k[0] === "Assumed path"));
  const part = sectionSheetData({ ...DATA, holes: [vertical("A", 1100, 60, { runs: [[0, 30]] })] });
  assert.ok(sheetSectionKey(part, "grade").some((k) => k[0] === "Projected"));
});

test("a strip at each side stays free for the elevations", () => {
  const sd = sectionSheetData({ ...DATA, holes: [vertical("A", 1000, 60), vertical("B", 1260, 60)] });
  for (const w of [500, 800, 1100]) {
    const fit = sheetSectionFit(sd, w, 600, PRESETS, 1), k = 1 / (fit.n * M_PER_PAGE_PX);
    assert.ok((0 - fit.lo) * k + SHEET_PAD.x >= SHEET_SIDE && (fit.hi - 260) * k + SHEET_PAD.x >= SHEET_SIDE, `${w}: ${(0 - fit.lo) * k}`);
  }
});

async function load(t) {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "gs-ssr5705-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "sr.bundle.mjs");
  writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "SectionReport.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, define: { "import.meta.env.DEV": "false" }, logLevel: "silent" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default;
  const { renderToStaticMarkup } = await import("react-dom/server");
  return (sd, w = 800, h = 600) => renderToStaticMarkup(React.createElement(SectionReport, {
    data: sd, svgRef: null, contacts: sd.contacts, textFont: sd.textFont, labels: { offsets: {} }, sheet: { w, h, fit: sheetSectionFit(sd, w, h, PRESETS, 1), colour: "grade", marks: sd.marks, rocks: sd.rocks, results: sd.results },
  }));
}

const rect = (x, y, w, h) => ({ x, y, w, h });
const attr = (tag, name) => +new RegExp(` ${name}="([-\\d.]+)"`).exec(tag)[1];
const boxesOf = (svg) => [...svg.matchAll(/<g data-result-box=""[\s\S]*?<\/g>/g)].map(([g]) => {
  const r = /<rect [^>]+>/.exec(g)[0], l = /<line [^>]+>/.exec(g);
  return { ...rect(attr(r, "x"), attr(r, "y"), attr(r, "width"), attr(r, "height")), lead: l && ["x1", "y1", "x2", "y2"].map((n) => attr(l[0], n)) };
});
const depthsOf = (svg) => [...svg.matchAll(/<text data-eoh-text=""[^>]*>([^<]*)<\/text>/g)].map(([tag, text]) => { const fs = attr(tag, "font-size"), w = text.length * fs * 0.52; return { text, ...rect(attr(tag, "x") - w / 2, attr(tag, "y") - fs * 0.75, w, fs * 0.8) }; });
// (turned -90 about the point 6/13 of the size under the baseline)
const namesOf = (svg) => [...svg.matchAll(/<text transform="rotate\(([-\d.]+) [^"]*"[^>]*data-hole-name=""[^>]*>([^<]*)<\/text>/g)].map(([tag, ang, text]) => { const x = attr(tag, "x"), y = attr(tag, "y"), fs = attr(tag, "font-size"), w = text.length * fs * 0.55; return +ang ? rect(x - fs * (6 / 13 + 0.75), y + 6 * fs / 13 - w / 2, fs * 0.8, w) : rect(x - w / 2, y - fs * 0.75, w, fs * 0.8); });
const meets = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const through = ([ax, ay, bx, by], r) => { for (let i = 0; i <= 200; i++) { const x = ax + ((bx - ax) * i) / 200, y = ay + ((by - ay) * i) / 200; if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) return true; } return false; };

test("no leader runs through a box, a name or a depth; a box that cannot stand so is left out and counted", async (t) => {
  const draw = await load(t), sd = sectionSheetData(DATA);
  for (const [w, h] of [[800, 600], [520, 420], [400, 700]]) {
    const svg = draw(sd, w, h), boxes = boxesOf(svg), depths = depthsOf(svg), names = namesOf(svg);
    assert.ok(boxes.length >= 2 && names.length && depths.length, `${w}x${h}: ${boxes.length} boxes`);
    for (const [i, b] of boxes.entries()) {
      for (const [j, o] of boxes.entries()) if (i !== j) { assert.ok(!meets(b, o), `${w}x${h}: boxes ${i} ${j}`); assert.ok(!through(b.lead, o), `${w}x${h}: leader ${i} through box ${j}`); }
      for (const d of depths) { assert.ok(!through(b.lead, d), `${w}x${h}: leader ${i} through ${d.text}`); assert.ok(!meets(b, d), `${w}x${h}: box ${i} on ${d.text}`); }
      for (const n of names) { assert.ok(!through(b.lead, n), `${w}x${h}: leader ${i} through a name ${JSON.stringify(n)}`); assert.ok(!meets(b, n), `${w}x${h}: box on a name`); }
    }
    const rows = sd.results.rows.length;
    if (boxes.length < rows) assert.match(svg, new RegExp(`${rows - boxes.length} more intercepts? not boxed`));
  }
});

test("a leader stays short and off the other boxes' points; past that the box is counted, not drawn", async (t) => {
  const draw = await load(t), sd = sectionSheetData(DATA);
  for (const [w, h] of [[800, 600], [520, 420], [400, 700], [1200, 800]]) {
    const boxes = boxesOf(draw(sd, w, h));
    for (const [i, b] of boxes.entries()) {
      const [ax, ay, bx, by] = b.lead;
      assert.ok(Math.hypot(bx - ax, by - ay) <= Math.max(90, Math.min(w, h) / 4), `${w}x${h}: leader ${i} is ${Math.round(Math.hypot(bx - ax, by - ay))} long`);
      for (const [j, o] of boxes.entries()) if (j > i) assert.ok(!through(o.lead, rect(bx - 4, by - 4, 8, 8)), `${w}x${h}: leader ${j} over the point of box ${i}`);
    }
  }
});

test("an elevation never stands on the direction letters", async (t) => {
  const draw = await load(t), sd = sectionSheetData(DATA);
  for (let h = 300; h <= 760; h += 7) {
    const svg = draw(sd, 700, h);
    const letter = attr(/<text [^>]*text-anchor="start"[^>]*font-weight="700"[^>]*>/.exec(svg)[0], "y");
    const levels = [...svg.matchAll(/(<text [^>]*>)[\d ]+ m<\/text>/g)].map((m) => m[1]).filter((tag) => /text-anchor="(start|end)"/.test(tag) && !/data-/.test(tag));
    for (const tag of levels) assert.ok(attr(tag, "y") - 11 >= letter + 3, `700x${h}: a level at ${attr(tag, "y")}, letters at ${letter}`);
  }
});

test("end depths: under the ring, one where equal holes end together, none on another or on a ring", async (t) => {
  const draw = await load(t), sd = sectionSheetData(DATA), svg = draw(sd);
  const depths = depthsOf(svg), rings = [...svg.matchAll(/<circle data-eoh=""[^>]*>/g)].map(([c]) => rect(attr(c, "cx") - attr(c, "r"), attr(c, "cy") - attr(c, "r"), 2 * attr(c, "r"), 2 * attr(c, "r")));
  for (const [i, d] of depths.entries()) {
    for (const o of depths.slice(i + 1)) assert.ok(!meets(d, o), `${d.text} on ${o.text}`);
    for (const r of rings) assert.ok(!meets(d, r), `${d.text} on a ring`);
  }
  // ZZRC-00 and -10 end together at 64 m: one "64 m" there
  const first = depths.filter((d) => d.text === "64 m" && d.x < attr(/<circle data-eoh=""[^>]*>/.exec(svg)[0], "cx") + 20);
  assert.equal(first.length, 1);
});

test("the sheet draws the lowest class thin and no assumed sleeve", async (t) => {
  const draw = await load(t), sd = sectionSheetData({ ...DATA, holes: holes.map((h, i) => (i ? h : { ...h, assumed: [{ from: 0, to: 64 }] })) }), svg = draw(sd);
  const widths = [...svg.matchAll(/<g data-mark="grade"[^>]*>(?:<polyline [^>]*>(?:<\/polyline>)?)*?<polyline [^>]*stroke="(#[0-9a-f]{6})" stroke-width="([\d.]+)"/g)].map((m) => [m[1], +m[2]]);
  const low = sd.classes[0][1];
  assert.ok(widths.length && widths.every(([c, w]) => (c === low ? w <= 2.5 : w >= 6)), JSON.stringify(widths.slice(0, 8)));
  assert.doesNotMatch(svg, /stroke="#cfd9df"/);
});

test("the panel: the figure's name close under a one-line project name, two rules, the notes at the foot", () => {
  const format = { size: "A4", orientation: "landscape" }, at = (els, id) => els.find((e) => String(e.id).startsWith(id));
  const short = sheetBoxElements({ format, figure: "F", project: "Short name" }), long = sheetBoxElements({ format, figure: "F", project: "A much longer project name that takes two lines" });
  assert.ok(at(short, "sheetname").y - at(short, "title").y <= 32, `${at(short, "sheetname").y - at(short, "title").y}`);
  assert.equal(at(long, "sheetname").y - at(long, "title").y, 50);
  const source = { id: "img", type: "image", src: "data:image/png;base64,AAAA", label: "Section through ZZRC-01 (az 90°)", sectionTabId: "s", sectionAzimuth: 90, verticalExaggeration: 1, naturalW: 1000, naturalH: 600, aspect: 1000 / 600, worldWidthAtCaptureM: 260, sheetData: sectionSheetData(DATA) };
  const { elements } = sectionSheet({ format, source, presets: PRESETS, framed: 2, projectName: "Made up" });
  const rules = elements.filter((e) => String(e.id).startsWith("sheetrule"));
  assert.equal(rules.length, 2);
  assert.ok(rules.every((r) => r.type === "rect" && r.h <= 1.5));
  const look = at(elements, "sheetlook"), notes = at(elements, "sheetmore"), facts = at(elements, "sheetfacts"), key = at(elements, "legend");
  assert.deepEqual([look.text, notes.text, facts.text], ["{sectionlook}", "{sectionnotes}", "{crs}\n{sheetdate}"]);
  assert.ok(rules[0].y < look.y && rules[1].y >= key.y + key.h - 1 && rules[1].y < notes.y && notes.y < facts.y, "the second rule over the notes");
  // a paper change moves boxes, never their words: both ways round hold the same ones, and in a strip the notes follow the look
  const tall = sectionSheet({ format: { size: "A4", orientation: "portrait" }, source, presets: PRESETS, framed: 2, project: "Made up" }).elements;
  const words = (els) => els.filter((e) => e.type === "text").map((e) => `${e.id}=${e.text}`).sort();
  assert.deepEqual(words(tall), words(elements));
  assert.equal(at(tall, "sheetmore").x, at(tall, "sheetlook").x);
  assert.ok(at(tall, "sheetmore").y > at(tall, "sheetlook").y && at(tall, "sheetmore").y <= at(tall, "sheetlook").y + 18);
});
