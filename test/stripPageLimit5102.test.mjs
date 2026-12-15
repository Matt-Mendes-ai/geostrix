// TASKS.csv #5102 (audit GS-448) — a log longer than the page limit is refused whole, never cut short.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { splitStripLog, PAD_TOP, PAD_BOTTOM } from "../src/lib/stripLogPages.js";

function logEl(depth, ppm = 20) {
  const total = PAD_TOP + depth * ppm + PAD_BOTTOM;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 ${total}" width="120" height="${total}"><rect width="1" height="1"/></svg>`;
  return { id: "l", type: "image", label: "Strip log — SYN-1", src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, naturalW: 120, naturalH: total, depthHeightAtCaptureM: total / ppm, x: 40, y: 60, w: 120, h: total };
}
const split = (depth) => splitStripLog(logEl(depth), { pageW: 794, pageH: 1123, denom: 40, x: 40, y: 60 });

test("#5102 every page or none", () => {
  const long = split(4000);
  assert.equal(long.error, "too-many-pages");
  assert.ok(!long.pages);
  const ok = split(3000);
  assert.ok(!ok.error && ok.pages.length <= 500 && Math.abs(ok.pages.at(-1).to - 3000) < 1e-6, ok.error || String(ok.pages.length));
  assert.match(readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8"), /split\?\.error === "too-many-pages"/);
});
