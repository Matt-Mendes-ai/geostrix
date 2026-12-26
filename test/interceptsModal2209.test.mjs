// TASKS.csv #2209 (review #2174, WA gold) — the Boundary intercepts modal takes one snapshot when it opens and draws only the rows in sight (#5779: it
// paged them by 500 before)
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { loadWindow, openWindow, closeWindows } from "./helpers/toolWindow.mjs";

const m = readFileSync(new URL("../src/components/BoundaryInterceptsModal.jsx", import.meta.url), "utf8");
const v = viewerWithSidebar();

test("the 3D view hands over the function, not a fresh array each render", () => {
  assert.doesNotMatch(v, /intercepts=\{computeIntercepts\(\)\}/);
  assert.match(v, /<BoundaryInterceptsModal\s+getIntercepts=\{computeIntercepts\}/);
});

test("one snapshot per opening; of 6,000 rows only those in sight are drawn, and all are counted", async () => {
  assert.match(m, /const \[snapshot\] = useState\(\(\) => \(getIntercepts \? getIntercepts\(\) \|\| \[\] : null\)\)/);
  const { default: Modal } = await loadWindow("BoundaryInterceptsModal.jsx");
  let asked = 0;
  const picks = Array.from({ length: 6000 }, (_, i) => ({ id: `p${i}`, layerKey: "litho", layerLabel: "Lithology", hole_id: `DH-${i % 9}`, unit: "AND", from: i / 2, x: 1, y: 2, z: 3 }));
  const w = await openWindow(React.createElement(Modal, { getIntercepts: () => { asked++; return picks; }, excludedIntercepts: [], softIntercepts: [], interceptSets: [], onToggle() {}, onToggleSoft() {}, onCancel() {} }), { project: {} });
  const drawn = w.host((n) => n.type === "input" && /^Use: /.test(n.props["aria-label"] || "")).length;
  assert.ok(drawn > 0 && drawn < 120, `${drawn} rows drawn`);
  assert.match(w.text(), /Picks 6,000/);
  assert.equal(asked, 1);
  closeWindows();
  assert.match(m, /return <StepDialog title=\{heading\} onClose=\{onCancel\}/); // Escape still closes it (TASKS.csv #4073 — StepDialog's Escape calls onClose)
});
