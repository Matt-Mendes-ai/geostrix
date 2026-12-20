// TASKS.csv #4319 — highlighted drill holes: the pasted id list, the highlight list, the 3D overlay (its own objects, the layers dimmed through
// their materials and restored, the highlighted holes' intervals copied undimmed), and the wiring (saved with the project, lazy, the
// entry points, the section window). Synthetic holes only.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { parseHoleIds, withHighlight, savedHighlight } from "../src/lib/holeHighlight.js";
import { loadGuard } from "./helpers/loadRobust.mjs"; // TASKS.csv #5291 — fixed millisecond budgets scale with the machine's load

const ctx2d = () => ({ font: "", fillStyle: "", textBaseline: "", measureText: (t) => ({ width: String(t).length * 16 }), fillRect() {}, fillText() {}, beginPath() {}, arc() {}, fill() {} });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: ctx2d }) };
const { syncHighlight, tickHighlight, dimMaterial, undimMaterial, undimAll, holeIdOf, HIGHLIGHT_NAME, DIM_FACTOR, LABEL_CAP } = await import("../src/modules/viewer/holeHighlightScene.js");
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("pasted ids: commas, semicolons, spaces, tabs and lines; exact ids, case aside; once each; the rest listed as not found", () => {
  const known = ["DH-1", "DH-10", "DH-11", "dh-2", "RC 7"];
  assert.deepEqual(parseHoleIds("DH-1, DH-10;dh-11\n DH-2\tDH-1", known), { found: ["DH-1", "DH-10", "DH-11", "dh-2"], missing: [] });
  assert.deepEqual(parseHoleIds("DH-1\r\nDH-99\n\"DH-10\"\n'xx'", known), { found: ["DH-1", "DH-10"], missing: ["DH-99", "xx"] });
  assert.deepEqual(parseHoleIds("DH-", known).found, [], "a prefix is not an id (the filter box lists by prefix; a pasted list does not)");
  assert.deepEqual(parseHoleIds("", known), { found: [], missing: [] });
  assert.deepEqual(parseHoleIds(null, known), { found: [], missing: [] });
});

test("the highlight list: add, remove, flip by the first id, unchanged list kept as is; a saved list read back", () => {
  const a = withHighlight([], ["H1", "H2"], true);
  assert.deepEqual(a, ["H1", "H2"]);
  assert.equal(withHighlight(a, "H1", true), a, "nothing new: the same array (no re-render)");
  assert.deepEqual(withHighlight(a, "H3"), ["H1", "H2", "H3"]);
  assert.deepEqual(withHighlight(a, "H1"), ["H2"]);
  assert.deepEqual(withHighlight(a, ["H2", "H9"], false), ["H1"]);
  assert.equal(withHighlight(a, [], true), a);
  assert.deepEqual(savedHighlight(["A", "A", 3, "", null]), ["A", "3"]);
  assert.deepEqual(savedHighlight(undefined), []);
});

