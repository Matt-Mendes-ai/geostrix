// TASKS.csv #6091, #6094 (Matt, 2026-12-30: "Build as drawn") — a report page on a sheet says when the project changed since, and "Make it again" puts today's report into the same pages: what the person
// typed, moved, added or deleted there stays. Every page after the first carries a line of its own. Made-up models and ids only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { build } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), dir = mkTemp(path.join(tmpdir(), "report6091-"));
await build({ stdin: { resolveDir: root, loader: "jsx", contents: `
  export * as S from "./src/lib/reportSheet.js"; export * as F from "./src/components/reportFacts.js"; export { useDictionary } from "./src/lib/i18n.js"; export { withCreditPages } from "./src/lib/creditLine.js"; export { originOf } from "./src/lib/evidenceDepth.js";` },
  bundle: true, format: "esm", platform: "node", outfile: path.join(dir, "b.mjs"), jsx: "automatic", loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".woff2": "dataurl" }, logLevel: "error", define: { "import.meta.env": "{}" }, banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } });
const { S, F, useDictionary, withCreditPages, originOf } = await import(pathToFileURL(path.join(dir, "b.mjs")).href);

const measure = (s, px, bold) => String(s).length * px * (bold ? 0.6 : 0.5), measureOf = () => measure, A4 = { size: "a4", orientation: "landscape" }, FOOT = 794 - 40;
const models = (n, more = "") => ({ part: "models", title: "Models", columns: ["Model", "Read first", "Made on", "Made from"], align: ["left", "left", "left", "left"], wrapCols: [0, 1, 2, 3], rows: Array.from({ length: n }, (_, i) => [`Model ${i + 1}`, `-${more}`, "Dec 20, 2026", "-"]) });
const holes = (n, more = "") => ({ part: "holes", title: "Planned holes: metres", columns: ["Hole", "Easting"], align: ["left", "right"], wrapCols: [], rows: Array.from({ length: n }, (_, i) => [`PLAN-${i + 1}`, `${i}${more}`]) });
const now = (tables, basis = "1:b") => ({ tables, basis, from: "Project report", credit: "© Made up", measureOf, line: (n, of) => `Models and planned holes, December 30, 2026.${of > 1 ? ` Page ${n} of ${of}.` : ""}`, head: (n, of) => `Made up · Dec 30, 2026 · Page ${n} of ${of} · Not a resource estimate` });
const RUN = 1790000000001;
const report = (tables, basis = "1:a") => { const n = now(tables, basis); return withCreditPages(S.reportPages({ ...n, line: (k, of) => n.line(k, of).replace("30", "20"), format: A4, stamp: RUN, measure }).map((p, i) => ({ id: `p${i}`, name: `Report ${i}`, format: A4, ...p })), n.credit, A4); };
const again = (pages, tables) => S.reportAgain(pages, String(RUN), { ...now(tables), stamp: 1790000000999 });
const tablesOf = (pages, part) => pages.flatMap((p) => p.elements.filter((e) => e.type === "table" && (!part || e.part === part))), texts = (p) => p.elements.filter((e) => e.type === "text").map((e) => e.text);
const inside = (pages) => { for (const p of pages) { const t = p.elements.filter((e) => e.type === "table").sort((a, b) => a.y - b.y).map((e) => { const h = S.tableHeights(e, e.w, measure, e.fontPt); return [e.y, e.y + h.head + h.rows.reduce((a, b) => a + b, 0)]; }); t.forEach(([, end], i) => assert.ok(end <= Math.min(FOOT, t[i + 1]?.[0] ?? FOOT), `${p.id}: ${end}`)); } };

test("every page after the first has its own line; the first says how many there are; one page alone says neither", () => {
  const pages = report([models(3), holes(80)]); assert.ok(pages.length > 2); const n = pages.length;
  assert.ok(texts(pages[0])[0].endsWith(`Page 1 of ${n}.`)); pages.slice(1).forEach((p, i) => { assert.equal(texts(p)[0], `Made up · Dec 30, 2026 · Page ${i + 2} of ${n} · Not a resource estimate`); assert.ok(p.elements.find((e) => e.type === "table").y > p.elements.find((e) => e.type === "text").y + 12); });
  assert.deepEqual(texts(report([models(3)])[0]).filter((s) => /Page/.test(s)), []); inside(pages);
  for (const p of pages) for (const e of p.elements.filter((x) => x.type === "text" && x.id !== "credits")) assert.equal(e.made, e.text, "marked as GeoStrix's own (#6089)");
});

