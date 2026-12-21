// TASKS.csv #5300 (found by side 1 in the #5215 B5 live check) — the Plan map sheet made on a project with a map layer whose classes have long names (Rouyn-Noranda's SIGEOM geology,
// names of 100 characters) gave the key its natural width, about 760 px of A4 landscape's 1,043: the plan frame left was 110 px wide, its caption ran off the sheet's left edge and Export PDF
// warned 'Drill plan past the left edge'. The key is now held to a share of the page (it wraps and takes a second column), the plan keeps the rest. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { planSheet, PLAN_KEY_SHARE } from "../src/lib/layoutSheets.js";
import { offSheetElements } from "../src/lib/layoutEdges.js";
import { pagePx } from "../src/lib/pageFormats.js";

const collars = Array.from({ length: 40 }, (_, i) => ({ hole_id: `H${i}`, x: 645000 + (i % 8) * 900, y: 5348000 + Math.floor(i / 8) * 1300, z: 300, length: 300, azimuth: 0, dip: -90 }));
const longName = "Volcanites rhyolitiques sous la forme de coulées massives et bréchiques, de niveaux de pyroclastites et d'épiclastites, ainsi que cryptodômes";
const key = [["Geology (SIGEOM)", null, { heading: true }], ...Array.from({ length: 12 }, (_, i) => [i % 3 === 0 ? longName : `Rhyolite porphyrique ${i}`, "#88aa66"]), ["Drillholes", null, { heading: true }], ["Drillhole: collar and trace", "#1a2028"]];
const presets = [500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000];
const make = (format) => planSheet({ format, credit: "", collars, presets, stamp: 1, legendItems: key });

test("the key never takes more than its share of the page, and the plan keeps a usable width", () => {
  for (const format of [null, { size: "A4", orientation: "portrait" }, { size: "Letter", orientation: "landscape" }]) {
    const page = pagePx(format), r = make(format), plan = r.elements.find((e) => e.type === "drillplan"), legend = r.elements.find((e) => e.type === "legend");
    const inner = page.w - 80, cap = Math.max(260, Math.round(PLAN_KEY_SHARE * inner));
    assert.ok(legend.w <= cap, `${JSON.stringify(format)}: the key is ${legend.w} px, at most ${cap}`);
    assert.ok(plan.w >= Math.min(inner - cap - 16, 0.5 * inner) - 1, `${JSON.stringify(format)}: the plan is ${plan.w} px wide of ${inner}`);
    assert.ok(legend.x >= plan.x + plan.w, "the key stays beside the plan, not over it");
    assert.ok(legend.x + legend.w <= page.w - 40 + 1, "and inside the page's margin");
    assert.deepEqual(offSheetElements(r.elements, page), [], `${JSON.stringify(format)}: nothing past the sheet`);
  }
});

test("a short key keeps its natural width (the sheet of a plain project is unchanged)", () => {
  const short = [["Drillhole: collar and trace", "#1a2028"]];
  const r = planSheet({ format: null, credit: "", collars, presets, stamp: 1, legendItems: short }), legend = r.elements.find((e) => e.type === "legend");
  assert.ok(legend.w < 260, `a one-row key is ${legend.w} px`);
});

test("the capped key width sizes the frame and the key alike", () => {
  const src = fs.readFileSync(new URL("../src/lib/layoutSheets.js", import.meta.url), "utf8");
  assert.match(src, /export const PLAN_KEY_SHARE = 0\.36/);
  assert.match(src, /planKeyW\(legendItems, pagePx\(format\)\.w\)/, "the frame is sized from the capped key");
  assert.match(src, /legendEl\(legendItems, frame, stamp, legendW \|\| Infinity\)/, "and the key is drawn at the same cap");
});
