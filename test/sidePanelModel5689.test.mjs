// TASKS.csv #5689 — 3D Modelling's Model tab: rows in groups, a surface's card with five square buttons, More, Add and Check. SYNTHETIC names.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bigFigure, isSolid, rangeOf, versionRows, volumeState } from "../src/lib/viewer/surfaceCard.js";
import { buildLineages } from "../src/lib/surfaceLineage.js";

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const model = read("modules/viewer/SidePanelModel.jsx"), parts = read("modules/viewer/ModelCardParts.jsx"), today = read("modules/viewer/ModellingModelPart.jsx");

test("#5689 big figures in millions, three figures; smaller ones as they are", () => {
  assert.equal(bigFigure(1240000, "m³"), "1.24 Mm³"); assert.equal(bigFigure(3352000, "t"), "3.35 Mt"); assert.equal(bigFigure(999600, "t"), "1 Mt");
  assert.equal(bigFigure(879012, "m³"), `${(879000).toLocaleString()} m³`); assert.equal(bigFigure(0, "t"), "0 t");
});
test("#5689 contacts and faults are surfaces; closed bodies and designs are solids", () => {
  for (const type of ["mineralization_envelope", "vein_solid", "unit_body", "imported", "boolean_solid", "pit_shell"]) assert.equal(isSolid({ type }), true, type);
  for (const type of ["stratigraphic_contact", "fault", "vein_hangingwall", "explicit_surface", "other", undefined]) assert.equal(isSolid({ type }), false, String(type));
});
test("#5689 the card says why there is no volume, by the rules of the full block and in its order", () => {
  const closed = { watertight: true, triangleCount: 12, openEdgeCount: 0 }, open = { watertight: false, triangleCount: 12, openEdgeCount: 4 }, s = { type: "unit_body" };
  assert.equal(volumeState(s, closed, true), "ok"); assert.equal(volumeState(s, null, true), "mesh"); assert.equal(volumeState(s, closed, false), "crs", "never a volume without a metre CRS");
  assert.equal(volumeState(s, open, true), "open"); assert.equal(volumeState(s, { ...open, openEdgeCount: 0 }, true), "inside");
  assert.equal(volumeState({ ...s, params: { volumeWithheld: true } }, closed, true), "samples"); assert.equal(volumeState({ ...s, params: { volumeWithheld: true, volumeWithheldWhy: "far" } }, closed, true), "far");
  for (const [why, is] of [["one", "one"], ["wall", "radius"]]) assert.equal(volumeState({ ...s, params: { volumeWithheld: true, volumeWithheldWhy: why } }, closed, true), is, "#5720: one logged hole, and a solid cut from a shell closed at the search radius");
  const block = parts.slice(parts.indexOf("export function SurfaceVolume")), at = ["isMetricProjectedEpsg(project?.epsg) !== true", "s.params?.volumeWithheld && withheldWhy(s) !== \"wall\" ?", "volumeWithheld(s) ?", "expandedSurfaceVolume.watertight &&"].map((x) => block.indexOf(x));
  assert.ok(at.every((x, i) => x > 0 && (!i || x > at[i - 1])), "the full block's order");
});
test("#5689 versions of one surface are one row: the accepted one, or the newest, with the others under it", () => {
  const a = { id: "a" }, b = { id: "b", supersedes: "a" }, c = { id: "c", supersedes: "b" }, x = { id: "x" }, rows = (l) => versionRows(l, buildLineages(l).byId).map((r) => [r.s.id, r.others.map((o) => o.id)]);
  assert.deepEqual(rows([a, x, b, c]), [["c", ["b", "a"]], ["x", []]]);
  assert.deepEqual(rows([a, x, { ...b, accepted: true }, c]), [["b", ["c", "a"]], ["x", []]]);
  assert.deepEqual(versionRows([b], buildLineages([a, b]).byId).map((r) => [r.s.id, r.others.length]), [["b", 0]], "a version listed in another group is not counted here");
  assert.deepEqual(rows([]), []);
});
test("#5689 Shift + click takes the rows between, either way", () => {
  assert.deepEqual(rangeOf(["a", "b", "c", "d"], "b", "d"), ["b", "c", "d"]); assert.deepEqual(rangeOf(["a", "b", "c", "d"], "d", "b"), ["b", "c", "d"]); assert.deepEqual(rangeOf(["a", "b"], null, "b"), ["b"]);
});
test("#5689 the card has five square buttons, each with a symbol, one word and its full name", () => {
  const card = model.slice(model.indexOf("const card = (s,"), model.indexOf("const surfaceRow ="));
  const own = Object.fromEntries([...model.slice(model.indexOf("const own = "), model.indexOf("const FILTER_FROM")).matchAll(/(\w+): tr\("([^"]+)"\)/g)].map((m) => [m[1], m[2]]));
  assert.deepEqual([...card.matchAll(/\{ id: "(\w+)", Icon: \w+, label: (?:tr\("(\w+)"\)|own\(\)\.(\w+)), title: /g)].map((m) => [m[1], m[2] ?? own[m[3]]]), [["zoom", "Zoom"], ["style", "Style"], ["export", "Export"], ["clip", "Clip"], ["more", "More"]]);
  assert.match(card, /id: "clip"[^\n]*title: words\.solid,/); assert.match(parts, /solid: tr\("Solid tools: clip, combine, trim…"\)/); assert.match(read("components/tileParts.jsx"), /aria-label=\{title\}/); // Squares: #5853
});
test("#5689 nothing is lost: every part of today's row and header is reached from the Model tab or Tool", () => {
  const tabs = read("modules/viewer/SidePanelTabs.jsx"), used = [...today.matchAll(/<([A-Z]\w+) (?:[sd]=\{\w\} )?p=\{props\}/g)].map((m) => m[1]);
  assert.ok(used.length >= 14, String(used.length)); for (const c of used) assert.match(model + tabs, new RegExp(`<${c} [sdp]=`), c);
  for (const w of ["runTopologyCheck", "importSolidRef.current?.click()", "setSurfaceSolidsOpen(true)", "addDomain(", "deleteDomain(", "setCompareVersionsFor(s.id)", "zoomToImplicitSurface(s.id)", "setSolidToolsFor(s)", "remove(s)", "rename(s)", "style(s)", "acts.menu(e, s,", "StopeRunRows", "AssayStaleBadge", "DrawnWrongNote", "staleSurfaces.get", "<LithoStale />"]) assert.ok(model.includes(w), w);
  for (const w of ["confirmRemoveSurface(s)", "Rename surface:", "source changed", "setStyleTarget({"]) assert.ok(parts.includes(w), w); // one copy, which today's panel uses too
});
test("#5689 Add keeps its lines when one can't be used, with the reason; a tonnage never stands without its caution", () => {
  for (const w of ["Needs a surface", "Needs an outline on two sections", "Needs two surfaces", "Needs a fault surface"]) assert.ok(model.includes(`&& tr("${w}")`), w);
  assert.match(read("modules/viewer/SurfaceTonnage.jsx"), /bigFigure\(tonnage, "t"\)\}<\/b><\/div>\n\s+<div className="sp-warn">\{tr\("Exploration target volume only — not a Mineral Resource\."\)\}/);
});

test("#5689 what is picked, open or filtered in the Model tab belongs to one project: another project starts clean", () => { // the same file opened twice has the same surface ids: Remove asked about 4 surfaces when 2 had been picked
  const tabs = read("modules/viewer/SidePanelTabs.jsx");
  assert.match(tabs, /<SidePanelModel key=\{key\} p=/); assert.match(tabs, /key = store\.getProjectToken\(\)\.key;/);
});

test("#5689 while a solid's volume is still being worked out the card says so with …, not 'No volume'", () => {
  const s = { type: "grade_shell", params: {} };
  assert.equal(volumeState(s, null, true, true), "wait"); assert.equal(volumeState(s, null, true, false), "mesh", "no mesh: there will be no volume");
  const model = read("modules/viewer/SidePanelModel.jsx");
  assert.match(model, /volumeState\(s, vol, [^\n]*, !!implicitMeshesRef\.current\[s\.id\]\?\.geometry\)/); assert.match(model, /<span>\{tr\("Volume"\)\}<\/span>\{state === "wait" \? <b>…<\/b> : /);
});

test("#5689 'Versions' stands in the opened card, or under the name of a closed row, and an opened card comes fully into view", () => {
  const model = read("modules/viewer/SidePanelModel.jsx"), css = read("styles/app.css");
  assert.match(model, /\{!on && versions && <div className="sp-under">\{versions\}<\/div>\}/); assert.match(model, /\{on && card\(s, versions\)\}/);
  assert.match(model, /const card = \(s, versions\) => \([\s\S]{0,1200}<Figures [^\n]*\n\s+\{versions && <div className="sp-kv">\{versions\}<\/div>\}/);
  assert.match(css, /\.sp-under \{ margin: -\d+px 0 \d+px; padding-inline-start: 31px; \}/, "in line with the name");
  assert.match(model, /scrollIntoView\(\{ block: "nearest" \}\)/); assert.match(model, /new ResizeObserver\(into\)/, "the card grows after it opens: its volume and buttons come later");
});
test("#5689 the buttons over the holes never break their words", () => assert.match(read("styles/app.css"), /\.sp-holes-tab \.gs-btn--sm \{ padding-inline: 3px; white-space: nowrap; \}/));

test("#5689 the six export buttons of an open surface go on two lines in a narrow panel, not past its edge", () => {
  const s = read("modules/viewer/ModelCardParts.jsx"), at = s.indexOf('onClick={() => exportImplicitSurface(s.id, "obj")}');
  assert.match(s.slice(at - 120, at), /flexWrap: "wrap"/);
});

test("#5689 what the old list told on hover is still told: the mesh's size, which version this is, a domain's constraints, what Check does", () => {
  assert.match(model, /title=\{`\$\{label\(s\)\}\\n\$\{words\.mesh\(s\)\}`\}/); assert.match(model, /title=\{`\$\{words\.version\(s, info\)\}\\n\$\{words\.compare\}`\}/);
  assert.match(model, /title=\{`\$\{d\.name\}\\n\$\{words\.constraints\(d\)\}`\}/); assert.match(model, /title=\{said\(\)\.checkTip\}/); assert.match(model, /title: words\.blocksTip/);
  assert.match(model, /\(domains\.length > 0 \|\| \(!basicTools && !nothing\)\) && <section/, "domains stay in reach when their last surface was removed");
});
