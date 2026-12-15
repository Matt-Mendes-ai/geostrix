// TASKS.csv #5206 (the figure standard, docs/figure-standard.md; Matt 2026-12-15) — the Help diagrams take their colours, line weights, markers and label sizes from the shared figure tokens
// (src/styles/app.css --fig-*, src/help/diagrams/figureStyle.js). Pins: every token has a light AND a dark value with enough contrast; the figures on the tokens carry no raw colour and
// no hard-coded line weight; the figures not yet moved over (#5207) do not gain raw colours; the geometry never mirrors. Pure source reads.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { FIG, FIG_TOKENS, FIG_COLOUR_TOKENS, WEIGHT, line, band, marker, label, note, rad, halo } from "../src/help/diagrams/figureStyle.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const css = read("../src/styles/app.css");
const block = (re) => { const m = css.match(re); assert.ok(m, `block ${re}`); return m[1]; };
const light = block(/(\n:root \{\n  --fig-ink[\s\S]*?\n\})/);
const dark = block(/(:root\[data-theme="dark"\], \[data-theme="dark"\] \{[\s\S]*?\n\})/);
const val = (src, name) => (src.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`)) || [])[1];

const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("every colour token is declared, in light and in dark, and every token is one the module names", () => {
  for (const t of FIG_COLOUR_TOKENS) { assert.ok(val(light, t), `${t} light`); assert.ok(val(dark, t), `${t} dark`); }
  for (const t of FIG_TOKENS) assert.ok(new RegExp(`${t}:`).test(css), `${t} is declared in app.css`);
  for (const [role, v] of Object.entries(FIG)) assert.match(v, /^var\(--fig-[a-z-]+\)$/, role);
  assert.deepEqual(Object.values(WEIGHT), ["var(--fig-w-context)", "var(--fig-w-boundary)", "var(--fig-w-focus)"]);
  assert.match(css, /--fig-w-context: 1px;/); assert.match(css, /--fig-w-boundary: 1\.5px;/); assert.match(css, /--fig-w-focus: 2\.5px;/);
  assert.match(css, /@media print \{ :root \{ --fig-label-size: 10pt; --fig-note-size: 9pt; \} \}/, "9 pt is the least a figure prints at");
  assert.match(css, /--fig-label-size: var\(--font-size-base\);/, "follows the text size setting");
});
test("the reference colours of the standard are the light values", () => {
  assert.equal(val(light, "--fig-ink"), "#163747");
  assert.equal(val(light, "--fig-include"), "#006965");
  assert.equal(val(light, "--fig-context"), "#637784");
  assert.equal(val(light, "--fig-active-fill").toLowerCase(), "#ffe5ad");
  assert.equal(val(light, "--fig-active-line"), "#94600e");
});
test("contrast: type and examples against the surface, the chosen range's boundary against it, ink on the range's fill (light and dark)", () => {
  for (const [name, src] of [["light", light], ["dark", dark]]) {
    const v = (t) => val(src, t) || val(light, t), surface = v("--fig-surface");
    for (const t of ["--fig-ink", "--fig-include", "--fig-context"]) assert.ok(contrast(v(t), surface) >= 4.5, `${name} ${t} on the surface: ${contrast(v(t), surface).toFixed(2)}`);
    assert.ok(contrast(v("--fig-active-line"), surface) >= 3, `${name} active boundary on the surface`);
    assert.ok(contrast(v("--fig-ink"), v("--fig-active-fill")) >= 4.5, `${name} ink on the active fill`);
    assert.ok(contrast(v("--fig-active-line"), v("--fig-active-fill")) >= 3, `${name} boundary on its own fill`);
  }
});
test("the shared styles use only tokens, never colour alone: filled against open markers, a boundary line on the range, dashes are the inferred lines", () => {
  const all = JSON.stringify({ line, band, marker, label: label(), note: note(), halo });
  assert.ok(!/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i.test(all), "no raw colour in the shared styles");
  assert.notEqual(marker.in.fill, marker.out.fill, "in = filled, out = open (a different fill AND stroke)");
  assert.notEqual(marker.in.stroke, marker.out.stroke);
  assert.ok(band.stroke && band.fill && band.stroke !== band.fill, "the chosen range has a fill and its own boundary");
  assert.ok(line.inferred.strokeDasharray && !line.boundary.strokeDasharray && !line.focus.strokeDasharray, "dashed = inferred; measured lines are solid");
  assert.equal(line.focus.vectorEffect, "non-scaling-stroke", "weights are at display size");
  assert.equal(label().fontVariantNumeric, "tabular-nums");
  assert.equal(Math.round(rad(180) * 1000), Math.round(Math.PI * 1000));
});

test("the manual builds its stylesheet with the figure tokens too (light values, sizes of its own page)", () => {
  assert.match(read("../scripts/manual/site.jsx"), /\(\?:color\|shadow\|font-size\|tier\|fig\)/);
  assert.match(read("../scripts/manual/help.css"), /--fig-label-size: var\(--font-size-base\)/);
  assert.match(read("../website/help/help.css"), /--fig-ink: #163747;/);
});

const FIGS = ["geochem", "geophysics", "geophysicsB", "gettingStarted", "index", "layout", "mapping", "maps", "modelling", "modellingB", "pictures", "sections"];
const rawColours = (src) => (src.replace(/\/\/[^\n]*/g, "").match(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g) || []).length;
// a figure moved onto the tokens (#5207: one per commit) is listed here with 0; the others may only go DOWN from their count today (their own geology colours and ramps are not part of the standard)
const MOVED = ["sections"];
const RAW_COUNT = { geochem: 0, geophysics: 7, geophysicsB: 0, gettingStarted: 0, index: 12, layout: 3, mapping: 0, maps: 0, modelling: 12, modellingB: 0, pictures: 0 };
test("a figure on the tokens carries no raw colour and no typed line weight; the others do not gain raw colours", () => {
  for (const f of FIGS) {
    const src = read(`../src/help/diagrams/${f}.jsx`), n = rawColours(src);
    if (MOVED.includes(f)) {
      assert.equal(n, 0, `${f}.jsx has ${n} raw colours: take them from figureStyle.js`);
      assert.ok(!/strokeWidth=\{\d/.test(src) && !/strokeWidth: ?\d/.test(src), `${f}.jsx: line weights come from WEIGHT`);
      assert.ok(!/var\(--color-/.test(src), `${f}.jsx: colours come from the --fig-* roles`);
    } else assert.ok(n <= RAW_COUNT[f], `${f}.jsx gained raw colours (${n} > ${RAW_COUNT[f]})`);
  }
});
test("the section figures: geometry in a dir=ltr frame, the key follows the reading direction, aria-hidden (the page's alt describes it)", () => {
  const parts = read("../src/help/diagrams/figureParts.jsx"), sec = read("../src/help/diagrams/sections.jsx");
  assert.match(parts, /<div dir="ltr" style=\{\{ direction: "ltr" \}\}>\s*<svg viewBox=\{viewBox\} width="100%" aria-hidden="true"/);
  assert.match(parts, /<FigKey items=\{keyItems\} \/>/);
  assert.ok(!/<FigKey|dir="ltr"/.test(sec.replace(/\/\/[^\n]*/g, "")), "sections.jsx draws only through the shared frame");
  for (const id of ["sectionLine", "fenceLines", "slabPlan", "sectionWindow"]) assert.match(sec, new RegExp(`${id}: ${id[0].toUpperCase() + id.slice(1)}`));
  assert.match(sec, /import \{ FigFrame, Arrow, NorthArrow, Dot, Badge \} from "\.\/figureParts\.jsx";/);
  assert.ok((sec.match(/<Dot /g) || []).length >= 3 && /inside=\{/.test(sec), "membership is a filled or an open dot");
});
test("every label in the section figures is a tr() key that exists in all five languages", () => {
  const sec = read("../src/help/diagrams/sections.jsx"), keys = [...sec.matchAll(/tr\("((?:[^"\\]|\\.)*)"\)/g)].map((m) => JSON.parse(`"${m[1]}"`));
  assert.ok(keys.length >= 15);
  for (const l of ["es", "pt", "fr", "ar"]) { const d = JSON.parse(read(`../src/locales/${l}.json`)); for (const k of keys) assert.ok(k in d, `${l}: ${k}`); }
});
