// TASKS.csv #5857 — in Arabic a pair of numbers read backwards: "20 – 45 m" as "45 – 20", "8 / 44" as "44 / 8", a location with its longitude first, "-1" as "1-".
// lib/ltrNumbers.js sets them left to right in the text on the page. The strings themselves never hold a mark, so no file, name, key or search does either.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ltrNumbers, markRun, watchNumbers } from "../src/lib/ltrNumbers.js";
import { noMarks } from "../src/lib/pageText.js";
import { focusInner } from "../src/lib/startChecklistFind.js";
import { ribbonFitKey } from "../src/lib/overflowFit.js";
import { toExportCsv } from "../src/lib/tabular.js";
import { buildStripLogSvgMarkup } from "../src/lib/striplogSvg.js";
import { safeFileName } from "../src/lib/desktop.js";
import { titleCardParts } from "../src/lib/titleCard.js";
import { t, useDictionary, initLanguage } from "../src/lib/i18n.js";

const L = "\u2066", E = "\u2069";
test("#5857 a pair, a range, a size, a location, a signed number and a date are each set left to right, whole", () => {
  for (const s of ["8 / 44", "20–45 m", "12.5 – 30.25 m", "120 × 80 m", "45° → 120°", "1,234 / 5,678", "-1", "−0.21", "+3.4 %", "2026-11-01", "20.0512°S, 147.2210°E", "20.0512° S, 147.2210° E", "8 / 9 / 10", "<0.5–12 ppm"]) {
    assert.equal(ltrNumbers(s), L + s + E, s);
    assert.equal(ltrNumbers(`نطاق ${s} هنا`), `نطاق ${L}${s}${E} هنا`, s);
  }
});

test("#5952 a location with the Arabic comma between its two halves (Project CRS) is one run too", () => {
  const s = "31.0663°S، 122.5594°E";
  assert.equal(ltrNumbers(`موقع المشروع: ${s}`), `موقع المشروع: ${L}${s}${E}`);
  assert.equal(ltrNumbers("الميل 60°، ثم 45 m"), `الميل ${L}60°${E}، ثم 45 m` /* #6046: alone it read "°60" */, "two numbers of a sentence are not joined");
  // the area under the CRS's small map: each number alone, in the sentence's own order (two ranges, not one location); alone after an Arabic word "10.4°S" read "S°10.4"
  assert.equal(ltrNumbers("120°E إلى 126.1°E، 38.1°S إلى 10.4°S"), `${L}120°E${E} إلى ${L}126.1°E${E}، ${L}38.1°S${E} إلى ${L}10.4°S${E}`);
  const ar = JSON.parse(fs.readFileSync(new URL("../src/locales/ar.json", import.meta.url), "utf8"))["Project location: {v}°{v2}, {v3}°{v4}"];
  const line = ltrNumbers(ar.replace("{v}", "31.0663").replace("{v2}", "S").replace("{v3}", "122.5594").replace("{v4}", "E"));
  assert.ok(line.includes(L) && line.indexOf("31.0663") > line.indexOf(L) && line.indexOf("122.5594°E") < line.indexOf(E), line);
});

test("#5857 one number, a hole id, a file name, a version, a scale and a link stay as they are; twice is the same as once", () => {
  for (const s of ["45", "84 %", "0.99 g/t", "WJ-23-45", "DDH-001", "report_2024-11.csv", "v0.245.0", "1:50 000", "https://geostrix.com/a/1-2", "PC1–PC3", ""]) assert.equal(ltrNumbers(s), s, s);
  const once = ltrNumbers("من 20–45 m و 8 / 44"); assert.equal(ltrNumbers(once), once);
});

test("#5857 a pair the translator set left to right already is not marked again", () => {
  for (const s of [`ميل ${L}60° → 120°${E}`, `${L}-1${E}`, `(${L}8 / 44${E})`]) assert.equal(ltrNumbers(s), s);
});

test("#5857 a pair written in pieces ({from}–{to} m) is read as one: the marks go at its two ends", () => {
  assert.deepEqual(markRun(["20", "–", "45", " m"]), [`${L}20`, "–", "45", ` m${E}`]);
  assert.deepEqual(markRun(["نطاق ", "7", "–", "45", " هنا"]), ["نطاق ", `${L}7`, "–", `45${E}`, " هنا"]);
  const same = ["DDH-", "12", " m"]; assert.equal(markRun(same), same); // nothing to do: the page is not touched
});

test("#5857 a translated sentence holds no mark, in Arabic or any other language", async () => {
  try {
    useDictionary("ar", { "{from}–{to} m of {n}": "{from}–{to} m من {n}" });
    assert.equal(t("{from}–{to} m of {n}", { from: 20, to: 45, n: -1 }), "20–45 m من -1");
  } finally { await initLanguage("en"); }
});

