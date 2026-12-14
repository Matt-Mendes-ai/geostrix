// TASKS.csv #4769 (Codex audit 16, GS-131) — a single-page PNG export asked about a stale legend, and about legend rows left out, on the
// OTHER pages, which the PNG does not print. The pages an export prints are chosen once (exportPageSet) and every check and the render use
// them; a PDF still checks every page. Made-up pages.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { exportPageSet } from "../src/lib/layoutPrintPass.js";
import { staleBoundLegends } from "../src/lib/layoutLegendSync.js";

const vp = (id) => ({ id, type: "viewport", capturedAt: 2 });
const legend = (id, items) => ({ id, type: "legend", boundViewportId: "v", loadedCapturedAt: 1, loadedItems: [["A", "#111"]], items });
const pageA = { id: "A", name: "Page A", elements: [vp("v"), legend("l", [["A", "#111"]])] }; // in step (reloads by itself)
const pageB = { id: "B", name: "Page B", elements: [vp("v"), legend("l", [["A edited", "#111"]])] }; // edited, then the view refreshed: stale

test("PNG: only the open page; PDF: every page", () => {
  const pages = [pageA, pageB];
  assert.deepEqual(exportPageSet(pages, "A", "png").map((p) => p.id), ["A"]);
  assert.deepEqual(exportPageSet(pages, "B", "png").map((p) => p.id), ["B"]);
  assert.equal(exportPageSet(pages, "A", "pdf"), pages);
  assert.equal(exportPageSet(pages, "A", undefined), pages, "no kind: the PDF");
  assert.deepEqual(exportPageSet(null, "A", "png"), []);
});

test("page B's stale legend is asked about for B's PNG and the PDF, not for page A's PNG", () => {
  const pages = [pageA, pageB];
  assert.equal(staleBoundLegends(exportPageSet(pages, "A", "png")).length, 0);
  assert.equal(staleBoundLegends(exportPageSet(pages, "B", "png")).length, 1);
  assert.equal(staleBoundLegends(exportPageSet(pages, "A", "pdf")).length, 1);
});

test("wired: the export's page set chosen once, used by the legend checks, the credit checks and the print pass", () => {
  const l = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(l, /const exportPages = exportPageSet\(layoutPages, activeLayoutPageId, layoutPrintRequest\.kind\);/);
  assert.match(l, /for \(const pp of exportPages\) \{\n\s+const els = pp\.id === activeLayoutPageId \? elements : pp\.elements \|\| \[\]/);
  assert.match(l, /const staleLegends = staleBoundLegends\(exportPages\)\.length;/);
  assert.match(l, /pagesWithoutCredit\(exportPages, activeLayoutPageId, elements\)/);
  assert.match(l, /pagesWithHiddenCredit\(exportPages, activeLayoutPageId, elements\)/);
  assert.match(l, /const items = printPassItems\(exportPages\);/);
  assert.doesNotMatch(l, /layoutPrintRequest\.kind === "png" \? layoutPages\.filter/, "no second choice of pages");
});
