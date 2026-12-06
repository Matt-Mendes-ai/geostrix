// TASKS.csv #4316 (Matt: "add the plot's edges to resize") — drag the section plot's left / right edge to set Length, its top / bottom edge to set Top /
// Bottom (#4315), at zoom Fit with no drawing tool on; Escape cancels, a double-click on an edge sets that value back to Auto, and the section is rebuilt
// once, on release. Synthetic geometry only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { edgeAt, edgeValue, outlineRect, snapStep, EDGE_KEY, EDGE_CURSOR } from "../src/lib/sectionEdgeDrag.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
// a fitted drawing: frame margin 60, 1100 wide; 0-250 m along the line (4 units per m), 760-1240 m elevation at VE 1
const g = { pad: 60, H: 60 + 480 * 3.92 + 60, L0: 0, L1: 250, Z0: 760, Z1: 1240, hScale: 3.92, vScale: 3.92 };
const plot = { x0: 60, y0: 60, w: 250 * 3.92, h: 480 * 3.92 };
const sx = (l) => g.pad + (l - g.L0) * g.hScale, sz = (z) => g.H - g.pad - (z - g.Z0) * g.vScale;

test("which edge is under the pointer: within the tolerance, the nearer one at a corner, none inside or outside the frame", () => {
  assert.equal(edgeAt({ x: 60 + 3, y: 500 }, plot, 6), "left");
  assert.equal(edgeAt({ x: plot.x0 + plot.w - 4, y: 500 }, plot, 6), "right");
  assert.equal(edgeAt({ x: 400, y: 60 - 5 }, plot, 6), "top");
  assert.equal(edgeAt({ x: 400, y: plot.y0 + plot.h + 2 }, plot, 6), "bottom");
  assert.equal(edgeAt({ x: 400, y: 500 }, plot, 6), null); // inside: drawing, labels and pan as before
  assert.equal(edgeAt({ x: 20, y: 500 }, plot, 6), null); // the axis labels
  assert.equal(edgeAt({ x: 62, y: 59 }, plot, 6), "top"); // 1 unit from the top, 2 from the left
  assert.equal(edgeAt({ x: 61, y: 500 }, plot, 0), null);
  assert.deepEqual([EDGE_KEY.left, EDGE_KEY.right, EDGE_KEY.top, EDGE_KEY.bottom], ["lengthM", "lengthM", "zTop", "zBottom"]);
  assert.equal(EDGE_CURSOR.right, "ew-resize"); assert.equal(EDGE_CURSOR.bottom, "ns-resize");
});

test("a drag sets the width the outline shows and the elevations under the pointer, snapped to round numbers", () => {
  assert.equal(edgeValue("right", { x: sx(743), y: 0 }, g), 740); // dragged out to 743 m along: 740 m wide (10 m steps)
  assert.equal(edgeValue("left", { x: sx(-500), y: 0 }, g), 750); // the left edge dragged 500 m out: 750 m
  assert.equal(edgeValue("right", { x: sx(1312), y: 0 }, g), 1300); // past 1 km: 50 m steps
  assert.equal(edgeValue("right", { x: sx(-80), y: 0 }, g), 10); // never under one step
  assert.equal(edgeValue("top", { x: 0, y: sz(1153) }, g), 1150);
  assert.equal(edgeValue("bottom", { x: 0, y: sz(846) }, g), 850);
  assert.equal(edgeValue("top", { x: 0, y: sz(500) }, g), 770); // kept a step above the bottom
  assert.equal(edgeValue("bottom", { x: 0, y: sz(1300) }, g), 1230); // and below the top
  assert.equal(snapStep(999), 10); assert.equal(snapStep(1001), 50);
});

test("the outline moves the dragged edge only", () => {
  const right = outlineRect("right", 740, g);
  assert.equal(right.x0, sx(0)); assert.ok(Math.abs(right.x1 - sx(740)) < 1e-9); assert.equal(right.y0, sz(1240)); assert.equal(right.y1, sz(760));
  const left = outlineRect("left", 750, g);
  assert.equal(left.x1, sx(250)); assert.ok(Math.abs(left.x1 - left.x0 - 750 * g.hScale) < 1e-9);
  const top = outlineRect("top", 1150, g);
  assert.ok(Math.abs(top.y0 - sz(1150)) < 1e-9 && top.y1 === sz(760) && top.x0 === sx(0) && top.x1 === sx(250));
  const bottom = outlineRect("bottom", 850, g);
  assert.ok(Math.abs(bottom.y1 - sz(850)) < 1e-9 && bottom.y0 === sz(1240));
});

test("wired: Fit only and no drawing tool, release sets #4315's value once, Escape cancels, double-click = Auto", () => {
  const w = read("../src/components/SectionWindow.jsx");
  assert.match(w, /if \(modeRef\.current \|\| spaceRef\.current \|\| !isFit\(zoomRef\.current\)\) return null;/);
  assert.match(w, /const p = unitPoint\(info, e\), edge = edgeAt\(p, info\.plot, 6 \/ info\.unitPx\);/);
  assert.match(w, /if \(commit && movedRef\.current && ed\?\.value != null\) extentRef\.current\?\.\(EDGE_KEY\[ed\.edge\], ed\.value, true\);/); // on release only
  assert.match(w, /const onUp = \(\) => \{ if \(edgeRef\.current\) \{ endEdge\(true\); return; \}/);
  assert.match(w, /if \(e\.key === "Escape" && edgeRef\.current\) \{ e\.preventDefault\(\); e\.stopPropagation\(\); endEdge\(false\); return; \}/);
  assert.match(w, /const onCancel = \(\) => \{ if \(edgeRef\.current\) endEdge\(false\); else onUp\(\); \};/);
  assert.match(w, /const h = edgeInfo\(e\); if \(h\) \{ extentRef\.current\?\.\(EDGE_KEY\[h\.edge\], null\); return; \}/);
  // the pointer-down on an edge stops before the pan, the label drag and the drawing clicks
  const down = w.slice(w.indexOf("const onDown = (e) => {"), w.indexOf("const pan = e.button === 1"));
  assert.match(down, /if \(h\) \{ e\.preventDefault\(\); e\.stopPropagation\(\);/);
  assert.match(w, /el\.addEventListener\("pointerdown", onDown, true\);/); // capture: before the labels' own handlers
  assert.match(w, /extentRef\.current = setExtent;/);
  assert.match(w, /next = v == null \? null : k === "lengthM" \|\| elevation \? v : v - rlOffW;/); // a dragged edge's value is an elevation, not RL
  assert.match(w, /fit: printing \? geomRef\.current\?\.fit : \{ pad: PAD, H, L0: minL, L1: maxL, Z0: minZ, Z1: maxZ, hScale: hScale0, vScale: vScale0 \} \};/);
  assert.match(w, /\{edgeDrag && <div data-edge-outline=\{edgeDrag\.edge\}/);
});
