// #5704 — the Report section is drawn in GeoStrix's own figure style: the figure tokens' colours, legible on paper, intercepts told apart without colour.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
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

test("the title block goes where the choice says, and the figure grows to hold it", async (t) => {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "gs-sr5704-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "sr.bundle.mjs");
  writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "SectionReport.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default;
  const { renderToStaticMarkup } = await import("react-dom/server");
  const data = { holes: [{ hole_id: "Z-1", trace: [{ x: 100, y: 0, z: 500, md: 0 }, { x: 130, y: 0, z: 380, md: 124 }] }], section: { ax: 0, ay: 0, bx: 300, by: 0, azimuth: 90, lengthM: 300 } };
  const draw = (block) => {
    const svg = renderToStaticMarkup(React.createElement(SectionReport, { data, svgRef: null, geomRef: null, labels: { block, offsets: {} } }));
    const [, , w, h] = /viewBox="([^"]+)"/.exec(svg)[1].split(" ").map(Number);
    const rect = /<g data-title-block=""[^>]*><rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(svg).slice(1).map(Number);
    const frame = /<clipPath id="[^"]*"><rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(svg).slice(1).map(Number);
    const moved = (/<g data-drawing="" transform="translate\(([\d.]+) ([\d.]+)\)"/.exec(svg) || [0, 0, 0]).slice(1).map(Number);
    return { w, h, b: { x: rect[0], y: rect[1], w: rect[2], h: rect[3] }, f: { x: frame[0] + moved[0], y: frame[1] + moved[1], w: frame[2], h: frame[3] } };
  };
  const at = Object.fromEntries(["section", "below", "above", "left", "right"].map((k) => [k, draw(k)]));
  for (const [k, { w, h, b }] of Object.entries(at)) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= w && b.y + b.h <= h, `${k}: inside the picture`);
  const on = at.section;
  assert.ok(on.b.x >= on.f.x && on.b.x + on.b.w <= on.f.x + on.f.w && on.b.y >= on.f.y && on.b.y + on.b.h <= on.f.y + on.f.h, "on the section");
  assert.ok(at.below.b.y >= at.below.f.y + at.below.f.h, "below");
  assert.ok(at.above.b.y + at.above.b.h <= at.above.f.y, "above");
  assert.ok(at.left.b.x + at.left.b.w <= at.left.f.x, "left");
  assert.ok(at.right.b.x >= at.right.f.x + at.right.f.w, "right");
  assert.deepEqual(draw(undefined), on, "on the section by default");
  for (const k of ["below", "above"]) assert.ok(at[k].b.w === at[k].f.w && at[k].b.w > 4 * at[k].b.h, `${k}: a long shallow strip`);
  for (const k of ["left", "right"]) assert.ok(at[k].b.h / at[k].b.w > on.b.h / on.b.w && at[k].b.w < on.b.w * 0.7, `${k}: a narrow column`);
});

test("exports add no second key to the Report figure, and each place keeps its own drag", () => {
  const w = (readFileSync(new URL("../src/components/SectionWindow.jsx", import.meta.url), "utf8") + readFileSync(new URL("../src/components/SectionControls.jsx", import.meta.url), "utf8"));
  assert.match(w, /const exportOpts = \(\) => \(showKey && !report /);
  assert.match(w, /onChange=\{\(v\) => changeLabels\(\{ block: v \}\)\}/);
  assert.match(src, /const blockKey = onSection \? "titleblock" : `titleblock-\$\{where\}`;/);
});
