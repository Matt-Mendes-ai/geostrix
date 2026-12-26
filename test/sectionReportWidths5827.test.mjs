// TASKS.csv #5827 to #5829 — the Section Report's words stay inside their boxes in any of its fonts (the box was sized from a count of
// characters), and a listed result does not break between its grade and its element. Made-up hole; the font is a stand-in as wide as Courier.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), EM = 0.6;
const trace = [{ md: 0, x: 1050, y: 5000, z: 300 }, { md: 100, x: 1090, y: 5000, z: 208 }, { md: 200, x: 1130, y: 5004, z: 119 }];
const made = (id, more = {}) => ({
  holes: [{ hole_id: id, trace }], intervals: [], contacts: [], labels: {}, title: "Made up", project: { name: "Made up" },
  points: [20, 60, 100, 140].flatMap((top, k) => [0, 2].map((d) => ({ hole_id: id, md: top + d + 1, assay: { sym: "Au", from: top + d, to: top + d + 2, value: 2 + k, u: "g/t" } }))),
  section: { id: "p", ax: 1000, ay: 5000, bx: 1300, by: 5000, azimuth: 90, corridor: 14, lengthM: 300 },
  bestRule: { sym: "Au", cutoff: 1, includeCutoff: "", dilution: 2, minLength: 0, trueWidth: { dipDir: 270, dip: 60 } }, ...more,
});

async function renderer(page) {
  const cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const out = path.join(mkTemp(path.join(cache, "gs-w5827-")), "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx"; export { useDictionary } from "../lib/i18n.js";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "error" }).outputFiles[0].text);
  const { default: SectionReport, useDictionary } = await import(pathToFileURL(out).href), React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  return Object.assign((props) => {
    if (page) globalThis.document = { createElement: () => ({ getContext: () => ({ font: "", measureText(t) { return { width: t.length * 100 * (/Courier/.test(this.font) ? EM : 0.5) }; } }) }) };
    try { return renderToStaticMarkup(React.createElement(SectionReport, { svgRef: null, contacts: [], labels: {}, ...props })); } finally { delete globalThis.document; }
  }, { useDictionary });
}
const plain = (s) => s.replace(/[⁦-⁩]/g, "");

test("#5827 / #5828 every line of a result box ends inside it, however wide the font", async () => {
  const render = await renderer(true), svg = render({ data: made("DH-1"), textFont: "'Courier New', Courier, monospace" });
  const boxes = svg.split('data-result-box=""').slice(1).map((s) => s.split("</g>")[0]);
  assert.ok(boxes.length >= 3, `${boxes.length} boxes`);
  for (const b of boxes) {
    const rect = b.match(/<rect x="([\d.-]+)" y="[\d.-]+" width="([\d.]+)"/), right = Number(rect[1]) + Number(rect[2]);
    for (const [, x, size, text] of b.matchAll(/<text x="([\d.-]+)" y="[\d.-]+" font-size="([\d.]+)"[^>]*>([^<]*)</g)) assert.ok(Number(x) + plain(text).length * size * EM <= right, `"${text}" ends ${Math.round(Number(x) + plain(text).length * size * EM - right)} px outside its box`);
  }
  assert.match(svg, />true width ≈/);
});

test("#5828 the title block wraps its words for a wide font", async () => {
  const render = await renderer(true), svg = render({ data: made("DH-1", { project: { name: "A rather long project name for one hole", dataCredit: "© Somebody and others, report number 123456, CC BY 4.0" } }), textFont: "'Courier New', Courier, monospace" });
  const block = svg.split('data-title-block=""')[1], rect = block.match(/<rect x="([\d.-]+)" y="[\d.-]+" width="([\d.]+)"/), right = Number(rect[1]) + Number(rect[2]);
  const lines = [...block.matchAll(/<text x="([\d.-]+)" y="[\d.-]+" font-size="([\d.]+)"[^>]*>([^<]*)</g)].filter(([, , , s]) => s.length > 24);
  assert.ok(lines.length, "long lines");
  for (const [, x, size, text] of lines) assert.ok(Number(x) + plain(text).length * size * EM <= right + 0.5, `"${text}" ends ${Math.round(Number(x) + plain(text).length * size * EM - right)} px outside the title block`);
});

test("#5828 with the usual font measured, a box is no wider than it needs", async () => {
  const sizes = (svg) => [...svg.matchAll(/data-result-box="".*?<rect[^>]* width="([\d.]+)"/g)].map((m) => Number(m[1]));
  const bare = sizes((await renderer(false))({ data: made("DH-1") })), measured = sizes((await renderer(true))({ data: made("DH-1") }));
  assert.equal(bare.length, measured.length);
  measured.forEach((w, i) => assert.ok(w >= bare[i], `${w} against ${bare[i]}`));
});

test("#5829 a listed result keeps its grade, unit and element on one line", async () => {
  const render = await renderer(false), whole = /\d g\/t Au/;
  let listed = 0;
  for (let n = 2; n <= 24; n++) {
    const id = "D".repeat(n), svg = render({ data: made(id), labels: { boxes: 1, block: "left" } });
    const lines = [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map((m) => plain(m[1]));
    for (const l of lines) {
      assert.doesNotMatch(l, /g\/t$/, `${n}: "${l}" breaks before the element`);
      assert.doesNotMatch(l, /^(g\/t )?Au( |$)/, `${n}: "${l}" starts with the unit or element`);
      if (l.startsWith(id) && whole.test(l)) listed++;
    }
  }
  assert.ok(listed, "some results are listed in the title block");
});

test("#5829 in Arabic a listed result that wraps keeps its direction on each line", async () => {
  const render = await renderer(false);
  render.useDictionary("ar", JSON.parse(readFileSync(path.join(here, "..", "src", "locales", "ar.json"), "utf8")));
  let wrapped = 0;
  for (let n = 2; n <= 24; n++) {
    const svg = render({ data: made("D".repeat(n)), labels: { boxes: 1, block: "left" } });
    for (const [, line] of svg.matchAll(/<text[^>]*>([^<]*)</g)) {
      assert.doesNotMatch(plain(line), /g\/t$/, `${n}: "${line}"`);
      assert.equal((line.match(/[\u2066\u2067]/g) || []).length, (line.match(/\u2069/g) || []).length, `${n}: "${line}" opens and closes unevenly`);
      if (line.startsWith("\u2067") && !svg.includes(`>${line}${line}`)) wrapped++;
    }
  }
  assert.ok(wrapped, "some lines are Arabic phrases");
});