test("a table that fits on a page is not split over two, and no page starts with one last row", () => {
  const one = report([models(18), holes(18)]); assert.equal(one.length, 2); assert.deepEqual(one.map((p) => tablesOf([p]).map((t) => t.rows.length)), [[18], [18]]);
  for (let n = 25; n < 70; n++) for (const t of tablesOf(report([holes(n)])).slice(1)) assert.ok(t.rows.length > 1, `${n} rows`);
});

test("nothing moved or added: laid out as new, in the same pages, with the titles, the notes and the looks as they are now", () => {
  const pages = report([models(3), holes(5)]), t = tablesOf(pages, "models")[0]; Object.assign(t, { title: "My models", note: "Checked by me.", zebra: true, frameWidth: 0, color: "#123456" });
  const r = again(pages, [models(6, " new"), holes(5)]), m = tablesOf(r.pages, "models")[0];
  assert.deepEqual([m.title, m.note, m.zebra, m.frameWidth, m.color, m.rows.length, m.basis, m.id], ["My models", "Checked by me.", true, 0, "#123456", 6, "1:b", t.id]); assert.equal(m.rows[0][1], "- new");
  assert.deepEqual(r.pages.map((p) => [p.id, p.name]), [["p0", "Report 0"]]); assert.ok(tablesOf(r.pages, "holes")[0].y > tablesOf(pages, "holes")[0].y, "the next table makes room"); assert.ok(texts(r.pages[0])[0].includes("December 30"), "today's line");
  assert.equal(r.pages[0].elements.filter((e) => e.text === "{credits}").length, 1); inside(r.pages); assert.equal(pages[0].elements.includes(t), true, "the old pages are not touched: one undo brings them back"); assert.equal(t.rows.length, 3);
});

test("a report that needs more pages gets them after its last one; one that needs fewer gives them back; other pages stay where they are", () => {
  const before = { id: "map", name: "Map", elements: [{ id: "x", type: "text", text: "hi" }] }, after = { id: "sec", name: "Section", elements: [] }, small = report([holes(5)]);
  const big = again([before, ...small, after], [holes(90)]); assert.deepEqual([big.pages[0], big.pages.at(-1)], [before, after]); assert.ok(big.pages.length > 4); assert.equal(tablesOf(big.pages).reduce((n, t) => n + t.rows.length, 0), 90); inside(big.pages);
  for (const p of big.pages.slice(1, -1)) assert.ok(p.elements.some((e) => e.text === "{credits}"), "the credit is on every page"); assert.equal(new Set(big.pages.map((p) => p.id)).size, big.pages.length);
  const back = again(big.pages, [holes(5)]); assert.deepEqual(back.pages.map((p) => p.id), ["map", "p0", "sec"]); assert.equal(back.first, "p0"); assert.doesNotMatch(texts(back.pages[1]).join(), /Page/);
});

test("a table moved, one made narrower, an arrow and a text of the person's: all stay where they are; what no longer fits goes on on a page after", () => {
  const pages = report([models(3), holes(5)]), m = tablesOf(pages, "models")[0], h = tablesOf(pages, "holes")[0], arrow = { id: "a", type: "arrow", x: 300, y: 600, w: 80 }, own = { id: "t", type: "text", x: 60, y: 700, w: 300, text: "For the board" };
  Object.assign(h, { x: 120, y: 380, w: 600 }); pages[0].elements.push(arrow, own); pages[0].elements.find((e) => e.part === "line").text = "My own line";
  const r = again(pages, [models(4), holes(60)]), first = r.pages[0], h1 = first.elements.find((e) => e.part === "holes"), more = tablesOf(r.pages.slice(1), "holes");
  assert.deepEqual([h1.x, h1.y, h1.w], [120, 380, 600]); assert.ok(first.elements.includes(arrow) && first.elements.includes(own), "the same elements"); assert.ok(texts(first).includes("My own line"));
  assert.ok(more.length > 0); assert.deepEqual([h1, ...more].flatMap((t) => t.rows.map((x) => x[0])), holes(60).rows.map((x) => x[0]), "every row once, in order"); assert.equal(new Set(tablesOf(r.pages).map((t) => t.id)).size, tablesOf(r.pages).length);
  const hh = S.tableHeights(h1, 600, measure, h1.fontPt); assert.ok(h1.y + hh.head + hh.rows.reduce((a, b) => a + b, 0) <= 600, "above the arrow"); assert.match(texts(r.pages[1])[0], /Page 2 of \d/); assert.equal(first.elements.find((e) => e.part === "models").y, m.y);
  const twice = again(r.pages, [models(4), holes(60)]); assert.deepEqual(twice.pages.map((p) => p.elements.length), r.pages.map((p) => p.elements.length), "made again: the same pages"); assert.deepEqual(tablesOf(twice.pages, "holes").flatMap((t) => t.rows.map((x) => x[0])), holes(60).rows.map((x) => x[0]));
});

