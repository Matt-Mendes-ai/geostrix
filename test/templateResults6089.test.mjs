// TASKS.csv #6089 (Codex's deliverables review of v0.2.49, finding 1) — a Layout template kept another project's results: the report page's tables (hole, reason, model name) and an inversion figure went through
// Save template, Export, Import and Apply, under the next project's title. Every sheet GeoStrix makes is built here with its own code from made-up data, saved as a template, exported, read back and applied: no
// hole name, coordinate, reason, grade, model name, run date or data picture may be left in the file; a logo, a dropped picture, typed text and the page's furniture stay.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { templateElements, templateFile, parseTemplateFile, templateOnPage, textsNaming, isMadePicture, newTitleBlock } from "../src/lib/layoutTitleBlock.js";
import { withComputerTemplate, computerTemplatesText, parseComputerTemplates } from "../src/lib/computerTemplates.js";
import { planSheet, sectionSheet, logSheet, interceptsSheet } from "../src/lib/layoutSheets.js";
import { reportPages } from "../src/lib/reportSheet.js";
import { layOutHolePage } from "../src/lib/atlas.js";
import { PAD_TOP, PAD_BOTTOM } from "../src/lib/stripLogPages.js";

const A4 = { size: "A4", orientation: "landscape" }, measure = (s, px) => String(s).length * px * 0.55, STAMP = 1799000000000;
// what must not leave the project: each value is found nowhere else in a template
const HOLE = "QXH-77", SECRET = [HOLE, "9.876", "deep conductor beside the vein", "Zebra model", "31 March 2031", "458123", "6562987", "U0VDUkVU", "Zebra unit"];
const PIC = "data:image/png;base64,U0VDUkVU", LOGO = "data:image/png;base64,TE9HTw==", PHOTO = "data:image/jpeg;base64,UEhPVE8=";
const collars = [{ hole_id: HOLE, x: 458123, y: 6562987, z: 300, length: 200, azimuth: 270, dip: -60 }, { hole_id: "QXH-78", x: 458523, y: 6562587, z: 300, length: 200, azimuth: 270, dip: -60 }];
const presets = [500, 1000, 2000, 2500, 5000, 10000], key = [["Lithology", null, { heading: true }], ["Zebra unit", "#aa2222"]];
const none = (els, w) => { const text = typeof els === "string" ? els : JSON.stringify(els); for (const s of SECRET) assert.ok(!text.includes(s), `${w}: ${s} is in it: …${text.slice(Math.max(0, text.indexOf(s) - 90), text.indexOf(s) + 40)}…`); };
const some = (els, w) => assert.ok(SECRET.some((s) => JSON.stringify(els).includes(s)), `${w}: the page itself holds results`);
// saved in the project, exported, imported into another one, applied there
const roundTrip = (els) => { const saved = templateElements(els), file = templateFile({ name: "T", format: A4, elements: saved.elements }), back = parseTemplateFile(file), used = templateOnPage(back, { stamp: 5, fitPlan: () => ({ scale: 2500, centre: { x: 1, y: 2 } }), planRows: () => [["Collar", "#111"]] }); return { saved, file, back, used }; };

