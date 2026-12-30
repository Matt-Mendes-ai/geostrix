// TASKS.csv #6046 (1) — the notes of a framed plan (grid, traces, holes without a label) stay inside the sheet's box: a long note prints in smaller
// type, never cut. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { planSheet, refitSheet } from "../src/lib/layoutSheets.js";
import { sheetFrameRects, fittedPx } from "../src/lib/sheetFrame.js";
import { textLines } from "../src/lib/creditLine.js";

const presets = [500, 1000, 2000, 5000, 10000, 20000, 50000];
const collars = [0, 1, 2, 3].map((i) => ({ hole_id: `LONG-NAME-${2023 + i}-RC`, x: 500000 + 900 * (i % 2), y: 6000000 + 900 * (i > 1), z: 100, length: 60, azimuth: 90, dip: -60 }));
const A4 = (orientation) => ({ size: "a4", orientation });
const sheet = (format, more = {}) => planSheet({ format, credit: "Made-up data.", collars, presets, stamp: 7, framed: 2, ...more }).elements;
const notesOf = (els) => els.find((e) => e.id === "sheetnotes_7");
const measure = (px) => (t) => t.length * px * 0.56; // wider than Exo 2 sets it
const ids = Array.from({ length: 6 }, (_, i) => `LONG-NAME-${2023 + i}-RC`).join(", ");
const LONG = {
  en: `Grid 2,000 m\nTraces along the downhole surveys (minimum curvature); 14 hole(s) with one survey station straight from it; 34 hole(s) with no survey straight from the collar azimuth and dip\n132 hole(s) without a label: ${ids}, +126 more`,
  fr: `Quadrillage de 2 000 m\nTraces le long des levés des sondages (courbure minimale) ; 14 sondage(s) avec une seule station de levé, droits à partir de celle-ci ; 34 sondage(s) sans levé, droits selon l'azimut et le pendage au collet\n132 sondage(s) sans étiquette : ${ids}, +126 autres`,
};

test("#6046 (1) the notes know the room the box leaves them, on both papers", () => {
  for (const orientation of ["portrait", "landscape"]) for (const key of [[], [["Au (g/t)", "#000"], ["1", "#999"], ["2", "#900"]], Array.from({ length: 60 }, (_, i) => [`Class ${i}`, "#123456"])]) {
    const els = sheet(A4(orientation), { legendItems: key }), n = notesOf(els), { box } = sheetFrameRects(A4(orientation)), facts = els.find((e) => e.id === "sheetfacts_7");
    assert.ok(n.fit?.h > 60, `${orientation}: no room said`);
    assert.ok(n.y + n.fit.h <= (orientation === "portrait" ? box.y + box.h - 7 : facts.y - 8), `${orientation}: past the box or over the facts`);
  }
});

test("#6046 (1) a long note is set smaller until all of it fits, and a short one stays at 10 px", () => {
  for (const orientation of ["portrait", "landscape"]) {
    const n = notesOf(sheet(A4(orientation)));
    assert.equal(fittedPx(n, "Grid 500 m", measure), 10);
    for (const [lang, text] of Object.entries(LONG)) {
      const px = fittedPx(n, text, measure);
      assert.ok(textLines(text, n.w, px, measure(px)) * px * 1.2 <= n.fit.h, `${orientation} ${lang}: ${px} px runs out of the box`);
      assert.ok(px >= 6.6, `${orientation} ${lang}: ${px} px is under 5 pt`);
    }
  }
  assert.ok(fittedPx(notesOf(sheet(A4("portrait"))), LONG.en, measure) < 10, "the test's note is long enough to need it");
});

test("#6046 (1) a size the user chose, and a page saved before, stay as they are", () => {
  const n = notesOf(sheet(A4("portrait"))), { fit, ...old } = n;
  assert.equal(fittedPx({ ...n, fontSize: 12 }, LONG.en, measure), 12);
  assert.equal(fittedPx(old, LONG.en, measure), 10);
});

test("#6046 (1) another paper gives the notes that paper's room", () => {
  const els = sheet(A4("portrait")), out = refitSheet(els, { kind: "plan", stamp: 7, frame: 2 }, A4("portrait"), A4("landscape"), { credit: "Made-up data.", collars, presets }).elements;
  assert.deepEqual(notesOf(out).fit, notesOf(sheet(A4("landscape"))).fit);
});

test("#6046 (1) the page draws the text at that size", () => {
  assert.match(fs.readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8"), /el\.fit \? \{ fontSize: fittedPx\(el, words\), lineHeight: 1\.2 \}/);
});
