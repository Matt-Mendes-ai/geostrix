// TASKS.csv #6092 (Codex's deliverables review of v0.2.49, finding 4) — {scale} in a title block named one frame's scale on a page with several: a 1:5,000 plan with a 1:25,000 map beside it printed 1:5,000 or
// 1:25,000 by which came first, and a 1:2,000 section at 2x vertical exaggeration beside the plan was not said at all. Frames that differ now print "See individual frames", in any order.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pageScaleText, sectionWidthForScale, sheetScaleText } from "../src/lib/layoutGeometry.js";

const n = (v) => v.toLocaleString(), SEE = "See individual frames";
const plan = (scale, id = `p${scale}`) => ({ id, type: "drillplan", scale, w: 600, h: 400 });
const map = (scale, more = {}) => ({ id: `v${scale}`, type: "viewport", src: "x", planView: true, trueScale: true, fixedScale: scale, capturedFixedScale: scale, w: 600, h: 400, worldHeightAtTarget: 5000, ...more });
const oblique = (scale) => map(scale, { id: `o${scale}`, planView: false });
const section = (scale, ve = 1, more = {}) => { const el = { id: `s${scale}_${ve}`, type: "image", worldWidthAtCaptureM: 600, verticalExaggeration: ve, h: 200, ...more }; return { ...el, w: sectionWidthForScale(el, scale) }; };
const orders = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => orders([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r])));
const says = (els, want, why) => { for (const o of orders(els)) assert.equal(pageScaleText(o), want, `${why}: ${o.map((e) => e.id).join(", ")}`); };

test("frames at different scales print none of them, in any order", () => {
  says([plan(5000), map(25000)], SEE, "a plan and a smaller-scale map");
  says([plan(5000), plan(25000)], SEE, "two plans");
  says([map(5000), map(25000)], SEE, "two views");
  says([plan(5000), section(2000, 2)], SEE, "a plan and a section");
  says([map(5000), section(2000)], SEE, "a view and a section");
  says([section(1000), section(2000)], SEE, "two sections");
  says([section(1000, 1), section(1000, 2)], SEE, "the same scale along the section, another vertical exaggeration");
  says([plan(2000), section(2000, 2)], SEE, "a plan and a stretched section");
  says([plan(5000), map(5000), section(2000)], SEE, "two that agree and one that does not");
  says([plan(5000), { ...map(0), trueScale: false, capturedFixedScale: null, fixedScale: 0, worldHeightAtTarget: 9000, capW: 600, capH: 400 }], SEE, "a perspective view from above, at another scale");
});

test("frames that agree print today's text", () => {
  says([plan(5000)], `1 : ${n(5000)}`, "one plan");
  says([plan(5000), map(5000)], `1 : ${n(5000)}`, "a plan and a view");
  says([map(5000), { ...map(5000), id: "v2" }], `1 : ${n(5000)}`, "two views");
  says([section(1000)], `1 : ${n(1000)} along the section`, "one section");
  says([section(1000, 2)], `1 : ${n(1000)} along the section, 2x vertical exaggeration`, "one section, stretched");
  says([section(1000, 2), { ...section(1000, 2), id: "again" }], `1 : ${n(1000)} along the section, 2x vertical exaggeration`, "two of them");
  says([plan(2000), { ...section(2000), w: section(2000).w * 1.0002 }], `1 : ${n(2000)} along the section`, "a width rounded to the page's pixels is no other scale");
  says([map(5000, { ve: 2 })], `1 : ${n(5000)}, vertical exaggeration 2×`, "a stretched view alone");
  assert.equal(pageScaleText([]), ""); assert.equal(pageScaleText(null), ""); says([{ id: "t", type: "title" }], "", "no frame");
});

test("an oblique view gives no map scale beside a real one (#2606, #2139); two of them that differ name none", () => {
  says([plan(5000), oblique(25000)], `1 : ${n(5000)}`, "a plan and an oblique view");
  says([map(5000), oblique(25000)], `1 : ${n(5000)}`, "a map and an oblique view");
  says([section(1000), oblique(25000)], `1 : ${n(1000)} along the section`, "a section and an oblique view");
  assert.match(pageScaleText([oblique(25000)]), /view plane/);
  says([oblique(25000), oblique(10000)], SEE, "two oblique views");
});

test("a plan sheet's name keeps its own plan's scale; the phrase is in every language", () => {
  const own = plan(5000, "drillplan_77"), els = [map(25000), own, { id: "sheetname_77", type: "text", text: "Drill plan {scale}" }];
  assert.equal(sheetScaleText(els[2], els), `1 : ${n(5000)}`); assert.equal(sheetScaleText({ id: "text_1", type: "text" }, els), SEE); assert.equal(sheetScaleText({ id: "sheetname_78", type: "text" }, els), SEE, "its plan was deleted");
  for (const l of ["es", "pt", "fr", "ar"]) assert.ok(JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"))[SEE], l);
  assert.match(readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8"), /sheetScaleText\(el, ctx\.els\)/);
});
