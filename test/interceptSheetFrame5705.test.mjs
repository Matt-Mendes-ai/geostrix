// TASKS.csv #5705 — the Intercepts table sheet in the sheets' shared frame: the table that was sent, row by row, over as many pages as it needs, each hole's
// direction, a map of the holes, and every note. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { interceptsSheet, refitSheet, sheetSources } from "../src/lib/layoutSheets.js";
import { framedIntercepts, sheetTableFit, holeMapSvg } from "../src/lib/layoutFramedSheets.js";

const A4 = { size: "A4", orientation: "landscape" }, A4P = { size: "A4", orientation: "portrait" }, A3 = { size: "A3", orientation: "landscape" };
const PAGE = { "A4 landscape": [1123, 794], "A4 portrait": [794, 1123], "A3 landscape": [1587, 1123], "A3 portrait": [1123, 1587] }, pageOf = (f) => PAGE[`${f.size} ${f.orientation}`];
const measure = (s, px, bold) => String(s).length * px * (bold ? 0.56 : 0.52);
const columns = ["Hole", "From (m)", "To (m)", "Length (m, downhole)", "Au (g/t)", "Grade × length (g/t × m)", "Metal in the two richest samples (%)"];
const note = "Grades are weighted by length. Grades are uncut: no top cut has been applied. Below detection counts as half the limit. Downhole lengths, not true widths. Screening tool: verify against the assay certificates before reporting.";
const row = (i) => [`MU-${String(i % 9).padStart(3, "0")}`, (10 * i).toFixed(2), (10 * i + 5).toFixed(2), i === 2 ? "5.00 (4.00 sampled)" : "5.00", (40 - i / 4).toFixed(2), (200 - 1.25 * i).toFixed(1), i === 3 ? "—" : String(20 + (i % 60))];
const rows = (n) => Array.from({ length: n }, (_, i) => row(i)), tail = (text) => [text, ...columns.slice(1).map(() => "")];
const table = (n, more) => ({ id: "t1", type: "table", source: "static", from: "Au ≥ 0.3 g/t, dilution ≤ 2 m, min 1 m", title: "Best intercepts: Au ≥ 0.3 g/t", note, columns, align: columns.map((_, i) => (i ? "right" : "left")), rows: [...rows(n), ...(more ? [tail(`… and ${more} more intercept(s), not shown on this sheet`)] : [])], w: 600, x: 60, y: 60 });
const holes = Array.from({ length: 14 }, (_, i) => ({ hole_id: `MU-${String(i).padStart(3, "0")}`, x: 1000 + 40 * i, y: 5000 + 25 * (i % 4), azimuth: 271.34, dip: i === 1 ? 90 : i === 4 ? "" : 60.25 }));
const make = (source, o = {}) => interceptsSheet({ framed: 2, format: A4, credit: "© Made up", source, stamp: 7, projectName: "Made up", holes, measure, ...o }).pages;
const of = (p, id) => p.elements.find((e) => e.id.startsWith(id)), data = (pages) => pages.flatMap((p) => of(p, "table_").rows);

test("every row that was sent is on a page, its cells as they were, with the hole's direction after them", () => {
  for (const [f, n] of [[A4, 12], [A4, 61], [A4P, 61], [A3, 61], [{ ...A3, orientation: "portrait" }, 140]]) {
    const pages = make(table(n), { format: f }), all = data(pages);
    assert.equal(all.length, n);
    all.forEach((r, i) => assert.deepEqual(r.slice(0, -1), row(i)));
    assert.equal(all[0].at(-1), "271.3° / -60.3°"); assert.equal(all[1].at(-1), "— / -90.0°", "a vertical hole has no azimuth"); assert.equal(all[4].at(-1), "—", "a hole without a direction");
    for (const p of pages) { const t = of(p, "table_"), [w, h] = pageOf(f); assert.deepEqual(t.columns.slice(0, 7), columns, "the headings again on each page"); assert.ok(t.x > 0 && t.x + t.w < w); for (const e of p.elements) assert.ok(!(e.h > 0) || e.y + e.h <= h, e.id); }
  }
  assert.equal(make(table(12)).length, 1); assert.ok(make(table(140)).length >= 5);
});

