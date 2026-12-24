// #5704 — the Report section is drawn in GeoStrix's own figure style: the figure tokens' colours, legible on paper, intercepts told apart without colour.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FIG_VALUES } from "../src/help/diagrams/figureStyle.js";

const src = readFileSync(new URL("../src/components/SectionReport.jsx", import.meta.url), "utf8");
const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

test("ink, quiet text and both intercept colours read on paper", () => {
  const { ink, context, include, surface } = FIG_VALUES.light;
  for (const [name, c] of Object.entries({ ink, context, include })) assert.ok(contrast(c, surface) >= 4.5, `${name} ${contrast(c, surface).toFixed(2)}`);
});

test("the roles come from the figure tokens; the earlier blue and red are gone", () => {
  assert.match(src, /const \{ ink: INK, context: QUIET, include: PAY, surface: PAPER \} = FIG_VALUES\.light;/);
  assert.match(src, /const HIGH = INK;/);
  assert.ok(contrast(FIG_VALUES.light.ink, FIG_VALUES.light.include) >= 1.8, "the two bars differ in lightness too");
  assert.doesNotMatch(src, /#eef4fb|#2b4a85|#1f3a5f|#6ea8e8|#d7382f|#6e0b14/i);
});

test("never colour alone: the second cut-off's bar is wider, in the drawing and in the key; bars and holes are cased in paper", () => {
  const widths = [...src.matchAll(/stroke=\{(PAY|HIGH)\} strokeWidth="(\d+)"/g)].map((m) => [m[1], Number(m[2])]);
  assert.deepEqual(widths, [["PAY", 7], ["HIGH", 12]]);
  assert.match(src, /kind === "bar" \? line\(PAY, 7\) : kind === "high" \? line\(HIGH, 12\)/);
  assert.match(src, /stroke=\{PAPER\} strokeWidth="10"/);
  assert.match(src, /stroke=\{PAPER\} strokeWidth="4\.5"/);
});
