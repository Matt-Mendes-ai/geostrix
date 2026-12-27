// TASKS.csv #5764 — Grade-tonnage's chart: "tonnes" and "mean grade" were written inside the plot, on the lines they name. Since #5779 they are in a key over the plot, and each axis runs to a round
// value at or above its highest point. The chart is drawn here as the dialog draws it.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

// the chart is part of a large dialog: its own lines are taken from the source and run, with the rows given
const src = fs.readFileSync(new URL("../src/components/GradeTonnageModal.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const cut = (from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a); assert.ok(a > 0 && b > a, from); return src.slice(a, b + to.length); };
const code = `import React from "react"; import { renderToStaticMarkup } from "react-dom/server"; import { curveRuns } from "./src/lib/gradeTonnage.js"; import { threeFigures as sig } from "./src/lib/tonnageFigures.js"; import { t as tr } from "./src/lib/i18n.js";
import { axisTicks } from "./src/lib/numberFormat.js"; import { fmtNum } from "./src/lib/i18n.js";
${cut("const sig4 = ", "\n")}${cut("const axisOf = ", "\n")}${cut("const scaleOf = ", "\n")}
export const draw = ({ rows, tonnesOn, unit: unitL }) => { const W = 560, mark = null; ${cut("  const H = 218", 'fill={color} /> : null));')} return renderToStaticMarkup(${cut("<svg viewBox={`0 0 ${W} ${H}`}", "</svg>")}); };`;
const dir = mkTemp(path.join(os.tmpdir(), "gs5764-")), out = path.join(dir, "chart.mjs");
await build({ stdin: { contents: code, resolveDir: path.resolve("."), loader: "jsx" }, bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error", loader: { ".json": "json" }, banner: { js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" } });
const { draw } = await import(pathToFileURL(out).href);

const ROWS = {
  "tonnes fall, grade rises": [[0, 9.33e6, 295], [220, 7.15e6, 330], [300, 4.67e6, 370], [430, 6.3e5, 435]],
  "both flat along the top": [[0, 100, 5], [1, 100, 5], [2, 100, 5]],
  "the grade falls at the end": [[0, 100, 2], [1, 60, 9], [2, 30, 3]],
};
const rows = (list) => list.map(([cutoff, tonnes, meanGrade]) => ({ cutoff, tonnes, volumeM3: tonnes / 2.7, meanGrade, blocks: 1 }));
const attr = (t, k) => Number(new RegExp(` ${k}="([-\\d.]+)"`).exec(t)?.[1]);
const read = (html) => ({
  lines: [...html.matchAll(/<polyline[^>]*>/g)].map((m) => ({ colour: /stroke="(#\w+)"/.exec(m[0])[1], pts: / points="([^"]+)"/.exec(m[0])[1].split(" ").map((p) => p.split(",").map(Number)) })),
  names: [...html.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)].map((m) => ({ text: m[2], x: attr(m[1], "x"), y: attr(m[1], "y"), colour: /fill="(#\w+)"/.exec(m[1])[1], end: m[1].includes('text-anchor="end"') })),
});

for (const [what, list] of Object.entries(ROWS)) test(`#5764 ${what}: no name inside the plot, and each axis reaches a round value over its line`, () => {
  for (const tonnesOn of [true, false]) {
    const { lines, names } = read(draw({ rows: rows(list), tonnesOn, unit: "ppm" }));
    assert.equal(lines.length, 2); assert.deepEqual(names.filter((n) => /tonnes|volume|mean/i.test(n.text)), []);
    const [q, g] = lines.map((l) => l.colour), of = (c) => names.filter((n) => n.colour === c && Number.isFinite(n.y));
    for (const [c, l] of [[q, lines[0]], [g, lines[1]]]) {
      const ticks = of(c); assert.ok(ticks.length >= 2, "an axis with its numbers");
      const top = Math.min(...ticks.map((n) => n.y - 4)); assert.ok(top <= Math.min(...l.pts.map((p) => p[1])) + 1e-6 && top >= 0, "the line stays under the axis's highest number");
      assert.equal(ticks[0].text, "0");
    }
  }
});

test("#5764 the key over the plot names both lines with their units, in the lines' colours", () => {
  assert.match(src, /data-curve-key=""[^\n]*color: "#2f6fe0"[^\n]*tr\("Tonnes \(\{unit\}\)", \{ unit: qu \}\)[^\n]*color: "#c0392b"[^\n]*tr\("Mean grade \(\{unit\}\)"/);
});
