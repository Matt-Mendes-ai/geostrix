// TASKS.csv #5950 (Matt, 2026-12-27: style A) — the Section window's controls as cards, drawn here from the real component: every control the two old rows had is still reached, in the working
// view and in the Report; what a control changes is what it changed; a section with little in it draws only its own; the window's file is shorter for it. Synthetic values only.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { readSrc } from "./helpers/stepSplit.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-sc5950-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const out = path.join(dir, "controls.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(root, "src/components/SectionControls.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react"], logLevel: "silent" }).outputFiles[0].text);
const outM = path.join(dir, "multi.mjs");
writeFileSync(outM, buildSync({ entryPoints: [path.join(root, "src/components/MultiStripLogModal.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "../lib/svgFontEmbed.js"], logLevel: "silent", loader: { ".woff2": "empty" } }).outputFiles[0].text.replace(/from "\.\.\/lib\/svgFontEmbed\.js"/, 'from "data:text/javascript,export const embedFigureFont = 0"'));
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const { SectionCards, LookSwitch, PlanLine, DrawnLines } = await import(pathToFileURL(out).href), { default: Multi } = await import(pathToFileURL(outM).href);

const calls = [];
const fn = (name) => (...a) => { calls.push([name, ...a]); };
const FULL = {
  data: { id: "s1", section: { corridor: 25, lengthM: null, zTop: null, zBottom: null }, outlineNames: ["Body A"], planes: [{}], points: [{ assay: { sym: "Au", value: 1, u: "ppm" } }], modelBackdrop: { name: "Model 1", source: "surfaces", cellM: 5 },
    sectionImages: [{ name: "scan.png" }], numberChoices: [{ key: "Au", head: "Au (ppm)" }], maps: { layers: [{ id: "m1", name: "Geology" }] }, elevationProfile: [] },
  report: false, inM: (v) => v, unitName: () => "m", rlOffW: 0, drawing: false, kindPick: "contact", unitPick: "BAS", outlineListId: "o1", lithoUnits: ["BAS"], tagCodes: ["C1"], tagGroups: ["Mafic"], tagExplicit: ["Lode"], pickName: "BAS", pickExplicit: false, drawTip: () => "tip",
  drawPoints: [], contacts: [{ id: "c1", kind: "contact", unit: "BAS", color: "#c43", points: [{}, {}] }], saved: false, editingId: null, snapOn: true, projectSnaps: false, outlineOnPlane: false, planning: false, noAim: "", planPts: [], planSolution: null, planPast: "0", planName: "", refused: "", planAdded: [],
  vExag: 2, zoom: { x0: 0, x1: 1, y0: 0, y1: 1, k: 1 }, fonts: [{ stack: "Arial", label: "Arial" }], textFont: "Arial", textScale: 1, structOpacity: 1, ribbonChoices: [{ key: "litho", label: "Lithology" }, { key: "alt", label: "Alteration" }], ribbonHidden: () => false, gradeLabelMode: "intercepts", interceptCutoffs: {}, holeWidth: 5,
  patternCodes: ["BAS"], patternsOn: false, showModel: true, showSectionImages: true, fitWhole: true, labels: { mode: "collar", leaders: "auto", offsets: {} }, labelsShown: { ids: true }, inBoxes: () => false, holeCount: 3, numbers: { left: [], right: [] }, mapIds: ["m1"],
  ...Object.fromEntries("setLook stepTo setDrawing setKindPick setUnitPick startDrawing undoPoint finishContact cancelDrawing saveContacts setContacts removeContact setEditingId setSnapOn setProjectSnaps startPlanning cancelPlanning setPlanPts setPlanPast setPlanName addPlannedHole sendBuffer setExtent setVExag setZoom setTextFont setTextScale setStructOpacity toggleRibbon setGradeLabelMode setInterceptCutoffs setHoleWidth setPatternsOn setShowModel setShowSectionImages setFitWhole changeLabels chooseNumbers".split(" ").map((k) => [k, fn(k)])),
};
const draw = (C, more = {}) => renderToStaticMarkup(React.createElement(C, { s: { ...FULL, ...more } })).replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
const missing = (html, list) => list.filter((k) => !html.includes(k));
const words = (html) => html.replace(/<option[\s\S]*?<\/option>/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const tag = (html, name) => [...html.matchAll(/<(?:input|select|button)[^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`aria-label="${name}"`)) || "";

test("the working view: every control the two rows had", () => {
  const html = draw(SectionCards), text = words(html);
  assert.deepEqual(missing(html, ['aria-label="What to draw"', 'aria-label="Unit"', '<optgroup label="Modelling codes">', '<optgroup label="Groups">', '<optgroup label="Explicit surfaces">', 'aria-label="Buffer ±"', "data-section-extent", 'aria-label="Zoom out"', 'aria-label="Zoom in"', "data-fit", "data-zoom-readout",
    'aria-label="Section font"', 'aria-label="Section text size"', 'aria-label="Opacity of the structure symbols on the section"', 'aria-label="Grade labels"', 'aria-label="Au cut-off"', 'aria-label="Hole width"', "data-section-labels", 'data-section-number="Au"', 'data-section-map-layer="m1"', 'aria-label="Hole labels"', 'aria-label="Leader lines"']), []);
  assert.deepEqual(missing(text, ["Draw upper contact", "Save contacts", "Draw options", "Snap to holes", "Keep snaps on the section", "‹", "›", "−25 m", "+25 m", "Plan a hole", "Length", "Top", "Bottom", "VE", "View options", "Ribbons 2 of 2", "Lithology", "Alteration", "Patterns", "Modelled units (5 m cells)", "Section image", "Fit to window", "Refresh", "All None", "Numbers", "Map layers", "Reset labels"]), []);
  assert.equal(html.match(/<option value="(contact|fault|string|outline)"/g).length, 4);
  for (const id of ["draw", "view", "labels"]) assert.equal(html.split(`data-section-group="${id}"`).length, 2, id);
  assert.doesNotMatch(html, /aria-label="Results"|aria-label="Title block"/, "the Report's own choices only in the Report");
});

test("the Report: its own choices, and no drawing or planning", () => {
  const html = draw(SectionCards, { report: true });
  assert.deepEqual(missing(html, ['aria-label="Results"', 'aria-label="Title block"', '<option value="along" selected="">', "Switch to Working to draw."]), []);
  assert.match(html, /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Draw upper contact/); assert.match(html, /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Plan a hole/);
  const look = draw(LookSwitch, { report: true });
  assert.match(look, /aria-pressed="false"[^>]*>Working/); assert.match(look, /aria-pressed="true"[^>]*>Report/);
  assert.match(draw(DrawnLines, { report: true }), /data-contact-mark="toEdge"[\s\S]*data-contact-mark="inferred"/);
  assert.doesNotMatch(draw(DrawnLines), /data-contact-mark/);
});

test("while a line is drawn: Undo point, Finish and Cancel take the place of the choices; an outline needs three points", () => {
  const html = draw(SectionCards, { drawing: true, drawPoints: [{}, {}] });
  assert.deepEqual(missing(words(html), ["Undo point", "Finish", "Cancel", "Save contacts"]), []);
  assert.doesNotMatch(html, /aria-label="What to draw"/);
  const finish = (more) => /<button[^>]*>(?:(?!<\/?button).)*Finish/.exec(draw(SectionCards, { drawing: true, ...more }))[0];
  assert.doesNotMatch(finish({ drawPoints: [{}, {}] }), /disabled/); assert.match(finish({ drawPoints: [{}] }), /disabled/); assert.match(finish({ kindPick: "outline", drawPoints: [{}, {}] }), /disabled/);
});

test("a section with little in it draws only its own; Leaders is off with the labels", () => {
  const html = draw(SectionCards, { data: { id: "s1", section: { corridor: 25 }, points: [] }, lithoUnits: [], ribbonChoices: [], patternCodes: [], contacts: [], labels: { mode: "off", leaders: "auto", offsets: {} } });
  assert.doesNotMatch(html, /Structures|Ribbons|Patterns|Modelled units|Section image|Grade labels"|data-section-number|Map layers/);
  assert.match(html, /placeholder="Unit name \(no litho data loaded\)"/);
  assert.match(html, /<fieldset class="sw-plain" disabled="">/);
  assert.match(/<button[^>]*>(?:(?!<\/?button).)*Save contacts/.exec(html)[0], /disabled/);
  assert.equal(draw(DrawnLines, { contacts: [] }), ""); assert.equal(draw(PlanLine), "", "no empty row under the cards");
});

test("a typed Top and Bottom are elevations as shown (RL), the length is along the line in the map's unit", () => {
  const html = draw(SectionCards, { rlOffW: 100, unitName: () => "ft", data: { ...FULL.data, section: { corridor: 80, lengthM: 900, zTop: 250, zBottom: 50 } } });
  const ext = html.slice(html.indexOf("data-section-extent"), html.indexOf(">VE<"));
  assert.deepEqual([...ext.matchAll(/value="([^"]*)"/g)].map((m) => m[1]), ["900", "350", "150"]);
  assert.deepEqual([...ext.matchAll(/<i>([^<]*)<\/i>/g)].map((m) => m[1]), ["ft", "m", "m"]);
});

test("planning: what to click, then the hole's numbers with its name and Add; then what was added or refused", () => {
  assert.match(words(draw(PlanLine, { planning: true })), /Click the collar position.*Cancel/);
  const html = draw(PlanLine, { planning: true, planPts: [{}, {}], planSolution: { azimuth: 90, dip: -60, length: 200 } });
  assert.deepEqual(missing(words(html), ["90.0°", "-60.0°", "200 m", "Add planned hole", "Undo point", "Cancel"]), []);
  assert.ok(tag(html, "Metres past target") && tag(html, "Planned hole name"));
  assert.match(draw(PlanLine, { refused: "Not here" }), /role="alert"[^>]*>Not here/); assert.match(draw(PlanLine, { planAdded: [{}] }), /Added 1 planned hole to Targeting/);
});

test("the window hands every value and action its controls read, and warnings stay in the head, not in a fold", () => {
  const w = readSrc("src/components/SectionWindow.jsx"), c = readSrc("src/components/SectionControls.jsx");
  const given = new Set(w.slice(w.indexOf("const s = { data"), w.indexOf("chooseNumbers, mapIds };") + 24).match(/[A-Za-z]+/g));
  const read = [...c.matchAll(/const \{ ([^}]*) \} = s;/g)].flatMap((m) => m[1].split(/,\s*/));
  assert.ok(read.length > 70); assert.deepEqual(read.filter((k) => !given.has(k)), []);
  const head = w.slice(w.indexOf('className="sw-notes"'), w.indexOf("<LookSwitch"));
  assert.deepEqual(missing(head, ["numbersLeftOut > 0", "dxfLeftOut.length > 0", "labelsLeftOut.n > 0", "fitTextPx < 7", "crowdedDefault(labels, holeCount)", "noAim && !planning", "data.hiddenHoleCount > 0", "stepping &&"]), []);
});

test("strip logs side by side: the two ways to hang the holes as pictures, the elements, the list of holes, the figure", () => {
  const holes = ["A1", "A2"], collars = holes.map((h, i) => ({ hole_id: h, x: i, y: 0, z: 100, length: 20 }));
  const html = renderToStaticMarkup(React.createElement(Multi, { holeId: "A1", collars, layers: { litho: holes.map((h) => ({ hole_id: h, from: 0, to: 20, value: "BAS" })) }, assays: [], assayElements: Array.from({ length: 14 }, (_, i) => ({ symbol: `E${i}`, unit: "ppm" })), onAddToLayout: () => {}, onClose: () => {} }));
  assert.deepEqual(missing(words(html), ["Hang the holes", "from their own 0 m (depth)", "from their collar elevations", "Elements (up to 3)", "E0", "E11", "Add an element… (2 more)", "Holes (1 of 2)", "A1", "A2", "Add to Layout", "Close", "Export SVG"]), []);
  assert.match(html, /aria-pressed="true"[^>]*>(?:(?!<\/button>).)*from their own 0 m/); assert.match(html, /<option value="E13">/); assert.match(html, /aria-label="Filter holes"/);
  assert.equal(html.match(/type="checkbox"/g).length, 2); assert.match(html, /<svg style="max-width:none"/);
  assert.doesNotMatch(html, /one level only in vertical holes/, "said when they hang by elevation");
});
