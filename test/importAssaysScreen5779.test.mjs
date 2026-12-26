// TASKS.csv #5779 — Import assays on one screen, as Matt approved: the columns, the elements and every question about the values in sight together. Mounted: each thing the
// three steps held is still there when the file calls for it, and each answer writes what it wrote before. Made-up files.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { loadWindow, openWindow, closeWindows } from "./helpers/toolWindow.mjs";
import { pickElementColumns } from "../src/lib/geochem.js";
import { qcColumns } from "../src/lib/assayQcColumns.js";

const { default: AssayImportModal } = await loadWindow("AssayImportModal.jsx");
test.afterEach(closeWindows);

const table = (headers, n, cell) => Array.from({ length: n }, (_, i) => Object.fromEntries(headers.map((h) => [h, String(cell(h, i) ?? "")])));
async function open(headers, rows, { modal = {}, ...props } = {}) {
  let m = { fileName: "a.csv", format: "wide", headers, sampleRows: rows.slice(0, 5), allRows: rows, mapping: { hole_id: "hole_id", from: "from", to: "to" }, qc: qcColumns(headers, rows), methods: [], selectedMethod: null,
    elements: pickElementColumns(headers, rows).map((e) => ({ ...e, mainHeader: e.header, checked: e.n > 0 })), ...modal };
  const committed = [];
  const Host = () => { const [v, set] = React.useState(m); m = v; return React.createElement(AssayImportModal, { modal: v, onChange: set, onCancel() {}, onCommit: () => committed.push(m), ...props }); };
  const w = await openWindow(Host);
  return { ...w, modal: () => m, committed, ask: (key) => w.has("data-ask", key)[0] };
}
const H = ["hole_id", "from", "to", "sample_id", "Cu_ppm", "Zn_ppm"];
const base = (h, i) => ({ hole_id: `H${i >> 3}`, from: i % 8, to: (i % 8) + 1, sample_id: `S${i}`, Cu_ppm: i % 7 === 3 ? -5 : 100 + i, Zn_ppm: i % 5 === 1 ? "" : i % 9 === 2 ? 0 : 200 + i })[h];

test("one screen: columns, Sample ID, elements and the questions together; each answer is written as before", async () => {
  const w = await open(H, table(H, 40, base));
  assert.equal(w.host((n) => n.props.role === "list").length, 0, "no step bar");
  for (const n of ["Hole ID", "From", "To", "Sample ID", "Column of Cu", "Unit of Zn", "Sample type", "Parent sample", "CRM / standard name", "Lab certificate"]) assert.equal(w.named("select", n).length, 1, n);
  assert.match(w.text(), /Rows 40/); assert.match(w.text(), /Elements \(2 of 2\)/);
  assert.match(w.words(w.ask("negmode")), /^6 negative values mean/); assert.match(w.words(w.ask("blankmode")), /^8 empty cells beside other results mean/); assert.match(w.words(w.ask("zeromode")), /zero values mean/);
  const pick = async (key, i) => { const r = w.ask(key).findAllByType("input")[i]; await w.act(() => r.props.onChange()); };
  await pick("negmode", 1); assert.equal(w.modal().negativeMode, "missing"); await pick("negmode", 0); assert.equal(w.modal().negativeMode, "bdl");
  await pick("zeromode", 0); assert.equal(w.modal().zeroMode, "bdl"); await pick("blankmode", 1); assert.equal(w.modal().blankMode, "bdl");
  await w.set("Sample ID", ""); assert.equal(w.modal().qc.sample_id, ""); await w.set("Parent sample", "sample_id"); assert.equal(w.modal().qc.parent_id, "sample_id");
  assert.match(w.words(w.host((n) => n.type === "summary")[0]), /^Fine-tune… · 1 changed: Parent sample$/);
  await w.set("Unit of Cu", "%"); assert.equal(w.modal().elements[0].unit, "%"); assert.equal(w.modal().elements[0].unitChosen, true);
  await w.click("Feet"); assert.equal(w.modal().units, "ft"); assert.match(w.text(), /Feet: From, To\./);
  await w.click("Import 2 elements"); assert.equal(w.committed.length, 1);
});

test("two questions say what each answer does; from three on that is the answer's tooltip", async () => {
  const h2 = (h, i) => (h === "Zn_ppm" && i % 9 === 2 ? 5 : base(h, i));
  const w = await open(H, table(H, 40, h2)); assert.match(w.text(), /Below detection\(−0\.005 is “<0\.005”, stored at half\)/);
  const m = await open(H, table(H, 40, base)); assert.doesNotMatch(m.text(), /stored at half\)/);
  assert.ok(m.ask("blankmode").findAllByType("label").every((l) => l.props.title), "the full sentence stays as the tooltip");
});

test("what Import waits for is in the amber box, and Import says why it waits", async () => {
  const heads = [...H, "As_ppm"], w = await open(heads, table(heads, 40, (h, i) => (h === "As_ppm" ? (i % 8 === 0 ? 9999 : 20 + i) : base(h, i))));
  const ask = w.ask("suspects"); assert.match(w.words(ask), /9999/);
  assert.equal(w.one("button", "Import 3 elements").props.disabled, true); assert.match(w.text(), /Answer about codes\./);
  await w.act(() => ask.findAllByType("input")[0].props.onChange()); assert.equal(w.modal().suspectMode, "missing");
  assert.equal(w.one("button", "Import 3 elements").props.disabled, false);
  await w.set("From", ""); assert.match(w.text(), /Map the From column\(s\) to import\./);
  const t = [...H, "sample_type"], l = await open(t, table(t, 40, (h, i) => (h === "sample_type" ? (i % 9 ? "" : "Split") : base(h, i))));
  assert.match(w.words(l.ask("labels")), /Split \(5\)/); await l.set("Split", "duplicate"); assert.deepEqual(l.modal().typeAs, { Split: "duplicate" });
});