// a synthetic scene: n holes in a grid, one merged trace chunk, a litho batch (2 intervals per hole, opaque), a translucent alteration batch,
// a surface-sample group (not a drillhole layer) and labels
function scene(n) {
  const root = new THREE.Group(); root.name = "root";
  const traces = [];
  for (let i = 0; i < n; i++) {
    const x = (i % 100) * 25, z = Math.floor(i / 100) * 25;
    traces.push({ hole_id: `DH-${String(i + 1).padStart(4, "0")}`, pts: [{ md: 0, x, y: 0, z }, { md: 50, x: x + 5, y: -45, z }, { md: 100, x: x + 10, y: -90, z }] });
  }
  const groups = {};
  for (const k of ["holes", "litho", "alt", "hole_labels", "surface_samples"]) { groups[k] = new THREE.Group(); groups[k].name = k; root.add(groups[k]); }
  const pos = new Float32Array(traces.length * 4 * 3);
  const chunk = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(pos, 3)), new THREE.LineBasicMaterial({ vertexColors: true, transparent: true }));
  chunk.userData = { traceChunk: { holeIds: traces.map((t) => t.hole_id) } };
  groups.holes.add(chunk);
  const batch = (name, mat) => {
    const members = traces.flatMap((t) => [0, 1].map((k) => ({ userData: { tip: `${t.hole_id}\n${name} ${k}` }, visible: true })));
    const inst = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), mat, members.length);
    const m = new THREE.Matrix4();
    members.forEach((_, j) => { inst.setMatrixAt(j, m.makeTranslation(j, -j, 0)); inst.setColorAt(j, new THREE.Color(j % 2 ? 0xff0000 : 0x00ff00)); });
    inst.userData = { batchMembers: members, pickIgnore: true };
    groups[name].add(inst);
    return inst;
  };
  const litho = batch("litho", new THREE.MeshLambertMaterial({ transparent: false, opacity: 1 }));
  const alt = batch("alt", new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.4, depthWrite: false }));
  const sample = new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.MeshLambertMaterial({ transparent: false, opacity: 1 }));
  groups.surface_samples.add(sample);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, opacity: 1 }));
  groups.hole_labels.add(label);
  root.updateMatrixWorld(true);
  return { root, groups, traces, chunk, litho, alt, sample, label };
}

test("a highlight is its own overlay: thick line + under-stroke, collar dots, labels, the hole's intervals copied undimmed; the others dimmed and restored", () => {
  const s = scene(12);
  const ids = ["DH-0002", "DH-0007"];
  const before = s.root.children.length;
  let o = syncHighlight(s.root, s.groups, s.traces, ids, { dim: true });
  assert.equal(o.name, HIGHLIGHT_NAME); assert.equal(o.parent, s.root); assert.equal(s.root.children.length, before + 1);
  assert.equal(o.userData.count, 2);
  const lines = o.children.filter((c) => c.isLineSegments2);
  assert.equal(lines.length, 2, "a dark under-stroke and the bright line");
  assert.ok(lines.every((l) => l.material.depthTest === false && l.material.linewidth >= 5), "drawn on top, wider than a 1 px trace");
  assert.equal(lines[1].geometry.attributes.instanceStart.count, 4, "2 holes x 2 segments, nothing else");
  const dots = o.children.find((c) => c.isPoints);
  assert.equal(dots.geometry.attributes.position.count, 2); assert.equal(dots.material.sizeAttenuation, false); assert.equal(dots.material.depthTest, false);
  assert.deepEqual(o.userData.labels.children.map((sp) => sp.userData.tip), ids);
  // copies: the 2 litho and 2 alteration instances of each highlighted hole, with the batch's own matrices and colours, undimmed
  const sub = Object.fromEntries(o.userData.subs.map(([g, name]) => [name, g]));
  assert.deepEqual(Object.keys(sub).sort(), ["alt", "litho"]);
  const copy = sub.litho.children[0];
  assert.equal(copy.count, 4);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  copy.getMatrixAt(0, m); assert.deepEqual([m.elements[12], m.elements[13]], [2, -2], "DH-0002's first interval is batch row 2");
  copy.getColorAt(1, c); assert.equal(c.getHex(), 0xff0000);
  assert.equal(copy.geometry, s.litho.geometry, "the batch's geometry, not a copy");
  assert.equal(copy.material.opacity, 1); assert.equal(sub.alt.children[0].material.opacity, 0.4);
  // the others dimmed through their materials: no geometry touched
  assert.equal(s.litho.material.opacity, DIM_FACTOR); assert.equal(s.litho.material.transparent, true); assert.equal(s.litho.material.depthWrite, false);
  assert.ok(Math.abs(s.alt.material.opacity - 0.4 * DIM_FACTOR) < 1e-9);
  assert.equal(s.chunk.material.opacity, DIM_FACTOR); assert.equal(s.label.material.opacity, DIM_FACTOR);
  assert.equal(s.sample.material.opacity, 1, "surface samples are not drillhole layers: never dimmed");
  // a layer hidden by its eye hides its copies
  s.groups.litho.visible = false;
  tickHighlight(o, s.groups, new THREE.PerspectiveCamera(), 800, 600);
  assert.equal(sub.litho.visible, false); assert.equal(sub.alt.visible, true);
  s.groups.litho.visible = true;
  // Dim others off: the overlay stays, nothing dimmed
  o = syncHighlight(s.root, s.groups, s.traces, ids, { dim: false, prev: o });
  assert.equal(s.litho.material.opacity, 1); assert.equal(s.litho.material.transparent, false); assert.equal(s.litho.material.depthWrite, true);
  assert.equal(s.root.children.filter((x) => x.name === HIGHLIGHT_NAME).length, 1, "the previous overlay removed");
  // cleared: everything as it was
  o = syncHighlight(s.root, s.groups, s.traces, [], { dim: true, prev: o });
  assert.equal(o, null);
  assert.equal(s.root.children.length, before);
  assert.equal(s.alt.material.opacity, 0.4); assert.equal(s.alt.material.transparent, true); assert.equal(s.alt.material.depthWrite, false);
  assert.equal(s.chunk.material.opacity, 1);
});

