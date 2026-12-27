// TASKS.csv #5855 — a Report sent to Layout, or saved as PNG / SVG, had its text raised to 7 pt after its boxes were sized: the text ran past
// every box. It is now drawn at the size its print needs, so the 7 pt holds and the boxes fit. Made-up holes; widths of letters from a stand-in
// for the page's canvas, wider or narrower by typeface as the real ones are.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { reportPrintScale } from "../src/lib/sectionTextSize.js";

const here = path.dirname(fileURLToPath(import.meta.url)), PLACED = 700, FLOOR_PT = 7;
const read = (f) => readFileSync(path.join(here, "..", "src", f), "utf8");
const FONTS = [...read("components/SectionWindow.jsx").split("const SECTION_FONTS = [")[1].split("];")[0].matchAll(/label: "([^"]+)", stack: (?:"([^"]+)"|FIGURE_FONT)/g)].map((m) => ({ label: m[1], stack: m[2] || "'Exo 2', 'Segoe UI', system-ui, sans-serif" }));
const WIDE = { "Exo 2": 0.56, Arial: 0.54, Calibri: 0.49, Verdana: 0.63, "Times New Roman": 0.48, "Courier New": 0.6 };
const wide = (font) => WIDE[Object.keys(WIDE).find((f) => font.includes(f))];
const measured = (text, px, font, bold) => [...text.replace(/[\u2066-\u2069]/g, "")].reduce((w, c) => w + (font.includes("Courier") ? 1 : /[ .,:|il]/.test(c) ? 0.5 : /[A-Zm@≈]/.test(c) ? 1.25 : 1), 0) * px * wide(font) * (bold && !font.includes("Courier") ? 1.06 : 1);