test("a note typed under a table that has another right below it takes no row off it", () => {
  const pages = report([models(3), holes(5)]); tablesOf(pages, "models")[0].note = "Checked by me."; tablesOf(pages, "holes")[0].x += 30;
  const r = again(pages, [models(3), holes(5)]); assert.deepEqual([r.pages.length, tablesOf(r.pages, "models").map((t) => t.rows.length), tablesOf(r.pages, "models")[0].note], [1, [3], "Checked by me."]);
});

test("one line more in a table takes no row off it while there is room above the next one", () => {
  const long = (n) => { const t = models(2); t.rows[0][1] = "word ".repeat(n).trim(); return t; }, pages = report([long(35), holes(3)]), tall = (t) => S.tableHeights(t, 1043, measure).rows; tablesOf(pages, "holes")[0].x += 30;
  assert.equal(tall(long(51))[0] - tall(long(35))[0], 15, "one line more"); const grown = long(51);
  const r = again(pages, [grown, holes(3)]), t = tablesOf(r.pages, "models"), low = tablesOf(r.pages, "holes")[0].y;
  assert.deepEqual([r.pages.length, t.map((x) => x.rows.length), low], [1, [2], tablesOf(pages, "holes")[0].y]);
});

test("a table the person deleted stays deleted; a part the report did not have is added; one it has no more is taken away", () => {
  const gone = report([models(3), holes(5)]); gone[0].elements = gone[0].elements.filter((e) => e.part !== "models"); assert.deepEqual(tablesOf(again(gone, [models(4), holes(5)]).pages).map((t) => t.part), ["holes"]);
  const added = again(report([models(3)]), [models(3), holes(5)]); assert.deepEqual(tablesOf(added.pages).map((t) => t.part), ["models", "holes"]);
  const moved = report([models(3)]); tablesOf(moved)[0].y += 40; const r = again(moved, [models(3), holes(5)]); assert.deepEqual(tablesOf(r.pages).map((t) => t.part), ["models", "holes"]); inside(r.pages);
  const both = report([models(3), holes(5)]); tablesOf(both, "models")[0].y += 5; assert.deepEqual(tablesOf(again(both, [models(3)]).pages).map((t) => t.part), ["models"]);
});

test("a page left without a table goes only when nothing of the person's is on it", () => {
  const long = () => { const p = report([holes(60)]); p[0].elements.find((e) => e.type === "table").x += 10; return p; }, bare = again(long(), [holes(5)]); assert.equal(bare.pages.length, 1);
  const kept = long(); kept[1].elements.push({ id: "pic", type: "image", x: 60, y: 300, w: 200 }); const r = again(kept, [holes(5)]); assert.deepEqual(r.pages.map((p) => p.id).slice(0, 2), ["p0", "p1"]); assert.ok(r.pages[1].elements.some((e) => e.id === "pic")); assert.equal(tablesOf(r.pages).length, 1);
});

