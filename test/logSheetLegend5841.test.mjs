// TASKS.csv #5841 — a hole log sheet's legend lost its last rock codes without a word: the rows were drawn a pixel taller than the fit counts, so
// they and the "+ n more" note ran into a column the box hides. The rows are now the height the fit counts, and a landscape sheet with room takes two
// columns. Made-up codes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { logSheet } from "../src/lib/layoutSheets.js";
import { pagePx } from "../src/lib/pageFormats.js";
import { legendBoxFit, legendRowH, legendLabelW } from "../src/lib/legendFit.js";

const rows = (n) => Array.from({ length: n }, (_, i) => [`Structure picks: C${i}`, "#888"]);
// a strip log picture as tall and narrow as the WA lode gold one
const source = (items) => ({ type: "image", label: "Strip log — DH-1", legendItems: items, depthHeightAtCaptureM: 240, naturalW: 630, naturalH: 820 });
const sheet = (format, n) => {
  const els = logSheet({ format, source: source(rows(n)), stamp: 1 }).elements, key = els.find((e) => e.type === "legend"), pic = els.find((e) => e.id === "image_1");
  return { key, pic, fit: legendBoxFit(key.items, { boxW: key.w, boxH: key.h, rowH: legendRowH, labelW: legendLabelW }) };
};
const A4L = { size: "a4", orientation: "landscape" }, A4P = { size: "a4", orientation: "portrait" };

test("#5841 31 codes all stand on the sheet, landscape in two columns beside a log of the same size", () => {
  const few = sheet(A4L, 10), all = sheet(A4L, 31);
  assert.equal(all.fit.left, 0);
  assert.equal(all.fit.cols, 2);
  assert.ok(all.key.w >= 2 * 150 + 18 + 24 && all.key.x + all.key.w <= pagePx(A4L).w - 40, "the key is in the page");
  assert.ok(all.pic.x + all.pic.w <= all.key.x, "the key is clear of the log");
  assert.deepEqual([all.pic.w, all.pic.h], [few.pic.w, few.pic.h]);
  assert.equal(few.fit.cols, 1);
  const tall = sheet(A4P, 31);
  assert.deepEqual([tall.fit.left, tall.fit.cols], [0, 1]);
});

test("#5841 what cannot fit is counted, with room kept for the note's two lines", () => {
  for (const format of [A4L, A4P]) {
    const { key, fit } = sheet(format, 90);
    assert.ok(fit.left > 0 && fit.shown + fit.left === 90);
    const perColumn = Math.floor((key.h - 40) / 17), inLast = fit.shown - perColumn * (fit.cols - 1);
    assert.ok(inLast * 17 + 28 <= key.h - 40, `${inLast} rows and the note in ${key.h - 40} px`);
  }
});

test("#5841 the legend draws its rows and headings at the height the fit counts", () => {
  const src = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  assert.match(src, /marginBottom: 3, breakInside: "avoid" [^\n]*, lineHeight: `\$\{legendRowH\(legendItems\[i\]\) - 3\}px` \}\}>/);
  assert.match(src, /lineHeight: "13px", margin: i \? "3px 0 2px" : "0 0 2px", breakAfter: "avoid"/);
  assert.ok(13 + 3 + 2 <= legendRowH(["h", null, { heading: true }]));
  assert.match(src, /legendLay\.shown\), \[[^\n]*\{ note: true, left: true \}\]/);
});
