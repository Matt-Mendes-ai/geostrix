// TASKS.csv #2054 (review #2013, Woodjam) — the Setup group's 'Correlation' tool opened a pane holding only a 'Fence / panel diagram…' launcher
// and a surface-geology note; the hole-to-hole correlation itself (connect, auto-number, sheet correlation) lived in Modelling codes. The
// pane now shows those tools beside the fence launcher (ModellingCodesPane focus "correlate"), from the same state as Modelling codes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { modellingPanesSource } from "./helpers/modellingPanesSource.mjs"; // TASKS.csv #4070 — the panes in their own files

const pane = readFileSync(new URL("../src/components/ModellingCodesPane.jsx", import.meta.url), "utf8");
const panes = modellingPanesSource();

test("the Correlation pane shows the correlation tools beside the fence launcher", () => {
  const i = panes.indexOf('{toolPane === "correlation" && (<>'), j = panes.indexOf("{toolPane === ", i + 10);
  const body = panes.slice(i, j);
  assert.ok(body.includes('tr("Fence / panel diagram…")'));
  assert.ok(body.includes('{mcodesPane("correlate")}'), "the correlation tools");
  assert.match(panes, /\{toolPane === "mcodes" && \(<>[\s\S]{0,600}\{mcodesPane\(null\)\}/, "Modelling codes keeps the whole pane"); // 600: #3606's no-lithology line under the header
  assert.match(panes, /const mcodesPane = \(focus\) => <ModellingCodesPane focus=\{focus\} inArea=/, "one element, one state, for both");
});

test("focus 'correlate' leaves out the codes list and closed bodies, and keeps pick / connect, auto-number and sheets", () => {
  assert.match(pane, /export default function ModellingCodesPane\(\{ focus = null, /);
  // TASKS.csv #5779 group 17 — the jobs are built once; the correlate focus returns early with them, without the codes list and without Body
  const at = pane.indexOf("if (correlate) return (");
  assert.ok(at > 0);
  const part = pane.slice(at, pane.indexOf("const needsLook", at));
  for (const kept of ["{jobs}", "{numberAction.label}", "{numbered}", 'tr("Hole-to-hole correlation: connect intervals of one unit']) assert.ok(part.includes(kept), kept);
  assert.ok(!part.includes("codeRow") && !part.includes("bodyCard"), "no list, no Body");
  assert.match(pane, /hasBody = !!\(onBuildBody && unitBody\) && !correlate;/);
  assert.match(pane, /hasBody && \{ id: "body", Icon: Shapes/, "the closed body: Modelling codes only, when it can be built");
  assert.ok(pane.slice(pane.indexOf("const numberCard = "), pane.indexOf("const runNumbering")).includes('tr("Match sheets between holes")'), "the sheets go with Number");
});