const section = { id: "snap_ab12", type: "image", label: `Section through ${HOLE} (az 270°) · Looking N`, src: PIC, naturalW: 900, naturalH: 600, aspect: 1.5, w: 600, h: 400, worldWidthAtCaptureM: 400, sectionAzimuth: 270, verticalExaggeration: 1, sectionTabId: "sect_1", legendItems: key };
const depth = 200, ppm = 3, band = 120, H = band + PAD_TOP + depth * ppm + PAD_BOTTOM, svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${-band} 620 ${H}" width="620" height="${H}"><text>U0VDUkVU</text></svg>`;
const log = { id: "snap_cd34", type: "image", label: `Strip log — ${HOLE}`, src: `data:image/svg+xml;utf8,${svg}`, naturalW: 620, naturalH: H, aspect: 620 / H, w: 300, h: 300 * H / 620, x: 60, y: 60, depthHeightAtCaptureM: H / ppm, keyDrawn: true, logSheet: { holeId: HOLE, facts: { at: "E 458123.0, N 6562987.0, RL 300.0", eoh: 200 }, key } };
const table = { id: "t1", type: "table", source: "static", from: "Au ≥ 0.3 g/t", title: "Best intercepts", columns: ["Hole", "From (m)", "To (m)", "Au (g/t)"], align: ["left", "right", "right", "right"], rows: [[HOLE, "10.00", "15.00", "9.876"]], note: "Uncut.", w: 520, fontPt: 7 };
const report = () => reportPages({ tables: [{ title: "Planned holes", columns: ["Hole", "Reason"], align: ["left", "left"], wrapCols: [1], rows: [[HOLE, "deep conductor beside the vein"]] }, { title: "Models", columns: ["Model", "Mean"], align: ["left", "right"], wrapCols: [0], rows: [["Zebra model", "9.876"]] }], line: () => "Models and planned holes, 31 March 2031. Not a resource estimate.", format: A4, credit: "© Made up", from: "Project report", stamp: STAMP, measure });
const PAGES = {
  "report": () => report()[0].elements,
  "plan": () => planSheet({ format: A4, collars, legendItems: key, presets, stamp: STAMP, results: { sym: "Au", breaks: [{ max: 9.876, color: "#f00" }] } }).elements,
  "plan, framed": () => planSheet({ format: A4, collars, legendItems: key, presets, stamp: STAMP, framed: 2, projectName: "Made up", results: { sym: "Au", breaks: [{ max: 9.876, color: "#f00" }] } }).elements,
  "section": () => sectionSheet({ format: A4, source: section, presets, stamp: STAMP }).elements,
  "section, framed": () => sectionSheet({ format: A4, source: section, presets, stamp: STAMP, framed: 2, projectName: "Made up" }).elements,
  "hole log": () => logSheet({ format: A4, source: log, stamp: STAMP }).elements,
  "hole log, framed": () => logSheet({ format: A4, source: log, stamp: STAMP, framed: 2, projectName: "Made up", holes: collars, measure }).pages[0].elements,
  "intercepts, framed": () => interceptsSheet({ framed: 2, format: A4, source: table, stamp: STAMP, projectName: "Made up", holes: collars, measure }).pages[0].elements,
  "intercepts table": () => [table],
  "atlas page": () => layOutHolePage(HOLE, [{ id: "text_1", type: "text", text: "Hole {{hole_id}} and {hole_id}", x: 40, y: 40, w: 300 }], { collars, layers: {}, includeStripLog: false, page: { w: 1123, h: 794 }, holeHeading: true }).elements,
  "inversion figure": () => [{ id: "snap_dc", type: "image", label: "DC/IP Zebra model — Resistivity", src: PIC, naturalW: 1600, naturalH: 700, worldWidthAtCaptureM: undefined, planMap: false, legendItems: null, sectionTabId: null, x: 40, y: 40, w: 700, h: 300 }],
  "view with its legend": () => [{ id: "viewport_1", type: "viewport", x: 40, y: 80, w: 600, h: 400, src: PIC, targetWorld: { x: 458123, y: 6562987 }, viewState: { a: "Zebra model" }, capturedAt: STAMP, fixedScale: 5000 }, { id: "legend_viewport_1", type: "legend", boundViewportId: "viewport_1", items: key, loadedItems: key, loadedGroups: ["Zebra model"], loadedCapturedAt: STAMP, x: 700, y: 80 }, { id: "legend_2", type: "legend", items: key, loadedGroups: ["Zebra model"], x: 700, y: 300 }],
  "live tables and an arrow": () => [{ id: "table_1", type: "table", source: "collars", title: "Drillhole collars", holeFilter: HOLE, firstRow: 3, w: 520 }, { id: "north_1", type: "north", decl: { at: { x: 458123, y: 6562987 }, declination: 1.2, date: "2031-03-31" } }],
};
for (const [name, make] of Object.entries(PAGES)) test(`no result is in the exported template: ${name}`, () => {
  const page = make(), before = JSON.stringify(page); some(page, name);
  const { saved, file, back, used } = roundTrip(page);
  none(saved.elements, "saved"); none(file, "exported"); none(back.elements, "imported"); none(used.elements, "applied");
  assert.ok(saved.held > 0, "the person is told"); assert.equal(used.held, 0, "nothing is left to warn of when it is applied");
  assert.equal(JSON.stringify(page), before, "the page itself is not changed");
});

test("a template saved before, in a project, on this computer or from someone else: cleaned when it is exported, kept or applied, and said", () => {
  for (const [name, make] of Object.entries(PAGES)) {
    const old = { name: "Old", format: A4, elements: make() };
    none(templateFile(old), `${name}, exported`);
    none(computerTemplatesText(withComputerTemplate([], old, 1).list), `${name}, on this computer`);
    const theirs = parseTemplateFile(JSON.stringify({ geostrixLayoutTemplate: 1, ...old })), here = templateOnPage(old, { stamp: 1 });
    none(theirs.elements, `${name}, read in`); assert.ok(theirs.held > 0, `${name}, read in: said`); none(here.elements, `${name}, applied`); assert.ok(here.held > 0, `${name}, applied: said`);
    assert.ok(templateOnPage(parseComputerTemplates(JSON.stringify([{ geostrixLayoutTemplate: 1, id: "c", ...old }]))[0], { stamp: 1 }).held > 0, `${name}, kept on this computer before: said`);
  }
});

