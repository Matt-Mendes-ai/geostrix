// TASKS.csv #5863 — a 3D DC / IP model holds the whole block with its unmeasured ground marked: Grey, Hidden or In colour, and no figure counts the grey
import test from "node:test";
import assert from "node:assert/strict";
import { voxel3dModels } from "../src/lib/dcip3d.js";
import { lineElectrodes, surveyReach } from "../src/lib/dcip3dReach.js";
import { block3d, investigationDepth } from "../src/lib/dcip3dBlock.js";
import { blocksCounted, countedTag, measuredModel, voxelCellCounted, voxelCellShown, writtenModel } from "../src/lib/viewer/geomath.js";
import { PALETTES, UNMEASURED_GREY, colorForVoxelValue, greyClash, makeVoxelColorResolverRGB, paletteColorsHex } from "../src/lib/layers.js";
import { legendGroupsToItems, voxelLegendGroups } from "../src/lib/legendGroups.js";
import { sectionModelLegend } from "../src/lib/sectionLegend.js";
import { voxelColumnEvidence } from "../src/lib/evidenceSources.js";
import { targetBandIndex } from "../src/lib/plannedHoleChecks.js";
import { modelLevelSlice } from "../src/lib/planModels.js";
import { voxelShell, shellRecord } from "../src/lib/voxelShell.js";
import { shellAsMade } from "../src/lib/shellVolume.js";
import { volumeElementFromModel } from "../src/lib/omfWriter.js";
import { sliceImage } from "../src/lib/viewer/sliceMap.js";
import { buildVoxelLookup } from "../src/lib/voxelSample.js";
import { sortedShownValues } from "../src/lib/voxelStretch.js";
import { blockModelParamLines } from "../src/lib/blockModelExport.js";
import { greyAfter } from "../src/lib/unmeasuredText.js";
import { makeVoxelShellWith } from "../src/modules/viewer/voxelShellRun.js";
import { compactVoxelModels, expandVoxelModels } from "../src/lib/projectFields.js";

// a survey over even ground: 20 m cells, support fading with the distance from the nearest line (0.5 at REACH m)
const REACH = 60;
function survey(lines, { depth = 160, ip = null } = {}) {
  const c = { x: [], y: [], z: [], dx: [], dy: [], dz: [], resistivity: [], chargeability: [], support: [], ...(ip ? { supportIp: [] } : {}) };
  const seg = (x, y, [a, b]) => { const vx = b[0] - a[0], vy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy))); return Math.hypot(x - a[0] - t * vx, y - a[1] - t * vy); };
  const far = (x, y, ls) => Math.min(...ls.flatMap((l) => l.slice(1).map((p, i) => seg(x, y, [l[i], p])))), pts = lines.flat();
  const X = pts.map((p) => p[0]), Y = pts.map((p) => p[1]);
  for (let x = Math.min(...X) - 90; x < Math.max(...X) + 100; x += 20) for (let y = Math.min(...Y) - 90; y < Math.max(...Y) + 100; y += 20) for (let z = -10; z > -depth; z -= 20) {
    c.x.push(x); c.y.push(y); c.z.push(z); c.dx.push(20); c.dy.push(20); c.dz.push(20);
    c.resistivity.push(100 - z); c.chargeability.push(5 - z / 20); c.support.push(1 / (1 + (Math.hypot(far(x, y, lines), z) / REACH) ** 4));
    if (ip) c.supportIp.push(1 / (1 + (Math.hypot(far(x, y, ip), z) / REACH) ** 4));
  }
  const as = lines.map((l) => { // electrodes every 20 m along the line
    const e = l.slice(1).flatMap((p, i) => { const [a, b] = [l[i], p], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 20); return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }).concat([l[l.length - 1]]);
    const readings = [], chain = [];
    for (let i = 0; i + 3 < e.length; i++) { readings.push([0, 1, 2, 3].flatMap((k) => [...e[i + k], 0])); chain.push([0, 1, 2, 3].map((k) => 20 * (i + k))); }
    return { readings, chain };
  });
  return { result: { cells: c, mesh: { core: 20, depth } }, request: { readings: as.flatMap((l) => l.readings), topo: [], mesh: { core: 20, depth } }, lines: lineElectrodes(as) };
}
const fields = [["resistivity", "dc", "Resistivity (ohm·m)", "r"], ["chargeability", "ip", "Chargeability (mV/V)", "c"]];
const make = (s, lines = s.lines) => voxel3dModels(s.result, { cut: 0.5, request: s.request, lines, fields, params: {} });
const TWO = [[[0, 0], [600, 0]], [[0, 400], [600, 400]]];
const reachOf = (ls, o) => make(survey(ls, o))[0].model.reach;

