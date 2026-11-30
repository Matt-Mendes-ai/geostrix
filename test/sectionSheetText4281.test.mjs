// TASKS.csv #4281 (Kendal review) — the one-click Cross-section sheet printed its labels at 4.9 pt: a wide key beside the picture left it at
// 1 : 7,500, and the copy could not be drawn again; its title said 'Looking …' as well as the label in the north arrow's place. Synthetic only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sectionSheet, sheetSectionTitle } from "../src/lib/layoutSheets.js";
import { sectionTextPt } from "../src/lib/layoutGeometry.js";
import { offSheetElements } from "../src/lib/layoutEdges.js";
import { pagePx } from "../src/lib/pageFormats.js";

const PRESETS = [1000, 2500, 5000, 7500, 10000, 25000];
// an 850 m section (1 : 5,000 needs 643 px of width), and a key as wide as a long layer name: beside it the picture gets 1 : 7,500
const longName = "SWIR mineral group: White mica crystallinity index (relative)";
const KEY = [["Cu ▮ = 1090 ppm", "#c9863d"], ...[0, 0.25, 0.5, 0.75, 1].map((v) => [`${longName}: ${v}`, "#3b528b"])];
const sec = { id: "s1", type: "image", label: "Section 100E 200N az 268° · Looking S2°E", worldWidthAtCaptureM: 850, naturalW: 1600, naturalH: 1000, legendItems: KEY, sectionAzimuth: 268, sectionTabId: "tab1", src: "data:" };

test("#4281 a wide key goes under the picture when that gives the larger round scale; everything stays on the sheet", () => {
  const { elements } = sectionSheet({ source: sec, presets: PRESETS, stamp: 3 });
  const pic = elements.find((e) => e.type === "image"), key = elements.find((e) => e.type === "legend");
  const n = Math.round(sec.worldWidthAtCaptureM / (pic.w * 0.0254 / 96));
  assert.ok(n <= 5000, `1 : ${n}`);
  assert.ok(key.y >= pic.y + pic.h, "the key is under the picture");
  assert.deepEqual(offSheetElements(elements, pagePx(null)), []);
  assert.ok(sectionTextPt(pic) > 4.9, String(sectionTextPt(pic)));
  // a narrow key stays beside it
  const narrow = sectionSheet({ source: { ...sec, legendItems: [["Cu", "#c9863d"]] }, presets: PRESETS, stamp: 4 }).elements;
  const p2 = narrow.find((e) => e.type === "image"), k2 = narrow.find((e) => e.type === "legend");
  assert.ok(k2.x >= p2.x + p2.w, "beside");
});

test("#4281 the copy can be drawn again at the sheet's width, and the title names the section once", () => {
  const { elements } = sectionSheet({ source: sec, presets: PRESETS, stamp: 3 });
  assert.equal(elements.find((e) => e.type === "image").sectionTabId, "tab1");
  assert.equal(elements[0].text, "{project}: Section 100E 200N az 268°");
  assert.equal(sheetSectionTitle("Cross-section"), "Cross-section");
  const m = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  assert.match(m, /if \(pic\?\.sectionTabId && pt != null && pt < 6\.5\) sendSectionResnap\(\{ tabId: pic\.sectionTabId, elementId: pic\.id, textFactor: sectionTextFactor\(pic\) \}\);/);
});
