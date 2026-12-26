// TASKS.csv #4169 — a regression of #4088: QAQC's checks past Standards could not be reached. #5779 — the checks are now buttons in one window, as Matt approved: this presses them in the
// real panel, in any order, and checks that everything the steps held is still there when the project calls for it, and what is saved and exported. SYNTHETIC rows only.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { loadWindow, openWindow, closeWindows } from "./helpers/toolWindow.mjs";

const { default: QAQCPanel } = await loadWindow("QAQCPanel.jsx");
test.afterEach(closeWindows);

const row = (hole_id, from, to, values, extra = {}) => ({ hole_id, from, to, values, ...extra });
const std = (id, Cu, x) => row("STD-A", null, null, { Cu }, { sample_type: "standard", sample_id: id, ...x }), blank = (id, Cu, x) => row("BLANK", null, null, Cu == null ? { Zn: 1 } : { Cu }, { sample_type: "blank", sample_id: id, ...x });
const assays = [
  row("H1", 0, 1, { Cu: 120 }, { sample_id: "A1" }), row("H1", 1, 2, { Cu: 340 }, { sample_id: "A2" }), row("H1", 2, 3, { Cu: 80 }, { sample_id: "A3" }), row("H2", 0, 1, { Cu: 410 }, { sample_id: "A4" }), row("H2", 1, 2, { Cu: 1 }, { sample_id: "A5", qualifiers: { Cu: "<" } }),
  std("S1", 7000), std("S2", 7100), std("S3", 6900), std("S4", 7000), std("S5", 7050), std("S6", 6950), std("S7", 90000), blank("B1", 2), blank("B2", 30), blank("B3", null),
  row("H1", 1, 2, { Cu: 350 }, { sample_type: "field duplicate", sample_id: "D1", parent_id: "A2" }), row("H1", 0, 1, { Cu: 200 }, { sample_type: "pulp duplicate", sample_id: "D2", parent_id: "A1" }), row("H9", 4, 5, { Cu: 9 }, { sample_type: "field duplicate", sample_id: "D3", parent_id: "none" }),
];
const oxides = ["Si", "Al", "Fe", "Mg", "Ca", "Na"].map((symbol) => ({ symbol, unit: "%" })), Cu = [{ symbol: "Cu", unit: "ppm" }];
const withOxides = assays.map((a, i) => ({ ...a, values: { ...a.values, ...Object.fromEntries(oxides.map((o, k) => [o.symbol, [28, 8, 5, 2, 3, 2][k] + (i % 4)])) } }));
async function open(rows, elements, store = {}) {
  const Host = () => { const s = globalThis.__toolStore.s, [, f] = React.useReducer((x) => x + 1, 0); React.useEffect(() => { globalThis.__toolStore.l.add(f); return () => globalThis.__toolStore.l.delete(f); }, []);
    return React.createElement(QAQCPanel, { assays: s.assays, assayElements: s.assayElements, onClose() {} }); };
  const w = await openWindow(Host, { assays: rows, assayElements: elements, project: {}, crmCertificates: {}, ...store });
  const primary = () => w.host((n) => n.type === "button" && String(n.props.className).includes("gs-btn--primary")).at(-1);
  return { ...w, primary: () => w.words(primary()), primaryOff: () => !!primary().props.disabled, go: (k) => w.act(() => w.has("data-qc-check", k)[0].props.onClick()), checks: () => w.has("data-qc-check").map((n) => w.words(n)), chips: () => w.host((n) => n.props.className === "ge-stat").map(w.words),
    fold: () => w.words(w.host((n) => n.type === "summary")[0]), csv: async () => { await w.act(() => primary().props.onClick()); return w.saves().at(-1); } };
}

