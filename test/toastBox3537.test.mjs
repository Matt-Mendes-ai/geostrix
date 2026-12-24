// TASKS.csv #3537 (Fireweed rehearsal) — the Identify panel opened over the close button of a long, sticky notice toast. While the panel is
// open the toast keeps to the space left of it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { toastBoxStyle, IDENTIFY_PANEL, GUIDE_CARD } from "../src/lib/viewer/toastBox.js";

test("closed: centred, up to 70 % (as before); open: left of the panel with a gap, centred there", () => {
  assert.deepEqual(toastBoxStyle(false), { position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)", maxWidth: "70%", pointerEvents: "none" });
  const s = toastBoxStyle(true);
  assert.equal(s.left, 12); assert.equal(s.justifyContent, "center"); assert.equal(s.pointerEvents, "none");
  const clear = Number(/min\((\d+)px, 50%\)/.exec(s.right)[1]);
  assert.equal(clear, IDENTIFY_PANEL.right + IDENTIFY_PANEL.width + 12);
  // the rehearsal's window: a 1,920-px screen, a view about 1,610 px wide — the toast's box ends left of the panel's left edge
  const W = 1610, panelLeft = W - IDENTIFY_PANEL.right - IDENTIFY_PANEL.width, boxRight = W - Math.min(clear, W / 2);
  assert.ok(boxRight < panelLeft, `${boxRight} < ${panelLeft}`);
});

// TASKS.csv #5610 — the guided tool's card, docked at the top left, covered the start of the message
test("guided card open: right of the card with a gap, and left of the view's buttons; with both open some width is left on any window", () => {
  const px = (v, W) => (typeof v === "number" ? v : Math.min(Number(/min\((\d+)px/.exec(v)[1]), (Number(/(\d+)%/.exec(v)[1]) / 100) * W));
  const s = toastBoxStyle(false, true), cardRight = GUIDE_CARD.left + GUIDE_CARD.width;
  for (const W of [900, 1200, 1610]) { assert.ok(px(s.left, W) > cardRight, `${W}`); assert.ok(W - px(s.right, W) - px(s.left, W) > 300, `${W}`); }
  assert.equal(s.right, IDENTIFY_PANEL.right); assert.equal(s.justifyContent, "center"); assert.equal(s.transform, undefined);
  const both = toastBoxStyle(true, true);
  for (const W of [600, 900, 1200, 1610]) assert.ok(W - px(both.left, W) - px(both.right, W) >= 0.19 * W, `${W}`);
  assert.ok(px(both.left, 1610) > cardRight); assert.ok(px(both.right, 1610) > IDENTIFY_PANEL.right + IDENTIFY_PANEL.width);
});

test("wiring: the panel's place and the toast's box come from one place", () => {
  const p = readFileSync(new URL("../src/components/IdentifyPanel.jsx", import.meta.url), "utf8");
  assert.match(p, /style=\{\{ position: "absolute", \.\.\.IDENTIFY_PANEL, maxHeight:/);
  const vm = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(vm, /style=\{toastBoxStyle\(identify\.on, !!guided && \(mode === "view" \|\| mode === "modelling"\)\) \/\* #3537/);
  assert.match(readFileSync(new URL("../src/modules/viewer/guided/GuidedTool.jsx", import.meta.url), "utf8"), /const card = \{ position: "absolute", \.\.\.GUIDE_CARD,/);
});
