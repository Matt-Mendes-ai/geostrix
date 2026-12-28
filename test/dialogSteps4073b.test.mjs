// TASKS.csv #4073 (side 2's list) — the dialogs moved onto the shared StepDialog (components/StepDialog.jsx): each renders as steps with the one gold
// primary, its explanations in the Help card, and the reachable set pinned: every setting and action the old dialog offered is still in its source.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(path.join(here, "..", p), "utf8").replace(/\r\n/g, "\n");
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-dialogs4073b-"));
const bundle = (entry, name) => { const out = path.join(dir, name); writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", entry)], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse"], logLevel: "silent" }).outputFiles[0].text); return pathToFileURL(out).href; };
// a dialog that reads the store, bundled WITH the store (two bundles would be two React contexts)
const withStore = (entry, name) => {
  const src = path.join(dir, name + ".entry.jsx"), abs = (p) => JSON.stringify(path.join(here, "..", p).replace(/\\/g, "/"));
  writeFileSync(src, `export { StoreProvider } from ${abs("src/lib/store.jsx")};\nexport { default as M } from ${abs(entry)};\n`);
  const out = path.join(dir, name);
  writeFileSync(out, buildSync({ entryPoints: [src], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse"], logLevel: "silent" }).outputFiles[0].text);
  return pathToFileURL(out).href;
};
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const h = React.createElement;
const count = (s, re) => (s.match(re) || []).length;
const onShell = (src, name) => {
  assert.ok(src.includes('from "./StepDialog.jsx"') && src.includes("<StepDialog "), `${name} is on the shared StepDialog`);
  assert.ok(!src.includes("useFocusTrap") && !src.includes("useEscapeKey") && !src.includes("gs-btn--primary"), `${name}: the shell's parts live in StepDialog`);
  assert.ok(/help=\{help\}/.test(src) && src.includes("<details open>"), `${name}: the explanations are in the Help card`);
};
const missingFrom = (src, list) => list.filter((k) => !src.includes(k));

// a closed box (outward faces) and a flat sheet, in world E, N, Z
const box = (x0, y0, z0, x1, y1, z1) => ({ positions: new Float32Array([x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]),
  indices: new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]) });

test("#4073 Solid tools: Tool, Setup, Result; the tool the data allows is chosen; one gold primary", async () => {
  const src = read("src/components/SolidToolsModal.jsx");
  onShell(src, "Solid tools");
  assert.ok(src.includes('key: "solid"')); // #5779: one screen
  const { default: M } = await import(bundle("src/components/SolidToolsModal.jsx", "solid.mjs"));
  const meshes = { a: box(0, 0, -100, 100, 100, 0), b: box(50, 50, -150, 150, 150, -50) };
  const props = (surfaces) => ({ solid: { id: "a", name: "Body A" }, surfaces, meshOf: (id) => meshes[id] || null, onAdd: () => {}, onClose: () => {} });
  const s = renderToStaticMarkup(h(M, props([{ id: "a", name: "Body A", closure: "closed" }, { id: "b", name: "Body B", closure: "closed" }])));
  assert.equal(count(s, /role="listitem"/g), 0);
  assert.equal(count(s, /gs-btn--primary/g), 1);
  assert.match(s, /aria-pressed="true"[^>]*>Clip</, "a surface to clip by exists: Clip is chosen");
  assert.ok(s.includes('aria-label="Help"') && !s.includes("The surface inside the solid becomes the cap"), "the long explanation waits in the Help card");
  // the only other surface is the solid itself: nothing to clip by, so Combine is not offered either (no other closed solid)
  const alone = renderToStaticMarkup(h(M, props([{ id: "a", name: "Body A", closure: "closed" }])));
  assert.equal(count(alone, /<button[^>]*disabled=""[^>]*aria-pressed[^>]*>(Clip|Combine)</g), 2, "neither tool can run without a second surface");
});

test("#4073 Solid tools: every setting and action of the old dialog is still reachable, and the result is numbers", () => {
  const src = read("src/components/SolidToolsModal.jsx");
  assert.deepEqual(missingFrom(src, ["edit(setCutterId)", "edit(setKeep)", "edit(setOtherId)", "edit(setOp)", "onClick: merge ? runMerge : trim ? runTrim : clip ? runClip : runBoolean", 'value="terrain"', '["positive", "negative"]',
    '["intersection", tr(', '["union", tr(', '["difference", tr(', "clipSolidBySurface(me, cutterMesh, { keep })", "solidBoolean(me, om, op)", "onAdd({", "cutterMesh.sampled"]), []);
  for (const k of ['stat(tr("Volume")', 'stat(tr("Closed")', 'stat(tr("Open edges")', 'stat(tr("Bodies")']) assert.ok(src.includes(k), k);
  for (const k of ["nothing to cut.", "share no volume.", "Both solids must be closed", "Approximate cut at {n} edge(s)", "not cut there."] /* shortened under #3899 */) assert.ok(src.includes(k), k);
});

test("#4073 Project CRS: Where, then Check; Decide later on an unset CRS; above the import dialogs; the spot pre-filled from the collars", async () => {
  const src = read("src/components/ProjectCrsModal.jsx");
  onShell(src, "Project CRS");
  for (const k of ['key: "where"', 'key: "check"', "zIndex={Z_ABOVE_IMPORT}", 'cancelLabel={project.crsSet ? null : tr("Decide later")}', "collarCentreLonLat(collars, firstChoice)"]) assert.ok(src.includes(k), k);
  const { StoreProvider, M } = await import(withStore("src/components/ProjectCrsModal.jsx", "crs.mjs"));
  const s = renderToStaticMarkup(h(StoreProvider, null, h(M, { onDone: () => {} })));
  assert.equal(count(s, /role="listitem"/g), 2);
  assert.equal(count(s, /gs-btn--primary/g), 1);
  assert.ok(s.includes(">Decide later<") && s.includes(">Choose a CRS<") && s.includes("z-index:64"), "unset: Decide later, nothing chosen, in front of the import (64)");
  assert.ok(!s.includes("can't tell UTM zones apart"), "the why is in the Help card");
});

test("#4073 Project CRS: every answer of the old dialog is still reachable", () => {
  const src = read("src/components/ProjectCrsModal.jsx");
  assert.deepEqual(missingFrom(src, ["familyZones.map((c)", "setLocalMode(true)", "setGridName(", "setGridRl(", "setGridNorth(", "setWhere(", "setMoreLocal(", "setSearchAll(", "<CrsPicker value={choice} onChange={setChoice}",
    "onClick: keepLocal", "onClick: use", "setEpsg(choice)", "setLocalGridDatum?.(d)", "<CrsWorldMap", "spread?.far > 0", "datumNote(choice)", "relabel &&", "kmFromStated > 50"]), []);
});

test("#4073 Surface query: Question, then Result; the closure as numbers; nothing swept until the Result step; Export CSV is the Result's primary", async () => {
  const src = read("src/components/SurfaceQueryModal.jsx");
  onShell(src, "Surface query");
  for (const k of ['key: "query"', "showing = swept === choices;", "if (!mesh || !showing) return [];", "onClick: () => setSwept(choices)", "onClick: exportCsv"]) assert.ok(src.includes(k), k); // #5779: one screen, swept on the button
  const { StoreProvider, M } = await import(withStore("src/components/SurfaceQueryModal.jsx", "query.mjs"));
  const b = box(0, 0, -100, 100, 100, 0);
  const s = renderToStaticMarkup(h(StoreProvider, null, h(M, { surfaces: [{ id: "a", name: "Shell A", ...b }], traces: [], onClose: () => {} })));
  assert.equal(count(s, /role="listitem"/g), 0, "no steps");
  assert.equal(count(s, /gs-btn--primary/g), 1);
  assert.ok(s.includes(">Sweep the holes<") && /title="Edges 18"[^>]*>Closed(?: |<!-- -->)*<b><bdi>yes</.test(s), "a closed box: yes, 18 edges in the tooltip");
  const none = renderToStaticMarkup(h(StoreProvider, null, h(M, { surfaces: [], onClose: () => {} })));
  assert.ok(none.includes("No generated surfaces yet") && !none.includes('role="list"'), "no surface: one screen saying so");
});

test("#4073 Surface query: every setting of the old dialog is still reachable", () => {
  const src = read("src/components/SurfaceQueryModal.jsx");
  assert.deepEqual(missingFrom(src, ["setSurfaceId(", "onChange={setTab}", "setStep(Number(", "setPtX", "setPtY", "setPtZ", "setBmId(", "setBmCut(", "surfaceQueryRows(rows", "holeDistanceToMesh(mesh.q", "intervalsInsideMesh(mesh.q",
    "signedDistanceToMesh(mesh.q", "bmLookup.find(p.x, p.y, p.z)", "holesInBlockModel(bmHoles, bmCutoff)", "sampledMetres(", "(tangential)", "worldNearest"]), []);
});

test("#4073 #5779 Compare versions: one screen, A and B pre-filled with the lineage's last two runs; the geometry runs only on request, then the overlay is the gold button", async () => {
  const src = read("src/components/SurfaceCompareModal.jsx");
  onShell(src, "Compare versions");
  for (const k of ["onClick: runCompare", "onClick={exportCsv}", "primary: result ?", "at={0} onAt={() => {}} inlineHint", "set(e.target.value); setResult(null);"]) assert.ok(src.includes(k), k);
  const { default: M } = await import(bundle("src/components/SurfaceCompareModal.jsx", "compare.mjs"));
  const surfaces = [{ id: "v1", name: "Shell v1", params: { tool: "grade shell", cutoff: 0.5 } }, { id: "v2", name: "Shell v2", supersedes: "v1", params: { tool: "grade shell", cutoff: 0.3 } }];
  const s = renderToStaticMarkup(h(M, { surfaces, initialId: "v2", getMesh: () => null, onClose: () => {} }));
  assert.equal(count(s, /role="listitem"/g), 0);
  assert.equal(count(s, /gs-btn--primary/g), 1);
  assert.ok(!s.includes("Lineage") && !s.includes("Accept A") && !s.includes("Overlay both"), "one lineage: no list; no overlay before the numbers");
  assert.ok(s.includes(">Compare geometry<") && /<option value="v1" selected="">v1/.test(s) && /<option value="v2" selected="">v2/.test(s), "A = v1, B = v2");
  assert.ok(s.includes("Cut-off") /* #5893 */ && s.includes("0.5") && s.includes("0.3"), "the setting that changed, before any geometry");
  const none = renderToStaticMarkup(h(M, { surfaces: [surfaces[0]], onClose: () => {} }));
  assert.ok(none.includes("No surface has more than one version yet") && !none.includes('role="list"'));
});

test("#4073 Compare versions: every control of the old dialog is still reachable", () => {
  const src = read("src/components/SurfaceCompareModal.jsx");
  assert.deepEqual(missingFrom(src, ["setLineageRootId(", "setAId(", "setBId(", "onOverlay?.(surfA.id, surfB.id)", "onClearOverlay?.()", "onAccept?.(surfA.id)", "onAccept?.(surfB.id)", "surfaceCompareRows(", "editDisclosure(", "diffParams(",
    "inWords.results", "result.sampledOnly", "result.identical", "result.bothClosed", "Exploration target volume only"]), []);
});

test("#4073 Public geochemistry: one screen (#5779); Download or Continue to the import is the one primary; the privacy line stays in view", async () => {
  const src = read("src/components/PublicGeochemModal.jsx");
  onShell(src, "Public geochemistry");
  for (const k of ['key: "survey"', "onClick: importCdogs", "onClick: importNgsa", "onClick: download"]) assert.ok(src.includes(k), k);
  const { StoreProvider, M } = await import(withStore("src/components/PublicGeochemModal.jsx", "pg.mjs"));
  const s = renderToStaticMarkup(h(StoreProvider, null, h(M, { onLoaded: () => {}, onClose: () => {} })));
  assert.equal(count(s, /role="listitem"/g), 0);
  assert.equal(count(s, /gs-btn--primary/g), 1);
  assert.ok(s.includes("Only the area is sent, never your project&#x27;s data.") && s.includes(">Draw area…<"), "no located data: the area is drawn; what is sent is said");
});

test("#4073 Public geochemistry: every control of the old dialog is still reachable", () => {
  const src = read("src/components/PublicGeochemModal.jsx");
  assert.deepEqual(missingFrom(src, ["setQ(", "setOnlyHere(", "setSelId(", "setLayerIx(", "setDrawing(true)", "setCdogs({ ...cdogs, pick:", "setNgsa({ ...ngsa, pick:", "<BasemapView mode=\"draw\"", "entry.licenceUrl", "entry.attribution", "entry.caveat", "entry.page",
    "fetchServiceSamples(", "parseBcRgs(", "parseNgdbPackage(", "parseNure(", "ngsaChoices(", "cdogsCandidates("]), []);
});

test("#4073 #5779 Spectral index: one screen for each source, the scenes beside the index; Hyperspectral with its tab's run as the one primary", async () => {
  const src = read("src/components/SpectralIndexModal.jsx");
  onShell(src, "Spectral index");
  for (const k of ["[{ key: mode, ", 'key: "hyper"', "onClick={search}", "onClick: run", "if (list.length) setSceneId(list[0].id);", "at={0} onAt={() => {}} inlineHint", "bare onPrimary={setHyperPrimary}"]) assert.ok(src.includes(k), k);
  const hy = read("src/components/HyperspectralTab.jsx");
  assert.ok(hy.includes("{!bare && <div") && hy.includes("onPrimary?.({ label: primaryLabel, onClick: () => runRef.current(), disabled: !canRun })"), "bare: no footer of its own; its run handed up");
  const { StoreProvider, M } = await import(withStore("src/components/SpectralIndexModal.jsx", "si.mjs"));
  const s = renderToStaticMarkup(h(StoreProvider, null, h(M, { epsg: 32609, areaOptions: [{ id: "p", label: "The project area", bboxLonLat: [-130.2, 56.4, -130.0, 56.5] }], onImport: () => {}, onClose: () => {} })));
  assert.equal(count(s, /role="listitem"/g), 0);
  assert.equal(count(s, /gs-btn--primary/g), 1);
  assert.ok(s.includes("Find scenes") && s.includes("Fetch and make the index") && s.includes("Find the scenes first.") && /aria-pressed="true"[^>]*>Fetch imagery</.test(s), "fetch first, the project's area chosen");
});

test("#4073 Spectral index: every control of the old dialog is still reachable", () => {
  const src = read("src/components/SpectralIndexModal.jsx");
  assert.deepEqual(missingFrom(src, ["pickSource(e.target.value)", "setAreaId(", "setDrawing(true)", "setDates((d) => ({ ...d, from:", "setDates((d) => ({ ...d, to:", "setMaxCloud(", "setSceneId(", "setSmoothTir(", "onClick: showColour",
    "pickFile(f)", "setDnEnc(", "pickSensor(e.target.value)", "setPresetId(v)", "setCustom(", "maskLine(maskVeg, setMaskVeg,", "vegMax, setVegMax,", "maskLine(snowOn, setSnowOn,", "snowMin, setSnowMin,", "setMapping((m)", "<HyperspectralTab", "<BasemapView mode=\"draw\""]), []);
});

test("#4073, #5779 Fence diagram: the holes (pre-selected) beside the panel on one screen; Export SVG the one primary; its own colours on a white sheet", async () => {
  const src = read("src/components/FenceDiagramModal.jsx");
  onShell(src, "Fence diagram");
  for (const k of ['key: "panel"', "onClick: exportSvg", 'const sheet = { background: "#ffffff"']) assert.ok(src.includes(k), k);
  assert.ok(!/var\(--color-/.test(src.replace(/<details open>[\s\S]*?<\/details>/, "")), "theme.js's excluded file: no colour token outside the Help card (the shell's)");
  const { StoreProvider, M } = await import(withStore("src/components/FenceDiagramModal.jsx", "fence.mjs"));
  const traces = ["DH-23-001", "DH-23-002", "DH-23-003"].map((id, i) => ({ hole_id: id, md: [0, 100, 200], wx: [i * 50, i * 50 + 10, i * 50 + 20], wy: [0, 0, 0], wz: [100, 0, -100] }));
  const s = renderToStaticMarkup(h(StoreProvider, null, h(M, { traces, litho: [{ hole_id: "DH-23-001", from: 0, to: 50, value: "AND" }], onClose: () => {} })));
  assert.equal(count(s, /role="listitem"/g), 0, "no step bar");
  assert.equal(count(s, /gs-btn--primary/g), 1);
  assert.ok(s.includes("Export SVG") && s.includes("<svg") && traces.every((t) => s.includes(t.hole_id)), "the panel and its holes together");
});

test("#4073 Fence diagram: every control of the old dialog is still reachable", () => {
  const src = read("src/components/FenceDiagramModal.jsx");
  assert.deepEqual(missingFrom(src, ["pickSection(", "setAzMode(", "setManualAz(", "setOffsetLimit(", "dropOffLine", "pickHoles(allIds)", "pickHoles([])", "toggle(id)", "setShow(", "setTrackKey(", "setTrackLog(",
    "setVe(Number(", "setVe(suggestFenceVe(", "setColWidth(", "setPatternsOn(", "setShowBands(", "exportSvgMarkup(svgRef.current"]), []);
});

test("#4073 / #5779 Stereonet: one screen; Export SVG the one primary, held back with the reason when nothing is plotted", async () => {
  const src = read("src/components/StereonetModal.jsx");
  assert.ok(src.includes('from "./StepDialog.jsx"') && /help=\{help\}/.test(src) && !src.includes("gs-btn--primary"), "on the shared StepDialog, the explanations behind its ?");
  for (const k of ['key: "plot"', "onClick: exportSvg, disabled: nothing", 'tr("Add as trend")']) assert.ok(src.includes(k), k);
  const { default: M } = await import(bundle("src/components/StereonetModal.jsx", "stereo.mjs"));
  const picks = Array.from({ length: 8 }, (_, k) => ({ hole_id: "DH-23-001", depth: 10 * k, dip: 60 + k, azimuth: 120 + k, value: "Vein" }));
  const s = renderToStaticMarkup(h(M, { picks, onClose: () => {}, onUseAsTrend: () => {} }));
  assert.equal(count(s, /role="listitem"/g), 0, "no steps");
  assert.equal(count(s, /gs-btn--primary/g), 1);
  assert.ok(s.includes("<svg") && s.includes("Mean plane") && /<select[^>]*aria-label="Measurement source"/.test(s) && s.includes("Fine-tune"), "the choices, the net and the figures together");
  const none = renderToStaticMarkup(h(M, { picks: [], onClose: () => {} }));
  assert.match(none, /<button[^>]*gs-btn--primary[^>]*disabled=""/, "nothing at all: Export held back");
});

test("#4073 Stereonet: every control of the old dialog is still reachable", () => {
  const src = read("src/components/StereonetModal.jsx");
  assert.deepEqual(missingFrom(src, ["setView(", "setSource(", "setProjection(", "setRoseMode(", "setRoseBin(", "setRoseMinDip(", "setQualityMax(", "setTypeFilter(", "setAreaFilter(", "setViewOnly(", "setBoundaryId(", "setDomainId(",
    "showPoles, setShowPoles", "showCircles, setShowCircles", "showMean, setShowMean", "zoomData, setZoomData", "showContours, setShowContours", "setTerzaghiOn(", "onUseAsTrend({", "exportSvgMarkup(svgEl"]), []);
});

test("#4073 StepDialog's optional props: zIndex, cancelLabel, overlayProps on the overlay, a primary's attrs on the gold button (and they cannot replace its class or action)", async () => {
  const { default: SD } = await import(bundle("src/components/StepDialog.jsx", "sd-props.mjs"));
  const one = (primary, extra = {}) => renderToStaticMarkup(h(SD, { title: "T", onClose: () => {}, at: 0, onAt: () => {}, steps: [{ key: "a", label: "A", render: () => h("p", null, "x"), primary }], ...extra }));
  const plain = one({ label: "Go" });
  assert.ok(plain.includes("z-index:60") && plain.includes(">Cancel<"), "without them: as before");
  const s = one({ label: "Go", attrs: { "data-start-next": "", className: "nope" } }, { zIndex: 70, cancelLabel: "Decide later", overlayProps: { "data-drop-guard": "" } });
  assert.ok(s.includes("z-index:70") && s.includes(">Decide later<"));
  assert.match(s, /<div style="[^"]*z-index:70[^"]*" data-drop-guard="">/);
  const btn = s.match(/<button[^>]*data-start-next=""[^>]*>/)?.[0] || "";
  assert.ok(btn.includes('class="gs-btn gs-btn--primary"') && !btn.includes("nope"), "the attrs are on the gold button; the shell's class wins");
});

test("#4070 consistency: a first step whose primary is the dialog's own close has no Cancel beside it; any other primary keeps it", async () => {
  const { default: SD } = await import(bundle("src/components/StepDialog.jsx", "sd-close.mjs"));
  const close = () => {};
  const one = (primary) => renderToStaticMarkup(h(SD, { title: "T", onClose: close, at: 0, onAt: () => {}, steps: [{ key: "a", label: "A", render: () => h("p", null, "x"), primary }] }));
  const empty = one({ label: "Close", onClick: close });
  assert.ok(!empty.includes(">Cancel<") && empty.includes(">Close<"), "an empty state: one Close");
  assert.ok(one({ label: "Go", onClick: () => {} }).includes(">Cancel<"), "a real action: Cancel stays");
  for (const f of ["FenceDiagramModal", "SurfaceCompareModal", "SurfaceQueryModal"]) assert.match(read(`src/components/${f}.jsx`), /primary: \{ label: tr\("Close"\), onClick: onClose/, f);
});

test("#4073 Solid tools: a clipped solid is named 'Body above Fault A', not 'above it Fault A'; the choice reads 'above it'", () => {
  const src = read("src/components/SolidToolsModal.jsx");
  const sideOf = src.match(/const sideOf = \(side\) => (.*);\n/)?.[1] || "";
  assert.ok(sideOf.includes('tr("above")') && sideOf.includes('tr("below")') && !sideOf.includes(" it\")"), "the side before a name has no 'it'");
  for (const key of ["\"Nothing of \\\"{s}\\\" lies {side}", "\"\\\"{s}\\\" is all {side}", "tr(\"{s} {side} {c}\"", "tr(\"{s} clipped {side} {c}\""]) {
    const at = src.indexOf(key);
    assert.ok(at > 0 && src.slice(at, at + 200).includes("side: sideOf(keep)"), `${key}: uses sideOf`);
  }
  assert.ok(src.includes("[side, sideLabel(side)]"), "the choice still reads 'above it'");
});