test("#5857 the marking is loaded for a right-to-left language only, turned off after it, and leaves figures and left-to-right parts alone", () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8"), i18n = read("../src/lib/i18n.js"), mark = read("../src/lib/ltrNumbers.js");
  assert.match(i18n, /if \(RTL\.has\(current\)\) numbers \?\?= await import\("\.\/ltrNumbers\.js"\)/);
  assert.match(i18n, /numbers\?\.watchNumbers\(RTL\.has\(current\)\)/);
  assert.doesNotMatch(i18n, /^import .*ltrNumbers/m);
  assert.match(mark, /NEVER = "svg, canvas, script, style, textarea, \[contenteditable\]"/);
  assert.match(mark, /getAttribute\("dir"\) !== "ltr"/);
});

test("a tooltip card does not repeat a button's own words because the page's text holds the marks", () => {
  assert.deepEqual(titleCardParts({ title: "Holes 3 / 44", text: ltrNumbers("Holes 3 / 44") }), { heading: "", body: "Holes 3 / 44" });
});

// ---- the page: a small stand-in for the browser's document, enough for lib/ltrNumbers.js
class Txt { constructor(data) { this.nodeType = 3; this.data = data; } get nextSibling() { const k = this.parentElement.childNodes; return k[k.indexOf(this) + 1] || null; } }
class El {
  constructor(tag, attrs = {}, ...kids) { this.nodeType = 1; this.tagName = tag.toUpperCase(); this.attrs = attrs; this.childNodes = kids.map((k) => (typeof k === "string" ? new Txt(k) : k)); this.childNodes.forEach((k) => { k.parentElement = this; }); this.isConnected = true; }
  get firstChild() { return this.childNodes[0] || null; }
  get nextSibling() { const k = this.parentElement.childNodes; return k[k.indexOf(this) + 1] || null; }
  get textContent() { return this.childNodes.map((k) => (k.nodeType === 3 ? k.data : k.textContent)).join(""); }
  hasAttribute(a) { return a in this.attrs; }
  getAttribute(a) { return this.attrs[a] ?? null; }
  matches(sel) { return sel.split(",").map((s) => s.trim()).some((s) => (s[0] === "[" ? s.slice(1, -1) in this.attrs : s.toUpperCase() === this.tagName)); }
  closest(sel) { for (let e = this; e; e = e.parentElement) if (e.matches(sel)) return e; return null; }
}
const textsUnder = (e) => e.childNodes.flatMap((k) => (k.nodeType === 3 ? [k] : textsUnder(k)));
async function onPage(body, fn) {
  const had = [globalThis.document, globalThis.MutationObserver], html = new El("html", {}, body); let tell = null, on = 0;
  globalThis.document = { documentElement: html, body, createTreeWalker: (root) => { const l = textsUnder(root); let i = 0; return { nextNode: () => l[i++] || null }; }, addEventListener: () => { on++; }, removeEventListener: () => { on--; } };
  globalThis.MutationObserver = class { constructor(f) { tell = f; } observe() {} takeRecords() { return []; } disconnect() { tell = null; } };
  try { await fn({ tell: (r) => tell?.(r), listening: () => on, watching: () => !!tell }); } finally { watchNumbers(false); [globalThis.document, globalThis.MutationObserver] = had; }
}

test("#5857 on the page: text is marked, a figure, a typed text, a left-to-right part and a choice whose text is its value are not", async () => {
  const p = new El("p", {}, "نطاق 20–45 m"), parts = ["svg", "textarea"].map((t) => new El(t, {}, "2–98")), typed = new El("div", { contenteditable: "" }, "2–98"), ltr = new El("span", { dir: "ltr" }, "2–98");
  const bare = new El("option", {}, "2–98"), valued = new El("option", { value: "a" }, "2–98");
  await onPage(new El("body", {}, p, ...parts, typed, ltr, new El("select", {}, bare, valued)), ({ tell, watching }) => {
    watchNumbers(true); assert.ok(watching());
    assert.equal(p.textContent, `نطاق ${L}20–45 m${E}`); assert.equal(valued.textContent, `${L}2–98${E}`);
    for (const e of [...parts, typed, ltr, bare]) assert.equal(e.textContent, "2–98", e.tagName);
    p.firstChild.data = "نطاق 30–45 m"; tell([{ type: "characterData", target: p.firstChild, addedNodes: [] }]); // the app writes a new text
    assert.equal(p.textContent, `نطاق ${L}30–45 m${E}`);
    tell([{ type: "characterData", target: p.firstChild, addedNodes: [] }]); assert.equal(p.textContent, `نطاق ${L}30–45 m${E}`); // twice is once
  });
});

test("#5857 another language chosen without a restart: the marks go, the watcher stops, and Arabic again brings them back", async () => {
  const p = new El("p", {}, "20", "–", "45", " m");
  await onPage(new El("body", {}, p), ({ watching, listening }) => {
    watchNumbers(true); assert.equal(p.textContent, `${L}20–45 m${E}`); assert.equal(listening(), 1);
    watchNumbers(false); assert.deepEqual(p.childNodes.map((n) => n.data), ["20", "–", "45", " m"]); assert.ok(!watching()); assert.equal(listening(), 0);
    watchNumbers(true); assert.equal(p.textContent, `${L}20–45 m${E}`);
  });
});