test("Grey is how it opens: every block shown, the measured ones in their colours; Hidden shows only those; In colour every one in colour", () => {
  const [{ model }] = make(survey(TWO)), seen = model.cells.filter((c) => !c.unmeasured), rest = model.cells.filter((c) => c.unmeasured);
  assert.equal(model.unmeasured, "grey");
  assert.ok(seen.length && rest.length);
  const as = (unmeasured) => ({ ...model, unmeasured }), shown = (m) => m.cells.filter((c) => voxelCellShown(m, c)).length;
  assert.deepEqual(["grey", "hide", "colour"].map((u) => shown(as(u))), [model.cells.length, seen.length, model.cells.length]);
  const colour = (u, c) => colorForVoxelValue(as(u), c.value, c);
  for (const c of rest.slice(0, 50)) { assert.equal(colour("grey", c), UNMEASURED_GREY); assert.notEqual(colour("colour", c), UNMEASURED_GREY); assert.deepEqual(makeVoxelColorResolverRGB(as("grey"))(c.value, c), [168, 168, 168]); }
  for (const c of seen) assert.equal(new Set(["grey", "hide", "colour"].map((u) => colour(u, c))).size, 1); // a measured block has the same colour in all three
  for (const u of ["grey", "hide"]) assert.deepEqual(makeVoxelColorResolverRGB(as(u))(seen[0].value, seen[0]), makeVoxelColorResolverRGB(as("colour"))(seen[0].value, seen[0]));
  const of = seen.map((c) => c.value).sort((a, b) => a - b);
  assert.ok(model.min >= of[0] && model.max <= of[of.length - 1]);
  assert.deepEqual([...sortedShownValues(model)].length, seen.length); // the classes too
  // the grey is not the "no value" one, and it is kept in the project
  assert.notEqual(UNMEASURED_GREY, "#555555");
  const back = expandVoxelModels(JSON.parse(JSON.stringify(compactVoxelModels([model]))))[0];
  assert.deepEqual(back.cells.map((c) => !!c.unmeasured), model.cells.map((c) => !!c.unmeasured));
  assert.deepEqual([back.unmeasured, back.reach], [model.unmeasured, model.reach]);
});

test("no figure counts a grey block: column value, planned-hole metres, level grid, shell; In colour counts them", () => {
  const [{ model }] = make(survey(TWO)), g = { nx: 1, ny: 1, x0: 300, yTop: 200, dx: 20, dy: 20 }; // midway between the lines: nothing is measured there
  const grey = model, hide = { ...model, unmeasured: "hide" }, colour = { ...model, unmeasured: "colour" };
  for (const m of [grey, hide]) assert.ok(Number.isNaN(voxelColumnEvidence(g, m)[0]));
  assert.ok(voxelColumnEvidence(g, colour)[0] > 200);
  const range = { threshold: 100, rangeMax: 1e4 }, n = model.cells.filter((c) => !c.unmeasured).length;
  assert.deepEqual([grey, hide, colour].map((m) => targetBandIndex({ ...m, ...range }).cells), [n, n, model.cells.length]);
  assert.deepEqual([grey, hide, colour].map((m) => targetBandIndex({ ...m, ...range }).unmeasured), ["grey", "hide", "colour"]); // what its line says
  const a = modelLevelSlice(grey, -10), b = modelLevelSlice(colour, -10);
  assert.equal(a.cells + a.leftOut, b.cells); assert.ok(a.leftOut > 0 && !a.included && b.included && !b.leftOut);
  assert.equal(modelLevelSlice(grey, -155).error, "unmeasured"); // a level below every reading
  for (const c of model.cells) assert.equal(voxelCellCounted(grey, c), !c.unmeasured);
  // the shell of a range, and what it is checked against once the model is shown another way
  const m = measuredModel({ ...grey, id: "m" }), lo = 120, hi = 140, r = voxelShell(m, { lo, hi }), rec = shellRecord(m, { lo, hi }, r, false);
  assert.equal(r.cellsInside, model.cells.filter((c) => !c.unmeasured && c.value >= lo && c.value <= hi).length);
  const s = { params: { ...rec.params, blocksCounted: blocksCounted(grey) } };
  for (const u of ["grey", "hide", "colour"]) assert.equal(shellAsMade(s, [{ ...model, id: "m", unmeasured: u }]), true, u);
});