test("#4169 every check is one press away, in any order, and the gold button exports the one in view", async () => {
  const w = await open(withOxides, [...Cu, ...oxides]);
  assert.deepEqual(w.checks(), ["Standards 7", "Blanks 3", "Duplicates 3", "Totals"]);
  assert.match(w.text(), /5 intervals · in the file: standard 7, blank 3, field duplicate 2, pulp duplicate 1/);
  for (const [k, label, file] of [["duplicates", "Export duplicates (CSV)", "qaqc_duplicates_Cu.csv"], ["blanks", "Export blanks (CSV)", "qaqc_blanks_Cu.csv"], ["standards", "Export standards (CSV)", "qaqc_standard_STD-A_Cu.csv"]]) {
    await w.go(k); assert.equal(w.primary(), label); const s = await w.csv(); assert.equal(s.suggestedName, file); assert.match(s.content, /# Tool: QAQC/);
  }
  await w.go("totals"); assert.equal(w.primary(), "Export totals (CSV)"); assert.equal(w.primaryOff(), true, "the totals have no table to export, as before");
  assert.equal(w.saves().length, 3, "changing the check exports nothing");
});

test("standards: the key numbers, a stray, the value at each line; a certificate typed, used and cleared", async () => {
  const w = await open(assays, Cu);
  assert.deepEqual(w.chips(), ["n 6", "Mean 7,000.0 ppm", "SD 70.7", "Outside 2SD 1", "1 stray: not in mean or SD"]);
  assert.match(w.text(), /Limits from its own mean: no certificate\./); assert.match(w.words(w.has("data-control-chart")[0]), /Mean 7,000/);
  assert.equal(w.one("button", "Use certificate").props.disabled, true);
  await w.set("Certified mean", "6000", "input"); await w.set("Certified standard deviation", "100", "input"); await w.click("Use certificate");
  assert.equal(w.store().crmCertificate, "STD-A", "saved under the standard's id"); // the helper's store keeps a setter's first argument
  const c = await open(assays, Cu, { crmCertificates: { "STD-A": { Cu: { mean: 6000, sd: 100 } } } });
  assert.ok(c.chips().includes("Certified 6,000 ± 100 ppm")); assert.ok(c.chips().some((t) => /^Bias \+.* % \(over ±5%\)$/.test(t)), c.chips().join("|")); assert.match(c.text(), /Limits from the certificate\./); assert.equal(c.named("button", "Clear").length, 1);
  const one = await open([assays[0], std("S1", 7000)], Cu); assert.match(one.text(), /One reading: needs certificate values\./); assert.equal(one.named("input", "Certified mean").length, 1);
  const none = await open(assays.slice(0, 4), Cu); assert.match(none.text(), /No standards found\./); assert.equal(none.primaryOff(), true);
});

test("the detection limit on every check: the lab's offered, taken, tagged; the blanks judged against it, else against a threshold", async () => {
  const w = await open(assays, Cu); await w.go("blanks");
  assert.match(w.text(), /No threshold: 2 blank\(s\) listed, not judged\./); assert.deepEqual(w.chips(), ["Blanks with Cu 2", "No Cu value 1"]);
  await w.set("Contamination threshold (ppm)", "10", "input"); assert.ok(w.chips().includes("Contaminated 1"));
  assert.doesNotMatch(w.text(), /the lab's(?! <)/); await w.click("Use the lab's <2"); assert.equal(w.store().assayElements[0].detectionLimit, 2); assert.match(w.text(), /Detection limit \(ppm\) the lab's/);
  assert.match(w.text(), /= 10 ppm/); assert.equal(w.words(w.has("data-qc-table")[0]).split("⚠ contaminated").length, 2);
  await w.set("Blank limit as a multiple of the detection limit", "20", "input"); assert.match(w.text(), /= 40 ppm/); assert.ok(w.chips().includes("Contaminated 0"));
  await w.go("duplicates"); assert.equal(w.one("input", "Minimum pair mean").props.value, "20"); assert.match(w.text(), /Ignore pairs below \(ppm\) 10 × detection/);
});

test("duplicates: the counts, the limits, the pairs left out; the repeated intervals; QC by name can be turned off and says so", async () => {
  const w = await open([...assays, row("H2", 0, 1, { Cu: 500 }), row("STD-X", 0, 1, { Cu: 5 })], Cu); await w.go("duplicates");
  assert.deepEqual(w.chips(), ["Pairs 2", "Within limit 1 of 2 (50 %)", "Field ≤ 30 % 1/1", "Pulp ≤ 10 % 0/1", "1 duplicate(s) unpaired."]); assert.match(w.text(), /Coarse ≤ 20 % · Type not stated ≤ 20 %/);
  await w.set("Minimum pair mean", "300", "input"); assert.ok(w.chips().includes("Below the minimum 1"));
  assert.equal(w.named("button", "Review 1 repeated interval(s) and mark duplicates…").length, 1, "the count is in view, not under the fold");
  assert.equal(w.fold(), "Fine-tune… (repeated intervals as pairs, count QC by name, QC ids left out, how QC samples are found)");
  await w.tick("1 repeated same-interval row(s)"); assert.ok(w.chips().includes("Pairs 3")); assert.equal(w.fold(), "Fine-tune… · 1 changed: repeated intervals as pairs");
  await w.tick("Count QC by name: 1"); assert.equal(w.store().projectQcByName, false);
  const off = await open(assays.concat(row("STD-X", 0, 1, { Cu: 5 })), Cu, { project: { qcByName: false } }); assert.equal(off.fold(), "Fine-tune… · 1 changed: count QC by name");
  assert.match(off.text(), /QC ids left out of grades/); assert.match(off.text(), /A hole in the collars is never QC\./); assert.match(off.text(), /QC samples come from a sample-type column/);
});

test("methods with their own limits, method pairs, totals with a tolerance and the exclusion both ways", async () => {
  const two = assays.map((a, i) => (a.sample_type ? a : { ...a, methodValues: { Cu: { Cu_AR: 100 + i } }, valueSources: { Cu: i % 2 ? "Cu_4A" : "Cu_ICP" }, qualifiers: { Cu: "<" }, values: { Cu: i % 2 ? 5 : 1 } })), m = await open(two, Cu);
  assert.deepEqual(m.checks().slice(3), ["Method pairs"]); await m.go("methods"); assert.equal(m.primary(), "Export method pairs (CSV)");
  assert.match(m.text(), /Cu joins 3 method columns with different limits/); await m.go("blanks"); await m.tick("Judge each blank against its own method's limit"); assert.equal(m.named("input", /^Detection limit of /).length, 3);
  await m.set("Detection limit of Cu_ICP", "3", "input"); assert.deepEqual(m.store().assayElements[0].methodLimits, { Cu_ICP: 3 });
  const t = await open(withOxides, [...Cu, ...oxides]); await t.go("totals"); assert.match(t.text(), /Samples with every major 18/);
  assert.equal(t.one("button", "Exclude 0 samples from plots and statistics").props.disabled, true); await t.set("Total below (%)", "100", "input"); const name = t.words(t.one("button", /^Exclude \d+ samples? from/)); assert.notEqual(name, "Exclude 0 samples from plots and statistics");
  const n = Number(/\d+/.exec(name)[0]); await t.click(name); assert.equal(t.store().assays.filter((a) => a.excluded === "total").length, n);
  await t.click(`Include the ${n} excluded sample(s) again`); assert.equal(t.store().assays.filter((a) => a.excluded).length, 0);
});

test("StepDialog: a step's secondary button sits beside the primary, which keeps going on", () => {
  const s = fs.readFileSync(new URL("../src/components/StepDialog.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(s, /step\.secondary && <button type="button" className="gs-btn"/);
  assert.match(s, /const go = \(\) => \{ if \(p\.onClick\) p\.onClick\(\); else onAt\(/, "the rule the regression broke: a primary with an action does not advance");
});

// TASKS.csv #5779 — the rest of what the old steps said only when the project called for it
test("results that can't be judged are counted: a blank and a standard given as \"<\" above their limits", async () => {
  const w = await open([...assays, blank("B4", 50, { qualifiers: { Cu: "<" } }), std("S8", 9000, { qualifiers: { Cu: "<" } })], Cu);
  assert.ok(w.chips().includes("1 can't be judged"), String(w.chips())); await w.set(/^Detection limit/, 2, "input"); await w.go("blanks");
  assert.ok(w.chips().includes("1 can't be judged"), String(w.chips())); assert.ok(w.host((n) => n.type === "td").some((n) => w.words(n) === "can't be judged"));
});

test("a reporting step and a lowest value far above it are said, never offered as the limit", async () => {
  const many = (f) => Array.from({ length: 60 }, (_, i) => row("H5", i, i + 1, { Cu: f(i) }));
  const step = await open(many((i) => (i < 22 ? 0 : (1 + ((i * 7) % 23)) / 100)), [{ symbol: "Cu", unit: "%" }]); assert.match(step.text(), /Cu is reported to 0\.01 %, 22 zeros below it: a reporting step, not a limit\./); closeWindows();
  const low = await open(many((i) => (97 + ((i * 7) % 23)) / 100), [{ symbol: "Cu", unit: "%" }]); assert.match(low.text(), /The lowest Cu, 0\.97 %, is far above the 0\.01 reporting step: a low sample, not a limit\./);
});

test("Totals: the LOI lines when the file has it; pXRF vs lab is one more button when there are readings", async () => {
  const w = await open(withOxides.map((a, i) => ({ ...a, values: { ...a.values, LOI: i === 0 ? 100 : 1 + (i % 3) } })), [...Cu, ...oxides, { symbol: "LOI", unit: "%" }]); await w.go("totals");
  assert.match(w.text(), /With their LOI \(\d+ sample\(s\)\): median/); assert.match(w.text(), /1 sample\(s\) hold an LOI over 60 %/); closeWindows();
  const p = await open([...assays, ...[0.2, 0.6, 1.3].map((d, i) => row("H1", d, d, { Cu: 100 + i }, { source: "pXRF", is_pxrf: true, isPxrf: true }))], Cu);
  assert.ok(p.checks().some((c) => c.startsWith("pXRF vs lab")), String(p.checks())); await p.go("pxrf"); assert.match(p.text(), /3 of 3 pXRF reading\(s\) fall in a lab interval/); assert.equal(p.primary(), "Export pXRF vs lab (CSV)");
});