test("a report page made before this has no record: it is not called out of date, and it can be made again", () => {
  const old = [{ id: "o", name: "Project report", format: A4, elements: [{ id: "title", type: "title", x: 40, y: 30, w: 1043, text: "{project}" }, { id: `text_${RUN}`, type: "text", x: 40, y: 64, w: 1043, fontSize: 12, text: "Models and planned holes, December 20, 2026. Not a resource estimate: no volumes, tonnes or mean grades." },
    { id: `table_${RUN}_0_0`, type: "table", report: true, title: "Models", columns: ["Model", "Made from", "Limit"], align: ["left", "left", "left"], wrapCols: [1, 2], rows: [["Model 1", "x", "-"]], x: 40, y: 110, w: 1043, fontPt: 9 }, { id: `table_${RUN}_1_0`, type: "table", report: true, title: "Bohrungen", columns: Array(9).fill("c"), align: Array(9).fill("left"), wrapCols: [], rows: [Array(9).fill("v")], x: 40, y: 220, w: 1043, fontPt: 9 }] }];
  assert.deepEqual(S.reportsOn(old), [{ run: String(RUN), basis: null, pages: ["o"] }]); assert.deepEqual(F.outdated(old, "1:b"), []);
  const line = (n, of) => `Models and planned holes, December 30, 2026. Not a resource estimate: no volumes, tonnes or mean grades.${of > 1 ? ` Page ${n} of ${of}.` : ""}`, r = S.reportAgain(old, String(RUN), { ...now([models(3), holes(4)]), line, stamp: 5 });
  assert.deepEqual(tablesOf(r.pages.slice(0, 1)).map((t) => [t.part, t.title, t.y]), [["models", "Models", 110], ["holes", "Bohrungen", 220]], "where they were (it cannot be known that nobody moved them); a title that is not GeoStrix's stays"); assert.deepEqual(tablesOf(r.pages, "models").flatMap((t) => t.rows.map((x) => x[0])), ["Model 1", "Model 2", "Model 3"], "what has no room there goes on on the next page"); inside(r.pages); assert.ok(texts(r.pages[0])[0].includes("December 30")); assert.equal(S.reportsOn(r.pages)[0].basis, "1:b");
  assert.equal(S.reportKey({ type: "table", source: "collars" }), null); assert.equal(S.reportAgain(old, "77", now([models(1)])), null, "no such report");
});

test("a copy the person made of a report's table is made again with it", () => {
  const pages = report([models(3)]), t = tablesOf(pages)[0], page = { id: "c", name: "Mine", format: A4, elements: [{ ...t, id: "table_copy", x: 200, y: 300, w: 500, title: "Copy" }] };
  const r = again([...pages, page], [models(4)]), c = r.pages.find((p) => p.id === "c").elements.find((e) => e.type === "table"); assert.deepEqual([c.id, c.x, c.y, c.w, c.title, c.rows.length], ["table_copy", 200, 300, 500, "Copy", 4]);
});

// ---- when it is out of date
const DAY = "2026-12-20T10:00:00.000Z";
const store = (more = {}) => ({ project: { title: "Made up", crsSet: true, epsg: 26910 }, collars: [{ hole_id: "DH-1" }], generatedSurfaces: [], voxelModels: [{ id: "v1", name: "Au estimate", source: "estimate-idw2", visible: true, cells: [{ support: "interpolated" }, { support: "extrapolated" }], params: { element: "Au", unit: "ppm", assayStamp: "9:aa", method: "idw2", generatedAt: DAY, capValue: null } }],
  plannedHoles: [{ id: "h1", name: "PLAN-1", x: 1, y: 2, z: 3, azimuth: 90, dip: -60, length: 100, visible: true, color: "#f00", reason: "Test", target: { x: 5, y: 6, z: 7 }, origin: originOf({ modelId: "v1", name: "Au estimate", modelDate: DAY }, { number: 1, count: 2, score: 1, backs: 1, of: 1 }) }], ...more });
const basis = (s, stamp = "9:aa") => F.reportBasis(F.reportFacts(s, stamp));

test("out of date: a model run again or its assays changed, a hole added, moved or with another reason or target, another coordinate system, a model added or removed", () => {
  const a = basis(store()), s = store(), v = s.voxelModels[0], h = s.plannedHoles[0], other = { "assays changed": basis(store(), "10:bb"), "run again": basis(store({ voxelModels: [{ ...v, params: { ...v.params, generatedAt: "2026-12-21T10:00:00.000Z" } }] })), "a model added": basis(store({ voxelModels: [v, { ...v, id: "v2" }] })), "no model": basis(store({ voxelModels: [] })), "hole added": basis(store({ plannedHoles: [h, { ...h, id: "h2" }] })),
    "coordinate system": basis(store({ project: { ...s.project, epsg: 26909 } })), "none set": basis(store({ project: { ...s.project, crsSet: false } })) };
  for (const [k, x] of Object.entries({ moved: { x: 1.5 }, turned: { azimuth: 91 }, longer: { length: 120 }, reason: { reason: "Else" }, target: { target: null }, named: { name: "PLAN-9" }, elevation: { zSource: "typed" } })) other[k] = basis(store({ plannedHoles: [{ ...h, ...x }] }));
  for (const [k, b] of Object.entries(other)) assert.notEqual(b, a, k); assert.equal(new Set(Object.values(other)).size, Object.keys(other).length);
});