test("a hole unchecked in the Holes list is not drawn; an interval hidden by a category filter is not copied", () => {
  const s = scene(5);
  s.litho.userData.batchMembers[2].visible = false; // DH-0002's first litho interval
  const o = syncHighlight(s.root, s.groups, s.traces, ["DH-0002", "DH-0003"], { visibleHoles: { "DH-0003": false } });
  assert.equal(o.userData.count, 1);
  const litho = o.userData.subs.find(([, n]) => n === "litho")[0];
  assert.equal(litho.children[0].count, 1);
  const none = syncHighlight(s.root, s.groups, s.traces, ["DH-0003"], { visibleHoles: { "DH-0003": false }, prev: o });
  assert.equal(none.userData.count, 0); assert.equal(s.litho.material.opacity, 1, "nothing drawn: nothing dimmed");
  syncHighlight(s.root, s.groups, s.traces, [], { prev: none });
});

test("dimming: a new opacity set while dimmed (a layer's slider) becomes the base; dimming twice is once", () => {
  const m = new THREE.MeshBasicMaterial({ transparent: false, opacity: 1 });
  dimMaterial(m); dimMaterial(m);
  assert.equal(m.opacity, DIM_FACTOR);
  m.opacity = 0.6; // the slider
  dimMaterial(m);
  assert.ok(Math.abs(m.opacity - 0.6 * DIM_FACTOR) < 1e-9);
  undimMaterial(m);
  assert.ok(Math.abs(m.opacity - 0.6) < 1e-9); assert.equal(m.transparent, false); assert.equal(m.depthWrite, true);
  const m2 = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5 });
  dimMaterial(m2); m2.opacity = 0.9; undimMaterial(m2);
  assert.equal(m2.opacity, 0.9, "changed since: kept");
  undimAll();
  assert.equal(holeIdOf({ holeId: 7 }), "7"); assert.equal(holeIdOf({ tip: "DH-1\nlitho" }), "DH-1"); assert.equal(holeIdOf({ tip: "DH-9" }), "DH-9"); assert.equal(holeIdOf(null), "");
});

