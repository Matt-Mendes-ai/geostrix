// TASKS.csv #6046 (4) — the box beside a one-click sheet is in the reader's language: its name, key, facts and notes. What the user typed, hole ids,
// codes and data credits stay; a sheet made before keeps its English. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { useDictionary } from "../src/lib/i18n.js";
import { planSheet, sectionSheet, logSheet, interceptsSheet, sectionFactsText, redrawnFigure } from "../src/lib/layoutSheets.js";
import { sectionSheetData } from "../src/lib/sectionSheetData.js";
import { traceCaption } from "../src/lib/drillPlan.js";
import { sheetText, sheetEnglish, sheetDate, METALS, LOG_WORDS } from "../src/lib/sheetText.js";
import { ltrNumbers } from "../src/lib/ltrNumbers.js";
import { PAD_TOP, PAD_BOTTOM } from "../src/lib/stripLogPages.js";

const DICTS = Object.fromEntries(["es", "pt", "fr", "ar"].map((l) => [l, JSON.parse(fs.readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"))]));
const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
test.afterEach(() => useDictionary("en", null));

const presets = [500, 1000, 2000, 5000, 10000], A4 = { size: "A4", orientation: "landscape" }, credit = "Source: Made-up Survey, open data";
const measure = (s, px, bold) => String(s).length * px * (bold ? 0.56 : 0.52);
const holes = [0, 1, 2].map((i) => ({ hole_id: `NB-${i}`, x: 1000 + 200 * i, y: 5000, z: 500, length: 160, azimuth: 270, dip: 60 }));
const plan = () => planSheet({ format: A4, credit, collars: holes, presets, stamp: 1, framed: 2 }).elements;
const sectionSource = (more = {}) => {
  const trace = (x) => [0, 1, 2].map((i) => ({ x: x + 10 * i, y: 5000, z: 500 - 80 * i, md: 80 * i }));
  const sheetData = sectionSheetData({ section: { ax: 1000, ay: 5000, bx: 1400, by: 5000, corridor: 25 }, title: "Section through NB-1 (az 90°)", holes: [{ hole_id: "NB-1", trace: trace(1200), assumed: [{ from: 0, to: 160 }] }], points: [], intervals: [{ hole_id: "NB-1", from: 0, to: 80, color: "#999999", label: "Lithology: BSLT" }], elevationProfile: [{ d: 0, z: 510 }, { d: 400, z: 505 }], plannedHoles: [{ name: "PL-1", trace: trace(1300) }], project: {} });
  return { id: "s", type: "image", label: "Section through NB-1 (az 90°) · Looking N", src: "data:image/svg+xml;base64,AA", naturalW: 900, naturalH: 500, worldWidthAtCaptureM: 500, sectionAzimuth: 90, verticalExaggeration: 1, legendItems: [], sheetData, ...more };
};
const section = (more) => sectionSheet({ format: A4, credit, source: sectionSource(more), presets, stamp: 2, framed: 2 }).elements;
const log = () => {
  const h = 120 + PAD_TOP + 240 * 3 + PAD_BOTTOM, svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -120 620 ${h}" width="620" height="${h}"><rect width="10" height="10"/></svg>`;
  return logSheet({ framed: 2, format: { ...A4, orientation: "portrait" }, credit, stamp: 3, holes, measure, source: { id: "l", type: "image", label: "Strip log — NB-1", src: `data:image/svg+xml;base64,${btoa(svg)}`, naturalW: 620, naturalH: h, depthHeightAtCaptureM: h / 3, w: 300, h: 300, keyDrawn: true, logSheet: { holeId: "NB-1", facts: { at: "E 1000.0, N 5000.0", eoh: 240 }, key: [["BSLT — basalt", "#889"]] } } }).pages[0].elements;
};
const table = (from = "Au ≥ 0.3 g/t") => interceptsSheet({ framed: 2, format: A4, credit, stamp: 4, holes, measure, source: { id: "t", type: "table", source: "static", from, note: "", columns: ["Hole", "From (m)", "To (m)", "Au (g/t)"], rows: [["NB-1", "0.00", "5.00", "9.1"]], w: 600 } }).pages[0].elements;
const texts = (els) => els.filter((e) => e.type === "text").map((e) => e.text), key = (els) => els.find((e) => e.type === "legend").items.map((i) => i[0]);

test("#6046 (4) in Spanish: the four boxes", () => {
  useDictionary("es", DICTS.es);
  assert.ok(texts(plan()).includes("Plano de sondajes {scale}"));
  assert.deepEqual(key(plan()), ["Collar", "Sondaje"]);
  const s = section();
  assert.ok(texts(s).includes("Sección transversal en NB-1"));
  assert.equal(sectionFactsText(s), "Mirando al N (0°)\nsin exageración vertical\nsondajes a ±25 m\n1 sondaje con traza supuesta");
  assert.deepEqual(key(s), ["Sondaje", "Sondaje planificado", "Superficie del terreno", "BSLT"]);
  const l = texts(log());
  assert.ok(l.includes("Registro del sondaje NB-1"));
  assert.ok(l.includes("Collar E 1000.0, N 5000.0\nAzimut 270.0°, inclinación -60.0°, Prof.\u00a0final\u00a0240.0\u00a0m\nProfundidad 0–240.0 m a lo largo del sondaje\nPágina 1 de 1 · GeoStrix"), l.join("|"));
  assert.ok(texts(table()).includes("Mejores intersecciones de oro"));
  assert.deepEqual(key(table()), ["Sondaje de esta tabla", "Otro sondaje"]);
  assert.ok(texts(table("As ≥ 100 ppm")).includes("Mejores intersecciones de As"), "no plain word: the symbol");
});

test("#6046 (4) in every language no English is left in the boxes, and ids, codes and credits stay", () => {
  const english = () => [plan(), section(), log(), table()].map((els) => [...texts(els), ...key(els), sectionFactsText(els)].filter((t) => t && !/^\{/.test(t)));
  const en = english().flat();
  for (const [lang, d] of Object.entries(DICTS)) {
    useDictionary(lang, d);
    const said = english().flat();
    said.forEach((t, i) => (/^(BSLT|Collar$|BSLT — basalt)/.test(en[i]) ? null : assert.notEqual(t, en[i], `${lang}: ${t}`)));
    const all = said.join("\n");
    for (const kept of ["NB-1", "BSLT", "E 1000.0, N 5000.0"]) assert.ok(all.includes(kept), `${lang}: ${kept}`);
    assert.doesNotMatch(all, /\b(hole|holes|intercepts|Looking|Drill|Depth|Page \d+ of|dip|EOH|Ground|Other)\b/, lang);
  }
});

test("#6046 (4) the plan's notes and the date", () => {
  const o = { surveyed: 3, straight: 2, one: 1, planned: 2, plannedDeviated: 1, method: "minimumCurvature" };
  for (const [lang, d] of Object.entries(DICTS)) {
    useDictionary(lang, d);
    const said = traceCaption(o, sheetText);
    assert.doesNotMatch(said, /\b(hole|survey|curvature|straight|planned)\b/i, lang);
    for (const n of [2, 1]) assert.ok(said.includes(String(n)));
    assert.equal(traceCaption(o), traceCaption(o, sheetEnglish)); assert.match(traceCaption(o), /^Traces along the downhole surveys \(minimum curvature\); 1 hole\(s\)/, "an ordinary drill plan stays as it is");
    const date = sheetDate(new Date(2026, 11, 24));
    assert.match(date, /^24 .*2026$/); assert.doesNotMatch(date, /Dec\b/);
  }
  const plans = read("components/DrillPlanElement.jsx");
  assert.match(plans, /method \}, sheetTextOf\(el\)\);/); assert.match(plans, /sheetTextOf\(el\)\("Grid \{v\}"/); assert.match(plans, /sheetTextOf\(el\)\("\{n\} hole\(s\) without a label: \{ids\}"/);
});

test("#6046 (4) a sheet made before keeps its English, also when it is drawn again", () => {
  const els = section().map(({ letters, ...e }) => e);
  useDictionary("es", DICTS.es);
  assert.match(sectionFactsText(els), /^Looking N \(0°\)\nno vertical exaggeration\nholes within/);
  assert.deepEqual(key(redrawnFigure(els, els.find((e) => e.type === "image").id, { flip: true }, presets)), ["Drill hole", "Planned hole", "Ground surface", "BSLT"]);
});

test("#6046 (4) the user's own section name stays", () => {
  useDictionary("fr", DICTS.fr);
  assert.ok(texts(section({ label: "Main zone, east · Looking N" })).includes("Main zone, east"));
});

test("#6046 (4) in Arabic the degree sign stays behind its number, and the facts part with the Arabic comma", () => {
  useDictionary("ar", DICTS.ar);
  const facts = texts(log()).find((t) => t.includes("240.0"));
  assert.match(facts, /270\.0°، .*-60\.0°، /u); assert.doesNotMatch(facts.split("\n")[1], /,/);
  assert.equal(ltrNumbers("السمت 270.3°، الميل -60.3°"), "السمت \u2066270.3°\u2069، الميل \u2066-60.3°\u2069");
  assert.equal(ltrNumbers("10.4°S"), "\u206610.4°S\u2069"); assert.equal(ltrNumbers("سمت 90°–120°"), "سمت \u206690°–120°\u2069");
});

test("#6046 (4) every phrase of the boxes is in the four dictionaries, with its {parts}", () => {
  const files = ["components/DrillPlanElement.jsx", "components/StripLog.jsx", "modules/LayoutModule.jsx", ...["drillPlan", "layoutFramedSheets", "layoutSheets", "sectionReport", "sectionSheetData"].map((f) => `lib/${f}.js`)];
  const said = files.flatMap((f) => [...read(f).matchAll(/\b(?:sheetText|sheetTextOf\(\w+\))\("((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`)));
  assert.ok(said.length > 40, String(said.length));
  const parts = (t) => [...t.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();
  for (const [lang, d] of Object.entries(DICTS)) for (const k of new Set([...said, ...Object.values(METALS), ...LOG_WORDS])) { assert.ok(d[k], `${lang}: ${k}`); assert.equal(parts(d[k]), parts(k), `${lang}: ${k}`); }
});
