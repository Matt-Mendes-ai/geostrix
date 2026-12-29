// TASKS.csv #6021 — 200 pairs of Au and Cu with one result detected in each read r = 1.000 over 'n = 200 pairs', coloured as a strong correlation: the hover told how many
// pairs held a below-detection value, not how many had both detected, and the file told neither. Mounted. Made-up results.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { loadWindow, openWindow, closeWindows, wait } from "./helpers/toolWindow.mjs";
import { correlationMatrix, tooFewDetected, belowDetectionPairs, belowDetectionRows } from "../src/lib/correlation.js";
import { correlationRows } from "../src/lib/analysisExports.js";

const { default: CorrelationMatrix } = await loadWindow("CorrelationMatrix.jsx");
test.afterEach(closeWindows);
const el = ["Au", "Cu", "Zn"].map((symbol) => ({ symbol, unit: "ppm" }));
// n rows; Au and Cu detected together in the first `both`, below detection in the others; Zn always detected
const rows = (n, both) => Array.from({ length: n }, (_, i) => ({ hole_id: "H", from: i, to: i + 1, values: i < both ? { Au: 5 + i, Cu: 90 + ((i * 7) % 13), Zn: 20 + ((i * 17) % 41) } : { Au: 0.005, Cu: 1, Zn: 20 + ((i * 17) % 41) }, ...(i < both ? {} : { qualifiers: { Au: "<", Cu: "<" } }) }));
const open = async (assays) => { const w = await openWindow(React.createElement(CorrelationMatrix, { onClose() {}, assays, assayElements: el })); await w.act(() => wait(80)); return w; };
const cellOf = (w, a, b) => w.host((n) => n.type === "td").find((c) => String(c.props.title).startsWith(`${a} vs ${b}:`));
const GREY = "#f4f5f7";

test("one detected result in each: said in the hover, and grey", async () => {
  const w = await open(rows(200, 1)), c = cellOf(w, "Au", "Cu");
  assert.match(c.props.title, /r = 1\.000 \(n = 200 pairs, both detected in 1, too few to trust\)/); assert.equal(c.props.style.background, GREY);
  assert.equal(w.words(c), "1.00", "the number stays");
  assert.match(w.text(), /Grey: both detected in under 10, or 10 %\./);
});

test("half detected: the count, and its colour as before; nothing below detection: nothing more to say", async () => {
  const w = await open(rows(200, 100)), c = cellOf(w, "Au", "Cu");
  assert.match(c.props.title, /\(n = 200 pairs, both detected in 100\)/); assert.notEqual(c.props.style.background, GREY);
  closeWindows(); const all = await open(rows(60, 60)); assert.match(cellOf(all, "Au", "Zn").props.title, /\(n = 60 pairs\)/);
});

test("the limit: ten pairs, or a tenth of them", () => {
  assert.deepEqual([[200, 1], [40, 9], [40, 10], [1000, 99], [1000, 100], [6, 6]].map(([n, d]) => tooFewDetected(n, d)), [true, true, false, true, false, true]);
});

test("the file has the detected pairs beside n, each element's own on the diagonal", async () => {
  const w = await open(rows(200, 30)); await w.click("Export matrix (CSV)");
  const lines = w.saves().at(-1).content.split(/\r?\n/), at = lines.findIndex((l) => l.startsWith("n detected: Au"));
  assert.ok(at > 0); assert.deepEqual(lines.slice(at, at + 3), ["n detected: Au,30,30,30", "n detected: Cu,30,30,30", "n detected: Zn,30,30,200"]);
  // against a count by hand, with gaps
  const v = [[1, 2, 0, 0], [null, 5, 0, 1], [3, 4, 1, 0], [6, 7, 1, 1], [8, null, 0, 0], [9, 9, 0, 0]], ca = v.map((x) => x[0]), cb = v.map((x) => x[1]), la = Uint8Array.from(v, (x) => x[2]), lb = Uint8Array.from(v, (x) => x[3]);
  const m = correlationMatrix({ A: ca, B: cb }, ["A", "B"], "pearson"), below = (a, b) => { const c = { A: [ca, la], B: [cb, lb] }; return belowDetectionPairs(c[a][0], c[b][0], c[a][1], belowDetectionRows(c[a][1]), belowDetectionRows(c[b][1])); };
  assert.equal(correlationRows(["A", "B"], m, below).detectedRows[0].B, 2);
});