test("the report's line is left out also when its table was deleted; one the person edited stays", () => {
  const line = report()[0].elements.find((e) => e.type === "text"), title = report()[0].elements[0];
  none(templateElements([title, line]).elements, "the line alone"); assert.equal(templateElements([title, line]).held, 1);
  assert.deepEqual(templateElements([title, { ...line, text: "For the board" }]).elements.map((e) => e.text), ["{project}", "For the board"]);
  assert.deepEqual(templateElements(report()[0].elements.map((e) => (e.type === "text" && e.made ? { ...e, text: "For the board" } : e))).elements.filter((e) => e.type === "text").map((e) => e.text).filter((t) => /board/.test(t)), ["For the board"], "edited, its table beside it");
  const { made: _m, ...before } = line; none(templateElements([before, ...report()[0].elements.filter((e) => e.type === "table")]).elements, "a page saved before the mark, its table beside it");
});

test("a plain table stays with its rows, in the file, read back and applied; the live tables lose their filter only", () => {
  const plain = { id: "table_5", type: "table", source: "static", title: "Contacts", columns: ["Role", "Name"], rows: [["Geologist", "A. Person"]], x: 1, y: 2, w: 300 };
  const { used } = roundTrip([plain, { id: "table_6", type: "table", source: "samples", symbol: "Au", holeFilter: HOLE, x: 1, y: 90, w: 300 }]);
  assert.deepEqual(used.elements[0], { ...plain, id: used.elements[0].id }); assert.equal(used.elements[1].holeFilter, undefined); assert.equal(used.elements[1].symbol, "Au");
});

test("typed texts that name a hole or a model are counted: whole names, not short ones or bare numbers", () => {
  const text = (t) => ({ id: "t", type: "text", text: t }), n = (t, names) => textsNaming([text(t)], names);
  assert.equal(n("Collar of QXH-77, looking north", [HOLE]), 1); assert.equal(n("(QXH-77)", [HOLE]), 1); assert.equal(n("QXH-77.", [HOLE]), 1); assert.equal(n("The Zebra model of 2031", ["Zebra model"]), 1); assert.equal(n("ثقب QXH-77، شمالًا", [HOLE]), 1);
  for (const t of ["QXH-770", "QXH-77A", "QXH-77-2", "OLD-QXH-77", "qxh"]) assert.equal(n(t, [HOLE]), 0, t);
  assert.equal(n("QXH-770 and QXH-77", [HOLE]), 1, "a longer name first");
  for (const name of ["1", "12", "250", "1.5", "Au", "", null, undefined]) assert.equal(n("Figure 1: Au over 12 m at 250 m, 1.5 g/t", [name]), 0, String(name));
  const page = [text("{project}"), text("At QXH-77"), { ...newTitleBlock("tb", 1, 1), rows: [["Title", "Section of QXH-77"], ["Figure", "4"]] }, { id: "c", type: "callout", text: "Zebra model" }, { id: "k", type: "legend", typed: true, items: [["QXH-77", "#111"], ["Basalt", "#222"]] }];
  assert.equal(textsNaming(page, [HOLE, "Zebra model", "Au"]), 4); assert.equal(textsNaming(page, []), 0); assert.deepEqual(templateElements(page).elements.length, page.length, "and they stay");
});