test("'Top N of M' is the rows on the page and the intercepts there are; what follows is counted on", () => {
  const pages = make(table(61, 339)), notes = pages.map((p) => of(p, "table_").note);
  assert.ok(pages.length > 1);
  assert.ok(notes[0].startsWith(`Au ≥ 0.3 g/t, dilution ≤ 2 m, min 1 m. Top ${of(pages[0], "table_").rows.length} of 400 by grade × length. Continued on the next page.`), notes[0]);
  let from = 1;
  pages.forEach((p, i) => { const n = of(p, "table_").rows.length; if (i) assert.ok(notes[i].includes(`Rows ${from}–${from + n - 1} of 400.`), notes[i]); from += n; assert.equal(/Continued on the next page/.test(notes[i]), i < pages.length - 1); assert.ok(notes[i].endsWith(note), "every note on every page"); });
  assert.equal(from - 1, 61);
  const shuffled = { ...table(12), rows: rows(12).reverse() };
  assert.ok(of(make(shuffled)[0], "table_").note.includes("Rows 1–12 of 12."), "a table sorted another way is not called the top");
});

test("a table continued on other pages prints whole, also from the sheet itself after the first ones are gone", () => {
  const first = { ...table(0), rows: [...rows(20), tail("Continued on the next page")] }, second = { ...table(0), id: "t1_1", continues: "t1", note: "", rows: [...rows(50).slice(20), tail("… and 30 more intercept(s), not shown on this sheet")] };
  const src = sheetSources([{ elements: [first] }, { elements: [second] }]), pages = make(src.intercepts, { rest: src.interceptsRest });
  assert.equal(data(pages).length, 50); assert.ok(of(pages[0], "table_").note.includes("of 80 by"));
  const again = sheetSources(pages.map((p) => ({ elements: p.elements }))), second2 = make(again.intercepts, { rest: again.interceptsRest, stamp: 8 });
  assert.deepEqual(data(second2), data(pages)); assert.deepEqual(second2.map((p) => of(p, "table_").note), pages.map((p) => of(p, "table_").note));
});

test("the map marks the table's holes among the others, north up; a project with one hole has one dot", () => {
  const pages = make(table(5)), svg = Buffer.from(of(pages[0], "sheetmap_").src.split(",")[1], "base64").toString();
  assert.equal(svg.match(/r="4"/g).length, 5); assert.equal(svg.match(/r="2.4"/g).length, 9);
  assert.deepEqual(of(pages[0], "legend_").items.map((i) => i[0]), ["Hole in this table", "Other hole"]);
  const one = holeMapSvg([holes[0]], new Set(["MU-000"]), 200, 100);
  assert.ok(/<circle cx="100.0" cy="50.0" r="4"/.test(one.svg)); assert.equal(one.others, false);
  const y = (h) => Number(new RegExp(`cy="([\\d.]+)" r="4"`).exec(holeMapSvg(holes, new Set([h]), 300, 200).svg)[1]);
  assert.ok(y("MU-003") < y("MU-000"), "north is up");
  assert.equal(of(make(table(5), { holes: [] })[0], "sheetmap_"), undefined);
});

test("the grade stands out, the headings take two lines, and nothing is wider than its column", () => {
  const t = of(make(table(12))[0], "table_");
  assert.equal(t.columns[t.bold], "Au (g/t)");
  const f = sheetTableFit({ columns: t.columns, need: t.need, fontPt: t.fontPt, widthPx: t.w - 2, measure });
  assert.ok(f.fits); assert.ok(Math.abs(f.widths.reduce((a, b) => a + b, 0) - (t.w - 2)) < 0.01);
  assert.deepEqual(f.headLines[5], ["Grade × length", "(g/t × m)"]);
  for (let w = 380; w < 900; w += 7) for (const l of sheetTableFit({ columns: ["Hole", "Grade × length (% × m)", "Length (m, downhole)"], need: [5, 4, 4], widthPx: w / 2, measure }).headLines.flat()) assert.equal(l.includes("("), l.includes(")"), `a unit is not broken: ${l}`);
  t.rows.forEach((r) => r.forEach((c, j) => assert.ok(measure(c, f.px, j === t.bold) + 2 * f.pad <= f.widths[j] + 0.01, `${t.columns[j]}: ${c}`)));
  assert.equal(of(make(table(12))[0], "sheetname_").text, "Best gold intercepts");
  assert.equal(of(make({ ...table(12), from: "TREO ≥ 1 %" })[0], "sheetname_").text, "Best TREO intercepts");
});