test("a unit the project has otherwise, one element or several; a filter that leaves rows out stands outside the fold", async () => {
  const one = await open(H, table(H, 40, base), { existingUnits: { Cu: "%" } }); assert.match(one.text(), /Cu is in ppm here and % in this project: these values will be converted\./);
  const two = await open(H, table(H, 40, base), { existingUnits: { Cu: "%", Zn: "%" } }); assert.match(two.text(), /Already in this project in another unit: Cu \(file ppm, project %\), Zn/);
  const s = [...H, "Superseded"], w = await open(s, table(s, 40, (h, i) => (h === "Superseded" ? (i % 10 ? "N" : "Y") : base(h, i))));
  const inFold = (n) => { for (let p = n; p; p = p.parent) if (p.type === "details") return true; return false; };
  assert.match(w.text(), /marks 4 row\(s\) as superseded/); assert.equal(inFold(w.one("select", "Row filter column")), false);
  const plain = await open(s, table(s, 40, (h, i) => (h === "Superseded" ? ["a", "b"][i % 2] : base(h, i)))); assert.equal(inFold(plain.one("select", "Row filter column")), true);
});

test("elements: other columns, over-limit, repeats, oxides, what the file calls itself, a long list's filter; a long file's method and flags", async () => {
  const h = [...H, "Al2O3_pct", "SiO2_pct", "AuEq_gpt", "Cu_ppm_dup", "Ni_ppm", "Zone"], w = await open(h, table(h, 40, (k, i) => ({ Al2O3_pct: 12, SiO2_pct: 60, AuEq_gpt: 1 + i / 10, Cu_ppm_dup: 100 + i, Ni_ppm: "", Zone: ["N", "S"][i % 2] })[k] ?? base(k, i)));
  assert.equal(w.named("select", "Basis of Al").length, 1); await w.click("All as elements", "span"); assert.equal(w.modal().elements.find((e) => e.symbol === "Al").keepOxide, false);
  assert.match(w.text(), /Empty on every row, so left unticked: Ni/); assert.match(w.text(), /no values/);
  await w.click("Add the column AuEq_gpt as an assay"); assert.ok(w.modal().elements.some((e) => e.symbol === "AuEq" && e.asSupplied)); assert.match(w.text(), /as supplied/);
  await w.tick("Keep Zone with each sample"); assert.deepEqual(w.modal().extraCols, []); assert.match(w.words(w.host((n) => n.type === "summary")[0]), /changed: .*Extra fields/);
  await w.click("Remove the Ni mapping", "svg"); assert.ok(!w.modal().elements.some((e) => e.symbol === "Ni"));
  assert.equal(w.named("input", "Filter elements").length, 0);
  const many = ["hole_id", "from", "to", ..."Ag Al As Ba Bi Ca Co Cr Cu Fe Mn Mo Ni Pb".split(" ").map((s) => `${s}_ppm`)], f = await open(many, table(many, 20, (k, i) => base(k, i) ?? 5 + i));
  await f.set("Filter elements", "mo", "input"); assert.deepEqual(f.has("data-element").map((n) => n.props["data-element"]), ["Mo"]);
  await f.click("None", "span"); assert.ok(f.modal().elements.every((e) => !e.checked)); assert.match(f.text(), /Tick or add at least one element to import\./);
  const L = ["hole_id", "from", "to", "analyte", "value", "method", "flag"], rows = table(L, 12, (k, i) => ({ analyte: ["Cu", "Zn"][i % 2], value: i + 1, method: ["ICP", "FA"][i % 2], flag: "" })[k] ?? base(k, i));
  const l = await open(L, rows, { modal: { format: "long", mapping: { hole_id: "hole_id", from: "from", to: "to", analyte: "analyte", value: "value", method: "method", flag: "" }, methods: ["ICP", "FA"], selectedMethod: "ICP", elements: [{ symbol: "Cu", header: "Cu", unit: "ppm", checked: true }] } });
  assert.match(l.text(), /Long format: a row per analyte/); await l.set("Flags", "flag"); assert.equal(l.modal().mapping.flag, "flag");
  await l.set("Analytical method / cert", "FA"); assert.equal(l.modal().selectedMethod, "FA"); assert.deepEqual(l.modal().elements.map((e) => e.symbol), ["Zn"]);
});

test("a table of links with no results, a hole column with nothing in it, pXRF points", async () => {
  const h = ["hole_id", "from", "to", "sample_id", "sample_type", "original_sample_id"]; let links = 0;
  const w = await open(h, table(h, 6, (k, i) => ({ sample_id: `C${i}`, sample_type: "LDUP", original_sample_id: `S${i}` })[k]), { onQcLinks: () => { links++; } });
  assert.match(w.text(), /hole_id is empty: only QC rows are kept\./); assert.match(w.text(), /No element columns recognized/); await w.click("Import as QC links (6 rows)"); assert.equal(links, 1);
  const p = ["hole_id", "from", "to", "Depth_to", "Cu_ppm_ICP", "Zn_ppm_ICP", "Au_FA_ppm"], x = await open(p, table(p, 20, (k, i) => ({ hole_id: "P1", from: i, to: i, Depth_to: i + 1, Cu_ppm_ICP: i % 4 ? 90 + i : 0, Zn_ppm_ICP: 30, Au_FA_ppm: 1 })[k]), { modal: { isPxrf: true } });
  assert.match(x.text(), /Every reading has From = To \(20 rows\)/); assert.equal(x.ask("zeromode").findAllByType("input")[0].props.checked, true, "a pXRF zero opens as below detection");
  await x.click("Use Depth_to as To"); assert.equal(x.modal().mapping.to, "Depth_to");
});
