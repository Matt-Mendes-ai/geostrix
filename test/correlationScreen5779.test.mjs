// TASKS.csv #5779 — Correlation as Matt approved: the counts as chips, the matrix as wide as the window with its colour key, a "?" of its own. Mounted: everything the old
// window said or offered is still there when the project calls for it, and the file it writes is unchanged. Made-up numbers.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { loadWindow, openWindow, closeWindows, wait } from "./helpers/toolWindow.mjs";
import { correlationMatrix } from "../src/lib/correlation.js";

const { default: CorrelationMatrix } = await loadWindow("CorrelationMatrix.jsx");
test.afterEach(closeWindows);

const el = (...s) => s.map((x) => ({ symbol: x, unit: "ppm" }));
const drill = (n = 40) => Array.from({ length: n }, (_, i) => ({ hole_id: i % 2 ? "H1" : "H2", from: i, to: i + 1, values: { Cu: 10 + i + ((i * 37) % 11), Zn: 90 - i + ((i * 31) % 7), As: 1 + ((i * 17) % 23), ...(i < 6 ? { Mo: i + 1 } : {}) }, qualifiers: i % 10 === 0 ? { As: "<" } : undefined }));
const open = async (props) => { const w = await openWindow(React.createElement(CorrelationMatrix, { onClose() {}, assays: [], assayElements: [], ...props })); await w.act(() => wait(60)); return w; };
const cells = (w) => w.host((n) => n.type === "td");

test("the chips count the intervals, the QC left out, the pairs behind the values and the elements", async () => {
  const qc = [{ hole_id: "STD-1", from: 0, to: 1, sample_type: "standard", values: { Cu: 500, Zn: 1, As: 9 } }, { hole_id: "BLK", from: 0, to: 1, sample_type: "blank", values: { Cu: 1, Zn: 1, As: 1 } }];
  const w = await open({ assays: [...drill(), ...qc], assayElements: el("Cu", "Zn", "As", "Mo") });
  assert.match(w.text(), /With both elements 40Elements 3 of 4/); await w.click("All"); await w.act(() => wait(60)); // Mo, in six samples, is not ticked at first
  for (const r of [/Intervals 40/, /QC samples left out 2/, /With both elements 6–40/, /Elements 4 of 4/, /Each value uses only the intervals that have both elements\. Fewer than 10: grey\./]) assert.match(w.text(), r);
  await w.tick("Include QC samples"); await w.act(() => wait(60));
  assert.match(w.text(), /Intervals 42/); assert.match(w.text(), /QC samples included 2/);
});

test("each value is the library's, with the pairs and the below-detection count in its tooltip; too few pairs are grey", async () => {
  const assays = drill(), w = await open({ assays, assayElements: el("Cu", "Zn", "As", "Mo") }); await w.click("All"); await w.act(() => wait(60));
  const m = correlationMatrix(Object.fromEntries(["Cu", "Zn", "As", "Mo"].map((s) => [s, assays.map((a) => a.values[s] ?? null)])), ["Cu", "Zn", "As", "Mo"], "spearman");
  const find = (a, b) => cells(w).filter((c) => String(c.props.title).startsWith(`${a} vs ${b}:`))[0];
  assert.match(find("Cu", "Zn").props.title, new RegExp(`r = ${m.Cu.Zn.r.toFixed(3)} \\(n = 40 pairs\\)`)); assert.ok(m.Cu.Zn.r < 0);
  assert.equal(w.words(find("Cu", "Zn")), m.Cu.Zn.r.toFixed(2).replace("-", "−"));
  assert.match(find("Cu", "As").props.title, /4 of them with a below-detection value/);
  assert.match(find("Cu", "Mo").props.title, /n = 6 pairs, too few to trust/); assert.equal(find("Cu", "Mo").props.style.background, "#f4f5f7");
  assert.equal(w.has("data-correlation-key").length, 1);
  await w.tick("Detected pairs only"); await w.act(() => wait(60)); assert.match(find("Cu", "As").props.title, /n = 36 pairs/);
});

test("All, None and Suggested suite; under two elements it says so and nothing can be exported; the file says its method and its counts", async () => {
  const w = await open({ assays: drill(), assayElements: [...el("Cu", "Zn", "As"), { symbol: "CuEq", unit: "ppm", calculated: { expr: "Cu" } }] });
  assert.match(w.text(), /Elements 3 of 4/); assert.match(w.text(), /calc\./);
  await w.click("None"); assert.match(w.text(), /Select at least 2 elements\./); assert.equal(w.one("button", "Export matrix (CSV)").props.disabled, true);
  await w.click("All"); await w.act(() => wait(60)); assert.match(w.text(), /Elements 4 of 4/);
  await w.click("Suggested suite"); await w.set("Method", "log"); await w.act(() => wait(60)); assert.match(w.text(), /Values ≤ 0 are left out\./);
  await w.click("Export matrix (CSV)");
  const f = w.saves().at(-1); assert.equal(f.suggestedName, "correlation_matrix.csv"); assert.match(f.content, /Pearson on log10 values \(values ≤ 0 left out\)/); assert.match(f.content, /40 intervals/);
});

test("the floor warning, the pXRF line, the data source and the surface samples", async () => {
  const flat = drill().map((a, i) => ({ ...a, values: { ...a.values, Au: i % 3 ? 0.005 : 0.1 + i } }));
  const px = Array.from({ length: 5 }, (_, i) => ({ hole_id: "H1", from: i, to: i, source: "pXRF", is_pxrf: true, isPxrf: true, values: { Cu: i } }));
  const w = await open({ assays: [...flat, ...px], assayElements: el("Au", "Cu", "Zn"), surfaceSamples: Array.from({ length: 30 }, (_, i) => ({ values: i < 28 ? { Cu: i, Pb: (i * 7) % 13 } : {} })), surfaceElements: el("Cu", "Pb") });
  assert.match(w.text(), /On the detection floor: Au 6\d %\./); assert.match(w.text(), /5 pXRF reading\(s\) left out/);
  await w.set("Data source", "surface"); await w.act(() => wait(60));
  assert.match(w.text(), /Surface samples 28/); assert.match(w.text(), /Fewer than 10 samples: grey\./); assert.equal(w.named("input", "Include QC samples").length, 0);
});

test("the ? explains the value in three short lines", async () => {
  const w = await open({ assays: drill(), assayElements: el("Cu", "Zn") }); assert.doesNotMatch(w.text(), /Near 1:/);
  await w.act(() => w.host((n) => n.type === "button" && w.words(n) === "?")[0].props.onClick());
  assert.match(w.text(), /Near 1: both rise together\./); assert.match(w.text(), /It shows a pattern, not a cause\./);
});
