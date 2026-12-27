// TASKS.csv #5853 (Matt's pick, 2026-12-26: style A, "Tiles") — the parts of a side panel: number boxes with − and +, pictures, figures with bars, the histogram's marks and handle. SYNTHETIC data.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { niceStep, stepped } from "../src/lib/niceStep.js";
import { gradeHistogram } from "../src/lib/gradeHistogram.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules", ".cache"), src = (f) => readFileSync(path.join(root, "src", f), "utf8");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-tiles5853-")), out = path.join(dir, "parts.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(out, buildSync({ stdin: { contents: 'export * from "./src/components/tileParts.jsx"; export { default as GradeHistogram, markPlaces } from "./src/modules/viewer/panes/GradeHistogram.jsx"; export { default as AdvancedFold } from "./src/components/AdvancedFold.jsx"; export { default as StepPane } from "./src/components/StepPane.jsx";', resolveDir: root, loader: "jsx" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react"] }).outputFiles[0].text);
const h = (await import("react")).default.createElement, { renderToStaticMarkup } = await import("react-dom/server"), P = await import(pathToFileURL(out).href), html = (...a) => renderToStaticMarkup(h(...a));

test("− and + go about a tenth of the value, on round numbers, and never past the limits", () => {
  assert.deepEqual([50, 200, 24.6, 10, 1, 0.303].map(niceStep), [5, 20, 2, 1, 0.1, 0.02]);
  assert.deepEqual([[50, 1], [50, -1], [200, 1], [200, -1], [24.6, 1], [24.6, -1], [10, -1], [0.3, 1]].map(([v, d]) => stepped(v, d)), [55, 45, 220, 180, 26, 24, 9, 0.32]);
  assert.equal(stepped(0, 1), 1); assert.equal(stepped(null, 1), 1); assert.equal(stepped(0, -1), 0);
  assert.equal(stepped(0.5, -1, "0.5"), 0.5); assert.equal(stepped(48, 1, 0, 50), 50);
  let v = 1000; for (let i = 0; i < 200; i++) v = stepped(v, -1, 0.5); assert.equal(v, 0.5, "all the way down, no sticking");
  for (let i = 0; i < 200; i++) { const n = stepped(v, 1); assert.ok(n > v); v = n; }
});

test("a label's unit moves into the box; the whole label is still the box's name", () => {
  assert.deepEqual(P.splitUnit("Cell (m)"), ["Cell", "m"]); assert.deepEqual(P.splitUnit("Cell E × N (m)"), ["Cell E × N", "m"]); assert.deepEqual(P.splitUnit("الخلية (م)"), ["الخلية", "م"]); assert.deepEqual(P.splitUnit("Search"), ["Search", ""]);
  const s = html(P.StepBox, { label: "Cell (m)", value: 50, onChange() {}, min: "0.5" });
  assert.match(s, /<span>Cell<\/span>/); assert.match(s, /<i>m<\/i>/); assert.match(s, /<input[^>]*aria-label="Cell \(m\)"/); assert.match(s, /aria-label="Cell \(m\) −"/);
  assert.doesNotMatch(s, /<label/, "a press on the word must not press −");
  assert.match(html(P.StepBox, { label: "Cell (m)", value: 0.5, onChange() {}, min: "0.5" }), /<button[^>]*disabled=""[^>]*−/);
  assert.match(html(P.UnitBox, { label: "Dip (°)", value: null, placeholder: "fit", onChange() {} }), /placeholder="fit"[\s\S]*<i>°<\/i>/);
});

test("figures: the first two large, a share as a bar, the level kept", () => {
  const s = html(P.PanelFigures, { tiles: [["Volume", "1"], ["Beyond", "82 %", null, "high", "tip", 0.82], ["Inside", "4 / 6"], false, ["Runs", "26 / 2 m", null, "some"]] });
  const two = s.slice(0, s.indexOf("tl-line")); assert.match(two, /Volume/); assert.match(two, /Inside/); assert.doesNotMatch(two, /Beyond/);
  assert.match(s, /title="tip" data-level="high"/); assert.match(s, /width:82%/); assert.equal(s.match(/tl-bar/g).length, 1); assert.match(s, /data-level="some"/);
});

test("the chosen picture says so", () => {
  const s = html(P.PictureChoice, { label: "Shape", options: [["a", "Auto", "why", "PIC"], ["b", "Tight"]], value: "a", onChange() {} });
  assert.match(s, /aria-pressed="true" title="why">PIC<span>Auto/); assert.match(s, /aria-pressed="false"/);
});

test("the histogram: the marks not at the cut-off are pressed, the handle dragged, the share above and the samples below detection written on it", () => {
  const rows = [0.01, 0.1, 1, 10].map((v) => ({ values: { Au: v } })).concat([{ values: { Au: 0.005 }, bdl: ["Au"] }]), hist = gradeHistogram(rows, "Au", 4);
  const s = html(P.GradeHistogram, { hist, cutoff: 1, draft: { subscribe: () => () => {}, get: () => null }, marks: [["P75", 0.1], ["P90", 1], ["P95", 2]], shareAt: () => 0.5, onCut() {} });
  assert.match(s, /role="slider"[^>]*aria-valuenow="1"/); assert.match(s, /50 % above/); assert.match(s, />1<\/text>/);
  assert.deepEqual([...s.matchAll(/role="button"[^>]*aria-label="([^"]+)"/g)].map((m) => m[1]), ["P75 0.1", "P95 2"]);
});
test("marks close together keep their words apart and inside the picture", () => {
  const p = P.markPlaces([["P75", 200], ["P90", 202], ["P95", 255]], (v) => v);
  for (let i = 1; i < p.length; i++) assert.ok(p[i].at - p[i - 1].at >= 24); assert.ok(p[2].at <= 247); assert.deepEqual(p.map((m) => m.x), [200, 202, 255]);
});

test("Fine-tune in a side panel: its name, what matters inside, what changed", () => {
  const s = html(P.AdvancedFold, { summary: "Fine-tune…", note: "Cap 4.76 g/t", changes: ["Method"], "data-fine-tune": "x" }, "BODY");
  assert.match(s, /<span>Fine-tune<\/span><small>Cap 4\.76 g\/t · 1 changed: Method<\/small>/); assert.match(s, /data-advanced-changed="1"/);
  assert.match(html(P.AdvancedFold, { summary: "Fine-tune… (a, b)" }, "B"), /gs-fold-holds/, "elsewhere as before");
});

test("cards: a column always, a pane of steps when it asks; other panes and windows keep their look", () => {
  const pane = (o) => html(P.StepPane, { id: "p", label: "P", steps: [{ key: "a", label: "A", body: "A" }, { key: "b", label: "B", body: "B" }], action: { label: "Go", onClick() {} }, ...o });
  assert.match(pane({ column: true }), /data-tiles=""[\s\S]*class="tl-card"/); assert.match(pane({ tiles: true }), /data-tiles=""[\s\S]*class="tl-card"/); assert.doesNotMatch(pane({}), /data-tiles|tl-card/);
  const css = src("styles/app.css"); for (const c of [".gs-btn--primary", ".gs-btn--primary:enabled"]) assert.ok(css.includes(`[data-tiles] ${c} {`));
});

test("Grade shell: Blocks, Style, Export, Model and More under the figures; nothing the choices had is lost", () => {
  const sq = src("modules/viewer/panes/ResultSquares.jsx"), g = src("modules/viewer/panes/GradeShellPane.jsx");
  assert.deepEqual([...sq.matchAll(/id: "(\w+)"/g)].map((m) => m[1]), ["style", "export", "model", "more"]); assert.match(g, /first=\{\{ id: "blocks"[^\n]*title: tr\("Add as block model"\), onClick: addShellBlocks/);
  assert.match(g, /onCut=\{setNumericCutoff\}/); assert.match(g, /\["P75", quick\.p75\], \["P90", quick\.p90\], \["P95", quick\.p95\]/); assert.match(g, /!shellStep\?\.hist && marks\.map/, "no histogram: the three are buttons");
});
test("#5853 on a narrow panel the step boxes stand one under the other, so a value of 200 is never cut to 20, and the shapes two by two", () => {
  const p = readFileSync(new URL("../src/modules/viewer/panes/GradeShellPane.jsx", import.meta.url), "utf8"), css = readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8");
  assert.match(p, /<Pair wrap>\s*<StepBox /); assert.doesNotMatch(p, /<Pair>\s*<StepBox /);
  assert.match(css, /@container \(max-width: 190px\) \{ \.tl-pics-in > \.tl-pics \{ grid-template-columns: 1fr 1fr !important/);
});