test("a figure names what it counts: its name, its record and what is said", async () => {
  const [{ model }] = make(survey(TWO)), made = async (unmeasured) => {
    const out = { said: [] }, m = { ...model, id: "m", unmeasured, threshold: 120, rangeMax: 140 };
    await makeVoxelShellWith({ setNotices: (f) => { out.said = f(out.said); }, addUndrilledSolid: (s) => { out.solid = s; } }, m);
    return out;
  };
  const [g, h, c] = [await made("grey"), await made("hide"), await made("colour")], text = (o) => o.said.map((n) => n.text ?? n).join(" ");
  for (const o of [g, h]) { assert.match(o.solid.name, /shell \(inside the limit\)$/); assert.equal(o.solid.params.blocksCounted, "blocks inside the sensitivity limit only"); assert.match(text(o), /Inside the sensitivity limit only\./); }
  assert.match(c.solid.name, /shell \(extrapolated included\)$/); assert.match(c.solid.params.blocksCounted, /extrapolated ground included/); assert.match(text(c), /Includes extrapolated ground/);
  assert.equal(g.solid.volumeM3, h.solid.volumeM3); assert.ok(c.solid.volumeM3 > g.solid.volumeM3 && c.solid.params.extrapolatedCellsInRange > 0);
  const plain = { name: "imported", cells: [] };
  assert.deepEqual([blocksCounted(plain), countedTag(plain)], ["", ""]);
  const line = (unmeasured) => blockModelParamLines(writtenModel({ ...model, unmeasured })).find((l) => /^blocksInFile/.test(l)), n = model.cells.filter((q) => !q.unmeasured).length;
  assert.equal(line("grey"), `blocksInFile: all ${model.cells.length}, ${n} of them inside the sensitivity limit`);
  assert.equal(line("hide"), `blocksInFile: ${n} of ${model.cells.length}, inside the sensitivity limit; the extrapolated ones are left out`);
});

test("a file holds every block with its support, except Hidden", () => {
  const [{ model }] = make(survey(TWO)), seen = model.cells.filter((c) => !c.unmeasured).length;
  assert.deepEqual(["grey", "hide", "colour"].map((unmeasured) => writtenModel({ ...model, unmeasured }).cells.length), [model.cells.length, seen, model.cells.length]);
  const count = (m) => volumeElementFromModel(m).element.data.find((d) => d.name === "support").values.filter(Number.isFinite).length;
  assert.deepEqual([count(model), count({ ...model, unmeasured: "hide" })], [model.cells.length, seen]);
  const other = { name: "imported", cells: [{ value: 1, support: 0.1 }] };
  assert.equal(writtenModel(other), other); assert.equal(measuredModel(other), other); // any other model as it was
});

test("the legend has a swatch for the grey only where a grey block is drawn", () => {
  const [{ model }] = make(survey(TWO)), rows = (m) => legendGroupsToItems(voxelLegendGroups([m])).map((r) => r[0]);
  assert.ok(rows(model).includes("Extrapolated"));
  for (const unmeasured of ["hide", "colour"]) assert.ok(!rows({ ...model, unmeasured }).includes("Extrapolated"));
  assert.ok(!rows({ ...model, rangeMax: 101 }).includes("Extrapolated")); // none in the range
  const g = voxelLegendGroups([model])[0];
  assert.deepEqual(sectionModelLegend([], [{ name: "r", legend: g }]).at(-1).slice(1), [UNMEASURED_GREY]);
  const classes = { ...model, colorMode: "discrete", stops: [{ value: 100, color: "#ff0000" }, { value: 150, color: "#0000ff" }] };
  assert.deepEqual(voxelLegendGroups([classes])[0].items.at(-1), ["Extrapolated", UNMEASURED_GREY]);
});