test("not out of date: a name of a model, a colour, what is shown, the order of the lists, an inversion, a number typed as text, the language, an assay file no listed model uses", () => {
  const a = basis(store()), s = store(), v = s.voxelModels[0], h = s.plannedHoles[0], h2 = { ...h, id: "h2" };
  assert.equal(basis(store({ voxelModels: [{ ...v, name: "Renamed", visible: false, color: 1 }] })), a); assert.equal(basis(store({ plannedHoles: [{ ...h, color: "#0f0", visible: false, x: "1" }] })), a); assert.equal(basis(store({ voxelModels: [v, { id: "i", source: "simpeg", params: {} }] })), a);
  assert.equal(basis(store({ plannedHoles: [h, h2] })), basis(store({ plannedHoles: [h2, h] }))); assert.equal(basis(JSON.parse(JSON.stringify(store()))), a, "saved and opened again");
  try { useDictionary("fr", JSON.parse(readFileSync(path.join(root, "src/locales/fr.json"), "utf8"))); assert.equal(basis(store()), a, "in French"); } finally { useDictionary("en", null); }
  const holesOnly = (stamp) => basis(store({ voxelModels: [], plannedHoles: [{ ...h, origin: { kind: "hand" } }] }), stamp); assert.equal(holesOnly("9:aa"), holesOnly("10:bb"));
});

test("a report is out of date by its record only; a record of another version is not compared", () => {
  const pages = report([models(2)], "1:a"); assert.deepEqual(F.outdated(pages, "1:a"), []); assert.deepEqual(F.outdated(pages, "1:b").map((r) => r.run), [String(RUN)]); assert.deepEqual(F.outdated(report([models(2)], "0:a"), "1:b"), []); assert.deepEqual(F.outdated([{ id: "x", elements: [{ type: "text" }] }], "1:b"), []);
});

test("while the assays are being checked nothing is called current: the facts are unsure when a model or a hole depends on them", () => {
  assert.equal(F.reportFacts(store(), null).unsure, true); assert.equal(F.reportFacts(store(), "9:aa").unsure, false); assert.equal(F.reportFacts(store({ voxelModels: [], plannedHoles: [] }), null).unsure, false);
});

test("makeAgain: one change to the pages, with today's record, tables and line", () => {
  let pages = withCreditPages(S.reportPages({ ...now([models(1)], "1:old"), format: A4, stamp: RUN, measure }).map((p, i) => ({ id: `p${i}`, name: "Project report", format: A4, ...p })), "", A4), calls = 0;
  const s = { ...store(), terrain: null, rasters: [], changeLayoutPages: (fn) => { calls++; pages = fn(pages).pages; } }, facts = F.reportFacts(s, "9:aa");
  globalThis.document = { createElement: () => ({ getContext: () => ({ set font(v) {}, measureText: (t) => ({ width: String(t).length * 5 }) }) }) };
  try { F.makeAgain(s, facts, [String(RUN)]); } finally { delete globalThis.document; }
  assert.equal(calls, 1); assert.equal(S.reportsOn(pages)[0].basis, basis(store())); assert.deepEqual(tablesOf(pages).map((t) => t.part), ["models", "estimates", "holes", "targets"]); assert.deepEqual(F.outdated(pages, basis(store())), []); assert.match(texts(pages[0])[0], /^Models and planned holes, /);
});

test("the store makes it one undo step; the page's panel and the export ask before an old report goes out", () => {
  const read = (p) => readFileSync(path.join(root, "src", p), "utf8"), st = read("lib/store.jsx"), lay = read("modules/LayoutModule.jsx"), panel = read("components/LayoutReportAgain.jsx");
  assert.match(st, /const changeLayoutPages = useLatestCallback\(\(fn\) => \{ const r = fn\(liveRef\.current\.layoutPages\); if \(!r\?\.show\) return; pageStep\(\);/);
  assert.match(lay, /sel\.report \? <LayoutReportAgain table=\{sel\}/); assert.ok(lay.indexOf("await reportsAllow(") > lay.indexOf("const exportPages = exportPageSet(") && lay.indexOf("await reportsAllow(") < lay.indexOf("if (past.length && !(await askConfirm("), "before the other checks");
  assert.match(lay, /import\("\.\.\/components\/LayoutReportAgain\.jsx"\)/); assert.doesNotMatch(lay, /from "\.\.\/components\/(LayoutReportAgain|reportFacts)/, "nothing at startup"); assert.match(panel, /disabled=\{facts\.unsure\}/);
});
