// TASKS.csv #5873 — Geochem's message box scrolls to its newest message.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { showNewest } from "../src/lib/newestInView.js";

// a box at y = 100 with a 1 px border: `heights` are its messages, `view` its inner height
function box(heights, view, scrollTop = 0) {
  const total = heights.reduce((a, b) => a + b, 0), start = total - (heights.at(-1) || 0);
  const b = { clientTop: 1, clientHeight: view, scrollHeight: Math.max(total, view), scrollTop, getBoundingClientRect: () => ({ top: 100 }) };
  b.lastElementChild = heights.length ? { getBoundingClientRect: () => ({ top: 101 + start - b.scrollTop }) } : null;
  return b;
}

test("a short newest message is shown whole, at the bottom of the box", () => {
  for (const was of [0, 40, 90]) { const b = box([120, 80, 30], 140, was); showNewest(b); assert.equal(b.scrollTop, 90); }
});
test("a newest message taller than the box is shown from its first line", () => {
  const b = box([120, 300], 140); showNewest(b); assert.equal(b.scrollTop, 120);
});
test("nothing moves when everything fits, and an empty or missing box is no error", () => {
  const b = box([30, 30], 140); showNewest(b); assert.equal(b.scrollTop, 0);
  showNewest(box([], 140)); showNewest(null);
});
test("Geochem's message box uses it, on the element that scrolls", () => {
  const src = readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.match(src, /const noticeBox = useNewestInView\(notices\);/);
  assert.match(src, /<div ref=\{noticeBox\} data-notice-box="" style=\{\{[^\n]*maxHeight: 160, overflowY: "auto" \}\}>/);
});