test("a thick slice averages the measured blocks and is grey only where it crosses none", () => {
  const cells = [-5, -15].flatMap((z, k) => [5, 15].map((x) => ({ x, y: 5, z, dx: 10, dy: 10, dz: 10, value: k ? 100 : 10, ...(k || x > 10 ? { unmeasured: true } : {}) })));
  const im = sliceImage({ cells, lookup: buildVoxelLookup(cells), slab: { n: { x: 0, y: 1, z: 0 }, nc: -10, t: 20 }, origin: { x: 0, y: 0, z: 0 }, rgb: (v, c) => (c?.unmeasured ? [168, 168, 168] : [v, 0, 0]), greyed: true });
  const px = new Set(); for (let i = 0; i < im.rgba.length; i += 4) if (im.rgba[i + 3]) px.add([...im.rgba.slice(i, i + 3)].join());
  assert.deepEqual([...px].sort(), ["10,0,0", "168,168,168"]);
});

test("chargeability is measured where the readings that carry one are", () => {
  const [r, c] = make(survey(TWO, { ip: [TWO[0]] })).map((m) => m.model), by = (m, y) => m.cells.filter((q) => !q.unmeasured && Math.abs(q.y - y) < 60).length;
  assert.ok(by(r, 0) > 0 && by(r, 400) > 0 && by(c, 0) > 0);
  assert.equal(by(c, 400), 0);
  assert.ok(c.reach.share > r.reach.share);
});

test("how far the data reach: even, uneven and bent lines, one line, crossing lines, an array", () => {
  const even = reachOf(TWO);
  assert.deepEqual([even.lines, even.apart], [2, [400, 400]]);
  assert.ok(Math.abs(even.side - REACH) <= 20 && Math.abs(even.down - REACH) <= 20, JSON.stringify(even));
  assert.ok(even.share > 0.4);
  assert.deepEqual(reachOf([...TWO, [[0, 1000], [600, 1000]]]).apart, [400, 600]);
  const bent = [0, 400].map((y) => [[0, y], [300, y], [600, y + 200]]), b = reachOf(bent);
  assert.ok(Math.abs(b.side - REACH) <= 20 && b.apart[0] > 330 && b.apart[1] <= 400, JSON.stringify(b));
  assert.deepEqual([reachOf([TWO[0]]).apart, reachOf([TWO[0]]).lines], [null, 1]);
  assert.equal(reachOf([[[0, 200], [600, 200]], [[300, 0], [300, 400]]]).side, null);
  const s = survey(TWO); assert.equal(make(s, null)[0].model.reach.side, null); // no lines given: an array
  // two halves of one line are not two lines so far apart
  const block = block3d(s.result, s.request, ["resistivity"]);
  assert.equal(surveyReach(block, investigationDepth(block, 0.5), [[[0, 0], [100, 0], [200, 0]], [[400, 0], [500, 0], [600, 0]]]).side, null);
});

test("only a palette that holds a grey clashes with it", () => {
  const with_ = (name) => greyClash({ min: 1, max: 1000, colorMode: "continuous", stops: paletteColorsHex(name, 9).map((color, i) => ({ value: 10 ** (i * 0.375), color })) });
  const clash = Object.keys(PALETTES).filter(with_);
  assert.ok(clash.some((k) => /gr[ae]y/i.test(k)), clash.join());
  for (const { model } of make(survey(TWO))) assert.equal(greyClash(model), false, model.property);
  // Greyscale hides the grey ground and gives it back; a choice made in between, or Hidden before, stays
  const [{ model }] = make(survey(TWO)), v = model.stops.map((s) => s.value), stops = (name) => ({ stops: v.map((value, i) => ({ value, color: paletteColorsHex(name, v.length)[i] })) }), own = { stops: model.stops };
  const hidden = { ...model, ...greyAfter(model, stops(clash[0])) };
  assert.deepEqual([hidden.unmeasured, hidden.greyOff], ["hide", true]);
  const back = { ...hidden, ...greyAfter(hidden, own) };
  assert.deepEqual([back.unmeasured, back.greyOff], ["grey", undefined]);
  for (const unmeasured of ["hide", "colour"]) { const m = { ...model, unmeasured }; assert.equal({ ...m, ...greyAfter(m, stops(clash[0])) }.unmeasured, unmeasured); assert.equal({ ...m, ...greyAfter(m, own) }.unmeasured, unmeasured); }
  assert.deepEqual(greyAfter({ cells: [] }, own), own);
  assert.ok(clash.length <= 2, clash.join());
});