test("5,000 holes: highlighting 20 builds only their overlay (no trace or batch rebuilt) and is quick; labels capped", () => {
  const s = scene(5000);
  const ids = s.traces.filter((_, i) => i % 250 === 0).map((t) => t.hole_id);
  assert.equal(ids.length, 20);
  const kids = Object.fromEntries(Object.entries(s.groups).map(([k, g]) => [k, g.children.slice()]));
  const posV = s.chunk.geometry.attributes.position.version, matV = s.litho.instanceMatrix.version;
  const lg = loadGuard(); // #5291: the budget scales with the machine's load
  const t0 = performance.now();
  let o = syncHighlight(s.root, s.groups, s.traces, ids, { dim: true });
  const ms = performance.now() - t0;
  assert.ok(ms < lg.limit(1500), `highlight took ${ms.toFixed(0)} ms`);
  for (const [k, g] of Object.entries(s.groups)) assert.deepEqual(g.children, kids[k], `${k}: same objects`);
  assert.equal(s.chunk.geometry.attributes.position.version, posV); assert.equal(s.litho.instanceMatrix.version, matV);
  assert.equal(o.userData.count, 20);
  // all 5,000 highlighted: one line pair, one dot cloud, labels capped
  o = syncHighlight(s.root, s.groups, s.traces, s.traces.map((t) => t.hole_id), { dim: true, prev: o });
  assert.equal(o.userData.labels.children.length, LABEL_CAP);
  assert.equal(o.children.filter((c) => c.isLineSegments2).length, 2);
  syncHighlight(s.root, s.groups, s.traces, [], { prev: o });
  assert.equal(s.litho.material.opacity, 1);
});

test("wiring: saved with the project, the overlay loaded on first use, the entry points, the chip, the section window", () => {
  const vm = read("../src/modules/ViewerModule.jsx");
  assert.match(vm, /highlightedHoles: hl\.highlighted, dimOthers: hl\.dimOthers/);
  assert.match(vm, /hl\.setHighlighted\(savedHighlight\(s\.highlightedHoles\)\); hl\.setDimOthers\(s\.dimOthers !== false\)/);
  assert.match(vm, /\[hydratedFor, viewerUiStateSeq, hl\.highlighted, hl\.dimOthers \/\* #4319 \*\//, "the save effect runs on a change");
  assert.match(vm, /hlRefresh\(\); \/\/ #4319/, "applied again after each rebuild");
  assert.match(vm, /hlTickRef\.current\?\.\(camera, mount\.clientWidth, mount\.clientHeight\)/);
  assert.match(vm, /const HighlightChip = lazyPart\(\(\) => import\("\.\/viewer\/HighlightChip\.jsx"\)\)/);
  assert.match(vm, /highlighted: hl\.lit/, "the section payload knows the highlighted holes");
  assert.match(vm, /label: hl\.lit\.has\(String\(holeId\)\) \? tr\("Unhighlight"\) : tr\("Highlight"\)/);
  assert.match(vm, /onHighlight=\{\(h\) => hl\.highlight\(h, true\)/, "Identify");
  assert.match(vm, /contextMenu\.hit\.holeId\) && <ContextItem label=\{hl\.lit\.has/, "the 3D view's right-click on a hole");
  assert.match(vm, /lit=\{hl\.lit\} onHighlight=\{hl\.highlight\}/, "the hole rows");
  const hook = read("../src/modules/viewer/useHoleHighlight.js");
  assert.match(hook, /import\("\.\/holeHighlightScene\.js"\)/);
  for (const f of fs.readdirSync(new URL("../src/", import.meta.url), { recursive: true }).filter((x) => /\.(jsx?|mjs)$/.test(x))) {
    const src = fs.readFileSync(new URL(`../src/${f.replace(/\\/g, "/")}`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /^import[^;]*holeHighlightScene/m, `${f}: the overlay module is loaded on first use only`);
  }
  const chip = read("../src/modules/viewer/HighlightChip.jsx");
  assert.doesNotMatch(chip, /onKeyDown|keydown/, "Escape does not clear it: the chip has no key handler");
  const sw = read("../src/components/SectionWindow.jsx");
  assert.match(sw, /h\.highlighted && solid\.map\(\(seg, si\) => <polyline key=\{`hl\$\{si\}`\} data-highlighted=""/);
  assert.match(sw, /\.\.\.holes\.filter\(\(h\) => h\.highlighted\)\]/, "drawn last, on top");
  const sp = read("../src/modules/viewer/sectionPayload.js");
  assert.match(sp, /highlighted\?\.has\(String\(t\.hole_id\)\) \? \{ highlighted: true \}/);
});