test("wired: a sheet in a project is only ever cleaned as a template", () => {
  const L = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8"), uses = L.split("\n").filter((l) => /templateElements\(|templateOnPage\(/.test(l));
  assert.equal(uses.length, 4, uses.join("\n")); // saved, kept on this computer, applied, exported
  assert.match(L, /checkText\(t\.elements\)/); assert.equal((L.match(/withLeftOut\((?:r|own)\.held, /g) || []).length, 2);
  for (const f of ["store.jsx", "projectFields.js"]) assert.doesNotMatch(readFileSync(new URL(`../src/lib/${f}`, import.meta.url), "utf8"), /templateElements|templateOnPage/);
});

test("a picture saved before it was marked is told from a logo and from a dropped picture", () => {
  const { made: _m, ...bare } = { ...section, made: true };
  assert.equal(isMadePicture(bare), true); assert.equal(isMadePicture({ id: "x", type: "image", src: PIC, made: true }), true);
  assert.equal(isMadePicture({ id: "image_1799_ab1", type: "image", label: "DC/IP L1 — Chargeability", src: PIC }), true, "a copy whose id says nothing: its label is no file name");
  assert.equal(isMadePicture({ id: "sheetmap_1", type: "image", label: "Holes", src: PIC }), true);
  for (const own of [{ id: "image_1_0", type: "image", label: "outcrop photo.JPG", src: PHOTO }, { id: "logo_1", type: "logo", src: LOGO }, { id: "pic", type: "image", src: PHOTO }]) assert.equal(isMadePicture(own), false, own.label);
});

test("a copied sheet's texts, under new ids, are still the ones GeoStrix wrote; one the person edited is theirs", () => {
  for (const kind of ["section, framed", "hole log, framed", "section", "hole log"]) {
    const copy = PAGES[kind]().map((e, i) => ({ ...e, id: `copy_${i}` }));
    none(templateElements(copy).elements, kind);
    const edited = copy.map((e) => (e.type === "text" && e.made ? { ...e, text: "East wall, to be checked" } : e)), kept = templateElements(edited).elements;
    if (copy.some((e) => e.type === "text" && e.made)) assert.ok(kept.some((e) => e.text === "East wall, to be checked"), kind);
  }
  const own = { id: "title", type: "title", text: "{project}: N" };
  assert.equal(templateElements([own, { ...section, x: 0, y: 0 }]).elements[0].text, "{project}: N", "a typed title beside a section stays");
});

test("what the person added and the page's furniture stay", () => {
  const own = [
    { id: "logo_1", type: "logo", src: LOGO, x: 5, y: 5, w: 160 }, { id: "image_1_0", type: "image", label: "core shed.png", src: PHOTO, x: 5, y: 90, w: 200, h: 100 },
    { id: "title", type: "title", text: "{project}: North zone", x: 40, y: 30 }, { id: "text_5", type: "text", text: "Prepared for the board. {date}", x: 40, y: 60 }, { id: "callout_1", type: "callout", text: "Note" },
    { ...newTitleBlock("tb", 700, 500), rows: [["Company", "Made-up Metals"], ["Project", "{project}"], ["Scale", "{scale}"]] },
    { id: "legend_9", type: "legend", typed: true, items: [["Rocks", null, { heading: true }], ["Basalt", "#3f7f5f"], ["Sediment", "#c9a227", { colBreak: true }]] }, // rows typed by hand
    { id: "rect_1", type: "rect" }, { id: "scale", type: "scale", meters: 100 }, { id: "north", type: "north" }, { id: "table_9", type: "table", source: "collars", title: "Drillhole collars", w: 520, note: "Collars by GPS" },
  ];
  const t = templateElements(own);
  assert.deepEqual(t.elements, own); assert.deepEqual([t.dropped, t.cleared, t.held], [0, 0, 0]);
  const beside = templateElements([...own, ...PAGES.plan().filter((e) => e.type === "drillplan")]).elements.find((e) => e.id === "legend_9"); assert.deepEqual(beside, own.find((e) => e.id === "legend_9"), "typed rows beside a plan");
  const { back } = roundTrip([...own, ...report()[0].elements.slice(1), { ...section, x: 0, y: 0 }]);
  assert.deepEqual(back.elements.map((e) => e.id), own.map((e) => e.id));
});

test("a view keeps its frame and settings, its legend an empty box that its next picture fills; a drill plan keeps its scale and look", () => {
  const { used } = roundTrip(PAGES["view with its legend"]()), [v, l] = used.elements;
  assert.equal(used.elements.length, 2, "the legend tied to no view is left out"); assert.equal(v.fixedScale, 5000); assert.equal(v.w, 600);
  assert.deepEqual(l.items, []); assert.equal(l.autoLoad, true); assert.notEqual(v.id, "viewport_1"); assert.equal(l.boundViewportId, v.id, "tied to the view it was tied to, under its new name"); assert.equal(l.loadedCapturedAt, undefined);
  const plan = templateElements(PAGES.plan()).elements.find((e) => e.type === "drillplan");
  for (const kind of ["plan", "plan, framed"]) {
    const els = roundTrip(PAGES[kind]()).used.elements, p = els.find((e) => e.type === "drillplan"), key = els.filter((e) => e.type === "legend");
    assert.deepEqual([p.scale, p.centre], [2500, { x: 1, y: 2 }], `${kind}: fitted to the open project's holes`); assert.equal(key.length, 1, kind); assert.deepEqual(key[0].items, [["Collar", "#111"]], `${kind}: the open project's key`);
    assert.equal(templateOnPage({ elements: PAGES[kind]() }, { stamp: 1 }).elements.some((e) => e.type === "legend"), false, `${kind}: no empty key in a project without holes`);
  }
  assert.ok(plan.scale > 0 && plan.w > 0 && plan.labels === "all"); assert.equal(plan.centre, undefined);
  assert.equal(templateElements(PAGES["section, framed"]()).elements.find((e) => e.id === "title").text, "{project}");
  assert.equal(templateElements(PAGES.section()).elements.find((e) => e.id === "title").text, "{project}");
  assert.equal(templateElements(PAGES.plan()).elements.find((e) => e.id === "title").text, "{project}: drill plan");
});
