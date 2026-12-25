// TASKS.csv #5710 — a short, deep cross-section was drawn as a thread: the figure's margins grow with its text and came out of a fixed width, and
// Layout kept asking a narrow picture for larger text. Synthetic sections only, rendered with the window's own figures.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { wrapText } from "../src/lib/figureFurniture.js";
import { FIT_SCALES, readableTextFactor, sectionTextFactor, sectionTextRequest, sectionWidthForScale } from "../src/lib/layoutGeometry.js";
import { sectionSheet } from "../src/lib/layoutSheets.js";
import { SECTION_FACTOR_MAX, SECTION_MIN_PLOT, SECTION_TEXT_FLOOR, SECTION_TEXT_MAX } from "../src/lib/sectionTextSize.js";

const here = path.dirname(fileURLToPath(import.meta.url)), src = (p) => path.join(here, "..", "src", p);

// [length along the line, depth of the holes], metres
const SHAPES = { "250 m long, 650 m deep": [250, 650], "50 m long, 1,000 m deep": [50, 1000], "5 km long, 80 m deep": [5000, 80] };
function sectionData([len, deep]) {
  const straight = (hole_id, x, color) => ({ hole_id, color, trace: [0, 0.5, 1].map((f) => ({ x, y: 0, z: 1000 - f * deep, md: f * deep })) });
  return { title: "Section", section: { ax: 0, ay: 0, bx: len, by: 0, azimuth: 90, corridor: 25 }, holes: [straight("A", len * 0.2, "#123456"), straight("B", len * 0.8, "#654321")] };
}

let figures = null;
async function load(t) {
  const cache = path.join(here, "..", "node_modules", ".cache");
  fs.mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "gs-tall5710-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const win = src("components/SectionWindow.jsx"), entry = path.join(dir, "entry.jsx"), out = path.join(dir, "figures.mjs");
  fs.writeFileSync(entry, `export { SectionSVG } from "SECTION";\nexport { default as SectionReport } from ${JSON.stringify(src("components/SectionReport.jsx"))};\n`);
  await build({
    entryPoints: [entry], outfile: out, bundle: true, format: "esm", platform: "node", jsx: "automatic", logLevel: "error",
    external: ["react", "react-dom", "react-dom/server", "react/jsx-runtime"], define: { "import.meta.env": "{}" },
    loader: { ".css": "empty", ".png": "dataurl", ".woff2": "empty", ".ttf": "empty" },
    banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' }, // a CommonJS dependency requires React
    plugins: [{ name: "figure", setup(b) {
      b.onResolve({ filter: /^SECTION$/ }, () => ({ path: win }));
      b.onLoad({ filter: /SectionWindow\.jsx$/ }, () => ({ contents: fs.readFileSync(win, "utf8") + "\nexport { SectionSVG };\n", loader: "jsx", resolveDir: path.dirname(win) }));
    } }],
  });
  const mod = await import(pathToFileURL(out).href);
  const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  return (look, data, textScale, printing = true) => {
    const geomRef = { current: null };
    const props = { data, textScale, vExag: 1 /* a long flat section opens at its own VE otherwise */, printing, geomRef, svgRef: { current: null }, contacts: [], labels: {} };
    const svg = renderToStaticMarkup(React.createElement(look === "report" ? mod.SectionReport : mod.SectionSVG, props));
    const [, , , w, h] = svg.match(/viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/).map(Number);
    const g = geomRef.current;
    return { svg, w, h, hScale: g.hScale, plotW: g.hScale * g.span };
  };
}
// the two holes' drawn traces (A then B), as [x, y] in figure units
function tracesOf(svg, look) {
  const solid = look === "report" ? /<polyline points="([^"]*)" stroke="#[0-9a-fA-F]+" stroke-width="2"/g : /<polyline points="([^"]*)" fill="none" stroke="#445064"/g;
  const found = [...svg.matchAll(solid)].map((m) => m[1].split(" ").map((p) => p.split(",").map(Number)));
  assert.equal(found.length, 2, `${look}: ${found.length} traces`);
  return found;
}

test("large text never squeezes the plot: both looks, three shapes, text 1, 3 and 8", async (t) => {
  const draw = await load(t);
  for (const [name, shape] of Object.entries(SHAPES)) for (const look of ["working", "report"]) for (const size of [1, 3, 8]) {
    const at = `${name}, ${look}, text ${size}`;
    let f; try { f = draw(look, sectionData(shape), size); } catch (e) { e.message = `${at}: ${e.message}`; throw e; }
    assert.ok(f.plotW >= SECTION_MIN_PLOT * 0.7 && f.plotW / f.w >= 0.3, `${at}: plot ${f.plotW.toFixed(0)} of ${f.w}`);
    assert.ok(Number.isFinite(f.h) && f.h > 0, at);
    // no stretching: the holes stand where their metres put them, the same scale down as along (VE 1 here), and it is the scale the bar reads
    const [a, b] = tracesOf(f.svg, look), [len, deep] = shape;
    const along = (b[0][0] - a[0][0]) / (0.6 * len), down = (a.at(-1)[1] - a[0][1]) / deep;
    assert.ok(Math.abs(along / f.hScale - 1) < 0.01, `${at}: ${along} px/m along, the bar says ${f.hScale}`);
    assert.ok(Math.abs((down - along) * deep) <= 0.2 + 0.002 * along * deep /* points are written to 0.1 */, `${at}: ${down} px/m down, ${along} along`);
  }
});