// ---- what reads the page back
const marked = (s) => { const m = ltrNumbers(s); assert.notEqual(m, s, "the text of this test must hold a pair"); return m; };
test("#5857 Find still reaches a control whose label ends in a count", async () => {
  const el = { tagName: "SUMMARY", textContent: marked("الثقوب (8 / 44)"), parentElement: { open: true }, getAttribute: () => null, closest: () => null, focus() { this.focused = true; }, disabled: false };
  assert.equal(await focusInner("الثقوب (8 / 44)", { querySelectorAll: () => [el] }), el); assert.ok(el.focused);
});

test("#5857 a row is not fitted again, and a cautions fold is not renamed, because the page's text holds the marks", () => {
  const band = (s) => ({ querySelectorAll: (q) => (q.includes("label") ? [{ textContent: s }] : []) });
  assert.equal(ribbonFitKey(band(marked("شبكة 2 × 3")), "view", "base"), ribbonFitKey(band("شبكة 2 × 3"), "view", "base"));
  assert.equal(noMarks(marked("نطاق 20–45 m")), "نطاق 20–45 m"); assert.equal(noMarks(null), "");
});

// a new place that reads the page's text must take the marks off (lib/pageText.js), or be listed here with its reason
const PLAIN = { "lib/webLayers.js": "a server's XML", "lib/svgExport.js": "a figure: never marked", "lib/svgCrop.js": "a figure", "lib/svgLazyTitle.js": "a figure's title", "lib/ltrNumbers.js": "makes the marks", "lib/nextStepsNow.js": "the name of a main tab: no numbers", "help/openFolds.js": "one word at a time, and a mark never stands inside a word" };
test("#5857 every place that reads text from the page takes the marks off", () => {
  const src = new URL("../src/", import.meta.url), left = [];
  for (const f of fs.readdirSync(src, { recursive: true }).map((x) => String(x).replaceAll("\\", "/"))) {
    if (!/\.jsx?$/.test(f) || PLAIN[f]) continue;
    fs.readFileSync(new URL(f, src), "utf8").split(/\r?\n/).forEach((l, i) => {
      const code = l.replace(/^\s*\/\/.*$/, ""), reads = code.replace(/\.(textContent|innerHTML|innerText|nodeValue)\s*=(?!=)/g, "");
      if (/\.(textContent|innerText|innerHTML|outerHTML|nodeValue)\b|\bXMLSerializer\b/.test(reads) && !/noMarks\(|titleCardParts\(|plain\(|acceptNode|const textOf =|\(el\.textContent \|\| ""\)\.trim\(\)\)|clean\(|textContent\.trim\(\)\.length <= 120/.test(reads)) left.push(`${f}:${i + 1} ${l.trim().slice(0, 120)}`);
    });
  }
  assert.deepEqual(left, []);
});

test("#5857 no mark in an exported table, figure, file name or saved project, with Arabic on and the page marked", async () => {
  const p = new El("p", {}, "20–45 m");
  try {
    useDictionary("ar", JSON.parse(fs.readFileSync(new URL("../src/locales/ar.json", import.meta.url), "utf8")));
    await onPage(new El("body", {}, p), () => {
      watchNumbers(true); assert.match(p.textContent, /[\u2066\u2069]/);
      const name = t("{from}–{to} m", { from: 20, to: 45 }), rows = [{ hole_id: "H1", range: name, value: -1, at: "2026-11-01" }];
      const svg = buildStripLogSvgMarkup({ holeId: "H1", collars: [{ hole_id: "H1", x: 1, y: 2, z: 3, length: 50 }], layers: { litho: [{ hole_id: "H1", from: 0, to: 50, value: name }] } });
      const files = { table: toExportCsv(rows), figure: typeof svg === "string" ? svg : JSON.stringify(svg), name: safeFileName(name), project: JSON.stringify({ layers: rows }) };
      for (const [k, s] of Object.entries(files)) { assert.ok(s.length > 4 && !/[\u2066\u2069]|\\u206[69]/.test(s), k); }
      assert.ok(files.figure.includes("20–45"));
    });
    // and no sentence of the whole dictionary gets one from the numbers in it (a few hold their own, set by the translator)
    for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(new URL("../src/locales/ar.json", import.meta.url), "utf8")))) if (!/[\u2066\u2069]/.test(v)) assert.ok(!/[\u2066\u2069]/.test(t(k, Object.fromEntries([...k.matchAll(/\{(\w+)\}/g)].map((m) => [m[1], "-1"])))), v);
  } finally { await initLanguage("en"); }
});

test("#5857: a number box keeps its sign in front in Arabic, typed or as an example", () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
  assert.match(read("../src/styles/app.css"), /\[dir="rtl"\] input\[inputmode="decimal"\], \[dir="rtl"\] input\[type="number"\] \{ direction: ltr; text-align: right; \}/);
  assert.match(read("../src/components/NumberInput.jsx"), /type="text" inputMode="decimal"/); // what the rule finds
  assert.match(read("../src/components/DrillProgramSection.jsx"), /<input dir="ltr" value=\{dipsText\}/); // a list of negative dips: plain text
});
