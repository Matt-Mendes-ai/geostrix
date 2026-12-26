// TASKS.csv #5714 — at print size only one of six result boxes was placed on five holes, over a hole's name and three holes, and the block said
// "5 more not boxed". Now the figure is given room for them, and what still has no box is listed in the title block. Made-up figures.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { FIGURES, measure } from "./helpers/figures5714.mjs";

const PRINT = { textScale: 1.63, printing: true }; // about the text size a Layout snapshot is drawn at
// boxes, listed: what each figure has results for
const WANT = { five: [6, 0], twelve: [6, 6], deep: [5, 0], long: [8, 0] };

async function bundle(t) {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "gs-br5714-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx"; export { layoutStats, CAP } from "../lib/sectionReport.js";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
  const { default: SectionReport, layoutStats, CAP } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default;
  const { renderToStaticMarkup } = await import("react-dom/server");
  const draw = (name, more) => {
    const { data, contacts } = FIGURES[name](), geomRef = { current: null };
    const svg = renderToStaticMarkup(React.createElement(SectionReport, { data, contacts, svgRef: null, geomRef, ...more }));
    return { ...measure(svg), hScale: geomRef.current.hScale, svg };
  };
  return Object.assign(draw, { layoutStats, CAP });
}

// leader lines of two boxes crossing
const turn = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const crossings = (svg) => {
  const leads = [...svg.matchAll(/<g data-result-box="".*?<rect/g)].map(([g]) => {
    const l = g.match(/<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"/);
    return l && [[+l[1], +l[2]], [+l[3], +l[4]]];
  }).filter(Boolean); // a crowded section's leaders are bent, and set out in hole order
  return leads.reduce((n, [a, b], i) => n + leads.slice(i + 1).filter(([c, d]) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0).length, 0);
};

test("every result is boxed or listed, and no box covers a hole, a name, an end depth or an intercept", async (t) => {
  const draw = await bundle(t);
  for (const name of Object.keys(FIGURES)) {
    for (const [size, more] of [["screen", {}], ["print", PRINT]]) {
      const m = draw(name, more), at = `${name}, ${size}`;
      assert.deepEqual([m.boxes.length, m.listed, m.more], [...WANT[name], 0], `${at}: boxes, listed, only counted`);
      assert.deepEqual({ hole: m.overHole, name: m.overName, depth: m.overDepth, bar: m.overBar }, { hole: [], name: [], depth: [], bar: [] }, `${at}: covered`);
      assert.equal(m.overBox, 0, `${at}: a box over a box`);
      assert.equal(m.outside, 0, `${at}: a box off the figure`);
      assert.equal(crossings(m.svg), 0, `${at}: leaders crossing`);
    }
  }
});

test("the room is added to the figure: the section keeps its scale, and a box is shorter at print size", async (t) => {
  const draw = await bundle(t);
  for (const name of Object.keys(FIGURES)) {
    const m = draw(name, PRINT), none = draw(name, { ...PRINT, labels: { boxes: 0 } });
    assert.equal(m.hScale, none.hScale, `${name}: scale`);
    assert.deepEqual([none.boxes.length, none.listed], [0, 0], `${name}: with boxes off there is no list either`);
  }
  // beside a tall section (wider figure; a row above too where that shortens a leader), above a long one (taller)
  const size = (m) => m.view.split("x").map(Number);
  const [w5, h5] = size(draw("five", PRINT)), [w5n, h5n] = size(draw("five", { ...PRINT, labels: { boxes: 0 } }));
  assert.ok(w5 > w5n && h5 >= h5n, `${w5}x${h5} from ${w5n}x${h5n}`);
  const [wl, hl] = size(draw("long", PRINT)), [wln, hln] = size(draw("long", { ...PRINT, labels: { boxes: 0 } }));
  assert.ok(hl > hln && wl === wln, `${wl}x${hl} from ${wln}x${hln}`);
  const lines = draw("five", PRINT).boxes.find((b) => b.id === "PX-102").lines;
  assert.deepEqual(lines, ["134.00 m @ 0.71 % Cu", "downhole, from 78.00 m", "incl. 26.00 m @ 1.14 % Cu", "on the section"]);
});

test("a box placed by hand stays where it was", async (t) => {
  const draw = await bundle(t);
  // where these two boxes were drawn before #5714
  for (const [more, key, was] of [[{}, "box:PX-101|96", [184.76, 279.64]], [PRINT, "box:PX-102|78", [231.63, 498.16]]]) {
    const m = draw("five", { ...more, labels: { offsets: { [key]: [40, -30] } } });
    const box = m.boxes.find((b) => b.id === key.slice(4, key.indexOf("|")));
    assert.ok(Math.abs(box.x - was[0]) < 0.05 && Math.abs(box.y - was[1]) < 0.05, `${box.id} at ${box.x}, ${box.y}`);
  }
});

test("in one figure every grade has the same decimals, the list gives the depth, and a label left out is counted", async (t) => {
  const draw = await bundle(t);
  const five = draw("five", PRINT);
  // three figures of the largest average shown (incl. 1.32), two of the smallest (0.34): two decimals, each from the average, not from a rounded one
  const grades = [...five.svg.matchAll(/@ ([\d.]+) % Cu/g)].map((m) => m[1]);
  assert.ok(grades.length >= 10 && grades.every((g) => /^\d\.\d{2}$/.test(g)), grades.join(" "));
  assert.ok(grades.includes("0.42") && grades.includes("1.32"), grades.join(" "));
  const listed = [...draw("twelve", PRINT).svg.matchAll(/>(MU-\d+: [^<]*)<\/text>/g)].map((m) => m[1]);
  assert.equal(listed.length, 6);
  for (const line of listed) assert.match(line, /^MU-\d+: 12\.00 m @ [\d.]+ g\/t Au from \d+\.\d\d m$/);
  // PX-104's end depth has no room on this figure
  assert.match(five.svg, />1 label not written</);
  assert.doesNotMatch(five.svg, />320 m</);
});

test("large print text: the places tried are capped, and every result is still boxed or listed", async (t) => {
  const draw = await bundle(t);
  for (const name of Object.keys(FIGURES)) {
    const before = draw.layoutStats.tried;
    const m = draw(name, { textScale: 4, printing: true });
    const tried = draw.layoutStats.tried - before;
    assert.ok(tried < draw.CAP * 1.25, `${name}: ${tried} places tried`);
    assert.equal(m.boxes.length + m.listed + m.more, WANT[name][0] + WANT[name][1], `${name}: boxed or listed`);
    assert.equal(m.overBox, 0, name);
  }
});