async function report() {
  const cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const out = path.join(mkTemp(path.join(cache, "gs-rp5855-")), "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx"; export { useDictionary } from "../lib/i18n.js";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent", define: { "import.meta.env.DEV": "false" } }).outputFiles[0].text);
  const { default: SectionReport, useDictionary } = await import(pathToFileURL(out).href), React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  return { useDictionary, draw: (data, textFont, textScale, block) => renderToStaticMarkup(React.createElement(SectionReport, { data, textFont, textScale, printing: true, svgRef: null, contacts: [], labels: { block } })) };
}
// holes side by side, each with two results; a plane, so the boxes carry a true width too
const section = (n) => {
  const len = 90 + 60 * n, holes = Array.from({ length: n }, (_, i) => ({ hole_id: `MU-24-${String(i + 1).padStart(3, "0")}`, trace: [0, 50, 100, 180].map((md) => ({ md, x: 1030 + 60 * i + md * 0.42, y: 5000 + (i % 3) * 4, z: 300 - md * 0.9 })) }));
  return { holes, points: holes.flatMap((h, i) => [30 + 7 * (i % 5), 110 + 6 * (i % 4)].flatMap((top) => [0, 2, 4].map((d) => ({ hole_id: h.hole_id, md: top + d + 1, assay: { sym: "Au", from: top + d, to: top + d + 2, value: 3 + i / 10, u: "g/t" } })))), intervals: [], contacts: [], labels: {},
    title: "Made up", project: { name: "Made up project", dataCredit: "© Made up survey, open licence, a line of credit that is long enough to be written over two lines" }, section: { id: "p", ax: 1000, ay: 5000, bx: 1000 + len, by: 5000, azimuth: 90, corridor: 14, lengthM: len }, bestRule: { sym: "Au", cutoff: 1, includeCutoff: "", dilution: 2, minLength: 0, trueWidth: { dipDir: 270, dip: 60 } } };
};
const num = (tag, k) => Number(tag.match(new RegExp(`\\b${k}="([-\\d.]+)"`))?.[1]);
const sizes = (svg) => ({ smallest: Math.min(...[...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => +m[1])), width: Number(svg.match(/viewBox="0 0 ([\d.]+)/)[1]) });
// the text of the result boxes and of the title block past their right edge once the export has raised what is under 7 pt, in figure units
const past = (svg, font) => {
  const floor = ((FLOOR_PT * 96) / 72) * (sizes(svg).width / PLACED), out = [];
  for (const g of [...svg.split('data-result-box=""').slice(1).map((x) => x.split("</g>")[0]), ...svg.split('data-title-block=""').slice(1)]) {
    const rect = g.match(/<rect [^>]+>/)[0], right = num(rect, "x") + num(rect, "width");
    for (const m of g.matchAll(/(<text[^>]*>)([^<]*)</g)) { const w = measured(m[2].replaceAll("&gt;", ">").replaceAll("&#x27;", "'"), Math.max(num(m[1], "font-size"), floor), font, /font-weight="[67]/.test(m[1])), over = num(m[1], "x") + (/text-anchor="end"/.test(m[1]) ? 0 : w) - right; if (over > 0) out.push(`${m[2]} ${over.toFixed(1)}`); }
  }
  return out;
};

test("#5855: 7 pt on paper and no text past its box, in every typeface of the list, small and large, in all five languages", async (t) => {
  assert.equal(FONTS.length, 6);
  let font = "";
  globalThis.document = { createElement: () => ({ getContext: () => ({ set font(v) { font = v; }, get font() { return font; }, measureText: (s) => ({ width: measured(s, 100, font, /^600/.test(font)) }) }) }) };
  t.after(() => { delete globalThis.document; });
  const { draw, useDictionary } = await report();
  let boxes = 0, wasPast = 0;
  for (const lang of ["en", "fr", "ar", "es", "pt"]) {
    useDictionary(lang, lang === "en" ? null : JSON.parse(read(`locales/${lang}.json`)));
    for (const { label, stack } of FONTS) for (const [n, block] of [[1, "section"], [6, "section"], [6, "left"], [14, "below"]]) {
      const data = section(n), said = `${lang} ${label} ${n} holes, block ${block}`;
      let svg; const at = reportPrintScale(1, PLACED, (scale) => sizes(svg = draw(data, stack, scale, block)));
      const s = sizes(svg), pt = ((s.smallest * PLACED) / s.width) * 0.75;
      assert.ok(pt >= FLOOR_PT - 1e-6, `${said}: ${pt.toFixed(2)} pt at x ${at}`);
      assert.deepEqual(past(svg, stack), [], said);
      boxes += svg.split('data-result-box=""').length - 1;
      if (n === 6) for (const large of [3, 4]) assert.deepEqual(past(draw(data, stack, large, block), stack), [], `${said}, text x ${large}`); // Spanish in Courier New: the strip was narrower than its own text
      wasPast += past(draw(data, stack, 1, "left"), stack).length; // at the window's size, as it was exported before
    }
  }
  useDictionary("en", null);
  assert.ok(boxes > 300, `${boxes} boxes looked at`);
  assert.ok(wasPast > 100, `the fault is seen at the window's size: ${wasPast}`);
});

test("#5855: the size stops where it holds, and a figure that already prints at 7 pt keeps its size", () => {
  assert.equal(reportPrintScale(1, 700, () => ({ smallest: 12.1, width: 900 })), 1);
  assert.equal(reportPrintScale(2, 700, () => ({ smallest: 24, width: 1200 })), 2, "larger text chosen by the user stays");
  const grows = (s) => ({ smallest: 12.32 * s, width: 900 + 260 * s }), at = reportPrintScale(1, 700, grows), g = grows(at);
  assert.ok(at > 1 && at < 1.6 && (g.smallest * 700) / g.width >= 28 / 3, `${at}`);
  assert.equal(reportPrintScale(1, 1400, grows), 1, "placed twice as wide it needs none");
  // from x 1.5 the boxes no longer fit beside the holes and the figure is narrow again: the steps land far past it, and the size goes back to about there
  const drops = (s) => ({ smallest: 12.32 * s, width: s < 1.5 ? 900 + 1200 * s : 900 }); let left = 0; const near = reportPrintScale(1, 700, (s) => { left = s; return drops(s); });
  assert.ok(near >= 1.5 && near < 1.56, `${near}`);
  assert.equal(left, near, "the drawing left on the screen is the one of that size");
  assert.equal(reportPrintScale(1, 700, () => ({ smallest: 5, width: 9000 })), 4, "never past the largest text");
  assert.equal(reportPrintScale(1, 700, () => ({ smallest: 0, width: 0 })), 1, "nothing drawn");
});

test("#5855: the section window asks for that size for the Report's snapshot, PNG and SVG", () => {
  const w = read("components/SectionWindow.jsx");
  assert.equal(w.split("textScale={printScale ?? textScale} printing={printScale != null}").length - 1, 2);
  assert.match(w, /try \{ fitReport\(textFactor\); return fn\(\); \}/);
  assert.match(read("lib/svgExport.js"), /px < floorPx\) copy\[i\]\.style\.fontSize/, "the 7 pt floor itself is unchanged");
});