test("a cell of ones has the room its equal-width digits take on the page", () => {
  const W = { 0: 0.603, 1: 0.398, 2: 0.562, 3: 0.556, 4: 0.615, 5: 0.536, 6: 0.572, 7: 0.512, 8: 0.607, 9: 0.572 }, exo = (t, px) => [...String(t)].reduce((n, c) => n + (W[c] ?? 0.5), 0) * px; // Exo 2's own digits; printed at 0.62 each
  const row = ["H1", "111.11", "117.71", "11.11 (11.11 sampled)", "1.11", "11.1"], columns = ["Hole", "From (m)", "To (m)", "Length (m, downhole)", "Au (g/t)", "Grade × length (g/t × m)"];
  const t = framedIntercepts({ format: { size: "A4", orientation: "portrait" }, source: { type: "table", columns, rows: [row], from: "Au ≥ 0.3 g/t", note: "" }, stamp: 1, measure: exo }).pages[0].elements.find((e) => e.type === "table");
  row.forEach((c, j) => { const printed = [...c].reduce((n, ch) => n + (ch in W ? 0.62 : 0.5), 0); assert.ok(t.need[j] * 1.03 >= printed, `${c}: ${t.need[j]} for ${printed}`); });
});

test("other paper: the page keeps its rows, in smaller type where it must; what no type holds is said, and comes back", () => {
  const ctx = { credit: "© Made up", projectName: "Made up", collars: holes }, sheetOf = (p) => ({ kind: "intercepts", stamp: p.stamp, frame: 2 });
  const small = make(table(61), { format: A4P, measure: undefined })[0], n = of(small, "table_").rows.length, turned = refitSheet(small.elements, sheetOf(small), A4P, A4, ctx), t = turned.elements.find((e) => e.id.startsWith("table_"));
  assert.ok(turned.refitted > 3); assert.equal(t.rows.length, n, "no row between this page and the next is lost"); assert.ok(t.fontPt < 9 && t.fontPt >= 5);
  const back = refitSheet(turned.elements, sheetOf(small), A4, A4P, ctx).elements.find((e) => e.id.startsWith("table_"));
  assert.equal(back.fontPt, 9); assert.equal(back.note, of(small, "table_").note);
  const big = make(table(140), { format: { ...A3, orientation: "portrait" }, measure: undefined })[0], cut = refitSheet(big.elements, sheetOf(big), { ...A3, orientation: "portrait" }, A4, ctx).elements.find((e) => e.id.startsWith("table_"));
  const left = of(big, "table_").rows.length - cut.rows.length;
  if (left > 0) assert.ok(cut.note.includes(`Next ${left} not shown.`) && !/Continued/.test(cut.note), cut.note);
  assert.equal(refitSheet(small.elements, sheetOf(small), A4P, A4P, ctx).refitted, 0);
});

test("the page draws the table: its headings, every cell, the note, and Arabic from the right", async () => {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const out = path.join(mkTemp(path.join(cache, "gs-parts5705-")), "parts.mjs");
  writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "LayoutSheetParts.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx", ".jsx": "jsx" } }).outputFiles[0].contents);
  const { SheetTable, FlowKey } = await import(pathToFileURL(out).href), React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  const t = of(make(table(12), { measure: undefined })[0], "table_"), html = renderToStaticMarkup(React.createElement(SheetTable, { el: t, note: t.note }));
  assert.equal(html.match(/<tr /g).length, 13); for (const r of t.rows) for (const c of r) assert.ok(html.includes(`>${c}</bdi>`), c);
  assert.ok(/<table dir="ltr"/.test(html)); assert.ok(html.includes("not true widths"));
  const ar = renderToStaticMarkup(React.createElement(SheetTable, { el: { ...t, columns: ["ثقب", ...t.columns.slice(1)] }, note: "أطوال" }));
  assert.ok(/<table dir="rtl"/.test(ar) && /<div dir="rtl"[^>]*>أطوال/.test(ar) && /<bdi dir="ltr">24|<bdi dir="ltr">40.00/.test(ar));
  const key = renderToStaticMarkup(React.createElement(FlowKey, { el: { w: 200, h: 60, items: [["Litho", null, { heading: true }], ["AAA", "#112233", { pattern: 601 }], ["BBB", "#445566"]] } }));
  assert.ok(key.includes("background:#112233") && key.includes("background:#445566") && key.includes("Litho") && key.includes("BBB"));
});
