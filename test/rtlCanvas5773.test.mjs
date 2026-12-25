// TASKS.csv #5773 — in Arabic a canvas on the page took the page's right-to-left direction, and text drawn at a left edge ran off it: the
// Maps northing labels were cut off and "500,050 E" was drawn left of its grid line. Canvas coordinates are physical, as an SVG's are.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { drawCallouts } from "../src/lib/collarCallouts.js";

test("#5773 a right-to-left page draws its svg and its canvas left to right", () => {
  const css = readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8");
  assert.match(css, /^\[dir="rtl"\] svg, \[dir="rtl"\] canvas \{ direction: ltr; \}/m);
});

test("#5773 a collar callout's translated '+n more' is laid out right to left in Arabic, and left to right otherwise", () => {
  const draw = (more) => {
    const drawn = [], ctx = { direction: "inherit", textAlign: "start", measureText: (t) => ({ width: String(t).length * 5.5 }), strokeText() {}, fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {}, arc() {},
      fillText(t) { drawn.push({ t, direction: this.direction, textAlign: this.textAlign }); } };
    const pad = Array.from({ length: 11 }, (_, i) => ({ hole_id: `SYN-${i + 1}`, x: i * 0.1, y: 0 }));
    drawCallouts(ctx, pad, (x) => 200 + x, (y) => 200 - y, { w: 400, h: 400 }, { mPerPx: 1, more });
    return { line: drawn.find((d) => d.t === more(4)), id: drawn.find((d) => d.t === "SYN-1"), after: [ctx.direction, ctx.textAlign] };
  };
  const ar = draw((n) => `+${n} \u0623\u062e\u0631\u0649`);
  assert.deepEqual([ar.line.direction, ar.line.textAlign], ["rtl", "left"], "the anchor stays at the box's left edge");
  assert.equal(ar.id.direction, "inherit");
  assert.deepEqual(ar.after, ["inherit", "start"]);
  assert.deepEqual([draw((n) => `+${n} more`).line.direction], ["inherit"]);
});
