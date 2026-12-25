// TASKS.csv #5764 — Grade-tonnage's chart: "tonnes" and "mean grade" were written inside the plot, on the lines they name. The chart is drawn here as the dialog draws it.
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
${cut("const compact = ", "\n")}
export const draw = ({ rows, tonnesOn, unit: unitL }) => { ${cut("  const W = 460", 'fill={color} />));')} return renderToStaticMarkup(${cut("<svg viewBox={`0 0 ${W} ${H}`}", "</svg>")}); };`;
const dir = path.join(os.tmpdir(), `gs5764-${process.pid}`), out = path.join(dir, "chart.mjs");
process.on("exit", () => fs.rmSync(dir, { recursive: true, force: true }));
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

for (const [what, list] of Object.entries(ROWS)) test(`#5764 ${what}: no line reaches the band of its names`, () => {
  for (const tonnesOn of [true, false]) {
    const { lines, names } = read(draw({ rows: rows(list), tonnesOn, unit: "ppm" }));
    const q = names.find((n) => n.text === (tonnesOn ? "tonnes" : "volume (m³)")), g = names.find((n) => n.text === "mean grade");
    assert.ok(q && g && lines.length === 2);
    const top = Math.min(...lines.flatMap((l) => l.pts.map((p) => p[1]))) - 1; // a line is 2 wide
    for (const n of [q, g]) assert.ok(n.y + 3 <= top, `${n.text}: its foot at ${n.y + 3}, the highest line at ${top}`);
    for (const n of [q, g]) assert.ok(n.y - 9 >= 0, "inside the picture");
    assert.equal(q.colour, lines[0].colour); assert.equal(g.colour, lines[1].colour);
  }
});

test("#5764 the two names do not meet in any language", () => {
  const { names } = read(draw({ rows: rows(ROWS["tonnes fall, grade rises"]), tonnesOn: false, unit: "ppm" })), q = names.find((n) => n.text === "volume (m³)"), g = names.find((n) => n.text === "mean grade");
  assert.ok(!q.end && g.end);
  for (const l of ["en", "es", "pt", "fr", "ar"]) {
    const D = l === "en" ? {} : JSON.parse(fs.readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8")), w = (k) => (D[k] || k).length * 7; // 7 for a letter of size 10 is wide
    for (const k of ["tonnes", "volume (m³)"]) assert.ok(q.x + w(k) + 10 < g.x - w("mean grade"), `${l}: ${k}`);
  }
});