// the bar a figure draws itself -> its length in figure units per metre it says
function ownBar(svg, look) {
  const m = look === "report"
    ? svg.match(/<rect [^>]*width="([\d.]+)"[^>]*><\/rect>(?:<rect [^>]*><\/rect>){3}<text [^>]*>0<\/text><text [^>]*>([\d.,]+) m<\/text>/)
    : svg.match(/<rect [^>]*width="([\d.]+)"[^>]*fill="#1a2028"[^>]*><\/rect><rect [^>]*><\/rect>[\s\S]{0,600}?>([\d.,]+) m<\/text>/);
  assert.ok(m, `${look}: no scale bar found`);
  return ((look === "report" ? 4 : 2) * Number(m[1])) / Number(m[2].replace(/,/g, ""));
}

test("a known distance agrees with the scale bar: in the window, in the Report figure and on the sheet", async (t) => {
  const draw = await load(t);
  for (const [name, shape] of Object.entries(SHAPES)) for (const look of ["working", "report"]) {
    const at = `${name}, ${look}`, known = 0.6 * shape[0]; // the two holes are this far apart along the line
    const screen = draw(look, sectionData(shape), 1, false), [sa, sb] = tracesOf(screen.svg, look);
    const own = ownBar(screen.svg, look);
    assert.ok(Math.abs(((sb[0][0] - sa[0][0]) / own) / known - 1) < 0.01, `${at}: the figure's bar reads ${((sb[0][0] - sa[0][0]) / own).toFixed(1)} m for ${known} m`);
    // the Cross-section sheet: the picture as sent, placed by the sheet, with the bar the sheet ties to it
    const f = draw(look, sectionData(shape), SECTION_TEXT_FLOOR), [a, b] = tracesOf(f.svg, look);
    const source = { id: "p", type: "image", sectionTabId: "s", src: "data:,", label: "Section", naturalW: f.w, naturalH: f.h, aspect: f.w / f.h, plotW: f.plotW, worldWidthAtCaptureM: f.w / f.hScale, legendItems: [] };
    const { elements } = sectionSheet({ source, presets: FIT_SCALES });
    const pic = elements.find((e) => e.type === "image"), bar = elements.find((e) => e.type === "scale");
    assert.equal(bar?.boundTo, pic.id, `${at}: no bar tied to the picture`);
    const onPaper = ((b[0][0] - a[0][0]) * pic.w) / f.w; // page px between the two holes
    assert.ok(Math.abs(onPaper / bar.pxPerMeter / known - 1) < 0.01, `${at}: the sheet's bar reads ${(onPaper / bar.pxPerMeter).toFixed(1)} m for ${known} m`);
  }
});

test("Layout asks once: the picture that comes back gets the same answer", async (t) => {
  const draw = await load(t);
  for (const [name, shape] of Object.entries(SHAPES)) for (const look of ["working", "report"]) for (const n of [1000, 5000, 25000]) {
    const at = `${name}, ${look}, 1 : ${n}`;
    // the picture at a plot scale, drawn for a text factor, as the section window sends it and Layout places it
    const placed = (textFactor) => {
      const f = draw(look, sectionData(shape), Math.min(SECTION_TEXT_MAX, SECTION_TEXT_FLOOR * textFactor));
      const el = { naturalW: f.w, naturalH: f.h, plotW: f.plotW, textFactor, worldWidthAtCaptureM: f.w / f.hScale };
      return { ...el, w: sectionWidthForScale(el, n) };
    };
    const first = sectionTextRequest(placed(1)), again = sectionTextRequest(placed(first));
    assert.ok(Math.abs(again - first) <= 0.01 * first, `${at}: asked ${first}, then ${again}`);
    assert.ok(first <= SECTION_FACTOR_MAX, at);
    // asked again, nothing more is wanted
    assert.equal(readableTextFactor({ ...placed(first), type: "image", sectionTabId: "s", id: "a" }), null, at);
  }
});

test("a strip the sheet asked for keeps its width, and the text has an upper limit", () => {
  const strip = { w: 800, naturalW: 1100, plotW: 900, worldWidthAtCaptureM: 1058, stripWorldWidthM: 1058 };
  assert.equal(sectionTextRequest(strip), sectionTextFactor(strip));
  assert.equal(sectionTextFactor({ w: 29 }), SECTION_FACTOR_MAX);
  assert.equal(sectionTextRequest({ w: 29, naturalW: 1100, plotW: 100, worldWidthAtCaptureM: 1 }), SECTION_FACTOR_MAX);
  assert.ok(SECTION_FACTOR_MAX * SECTION_TEXT_FLOOR <= SECTION_TEXT_MAX + 0.01);
});

test("wrapping into no room at all ends, one character a line", () => {
  for (const n of [0, -3, -500]) assert.deepEqual(wrapText("ab cd", n), ["a", "b", "c", "d"]);
});

test("wiring: the window sends its plot width and limits the print text; Layout keeps it and asks by it, never in rounds", () => {
  const read = (p) => fs.readFileSync(src(p), "utf8");
  const w = read("components/SectionWindow.jsx"), l = read("modules/LayoutModule.jsx");
  assert.ok(w.includes("plotW: hScale > 0 && fig.span > 0 ? hScale * fig.span : null"));
  assert.ok(w.includes("Math.min(SECTION_TEXT_MAX, need)"));
  assert.ok(w.includes("worldWidthAtCaptureM: hScale ? figW / hScale : null")); // what the sheet's bar is made from
  assert.equal(l.split("plotW: img.plotW").length - 1, 2);
  assert.ok(l.includes("textFactor: sectionTextRequest(pic)") && l.includes("textFactor: sectionTextRequest(sel)"));
  assert.ok(!l.includes("round < 3"));
});
