// TASKS.csv #4107 / #4108 — the 3D Modelling runs that need no Python (Grade shell, Alteration halo, Vein) driven through the real run code
// (modules/viewer/modellingRuns.js, what the panes' Build buttons call) with a stand-in for the viewer's context, on synthetic holes. #4107: each
// run must ADD its surfaces (a run that finishes and adds nothing is how the Faults pane's Build failed from v0.2.9 to v0.2.15, #4103, with every
// unit test green). #4108: what it adds must be right: the shell and the halo hold the samples they were built from, the vein has the dip and the
// true thickness built into the data. Synthetic data only (made-up hole ids).
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import * as THREE from "three";
import { desurveyHole } from "../src/lib/desurvey.js";
import { buildMeshQuery, isPointInsideMesh } from "../src/lib/meshQuery.js";
import { veinResult, veinParts, veinMissM } from "../src/lib/paneSteps.js";
import { provenanceLines } from "../src/lib/meshExport.js"; import { paramRows } from "../src/lib/paramRows.js";

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, "..");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-runs4107-")), out = path.join(dir, "runs.mjs");
process.on("exit", () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
fs.writeFileSync(out, buildSync({ entryPoints: [path.join(root, "src/modules/viewer/modellingRuns.js")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react", "react-dom", "three"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty" }, logLevel: "error" }).outputFiles[0].text);
const { createModellingRuns } = await import(pathToFileURL(out).href);

// 16 vertical holes 50 m apart, 120 m deep, 2 m samples. Cu: 2 % from 40 to 80 m in the four holes of a 50 m square, 0.05 % elsewhere;
// alteration SER over 30-90 m in the same four holes, CHL elsewhere; a 1.5 m vein QV deepening 0.1 m per metre east (dip atan 0.1 = 5.71 degrees)
const BOX = (x, y) => x >= 1050 && x <= 1100 && y >= 2050 && y <= 2100, TOP = 500;
const collars = [], survey = [], assays = [], alt = [], vein = [];
for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
  const id = `DH-${i}${j}`, x = 1000 + i * 50, y = 2000 + j * 50;
  collars.push({ hole_id: id, x, y, z: TOP, azimuth: 0, dip: 90, length: 120 });
  survey.push({ hole_id: id, depth: 0, azimuth: 0, dip: 90 }, { hole_id: id, depth: 120, azimuth: 0, dip: 90 });
  for (let d = 0; d < 120; d += 2) assays.push({ hole_id: id, from: d, to: d + 2, values: { Cu: BOX(x, y) && d >= 40 && d < 80 ? 2 : 0.05 } });
  alt.push({ hole_id: id, from: 0, to: 30, value: "CHL" }, { hole_id: id, from: 30, to: 90, value: BOX(x, y) ? "SER" : "CHL" }, { hole_id: id, from: 90, to: 120, value: "CHL" });
  const top = 60 + 0.1 * (x - 1000); vein.push({ hole_id: id, from: top, to: top + 1.5, value: "QV" });
}
// the traces the 3D view builds (drillholeScene.js): scene frame x east, y up, z = -north (origin at 0), and the world coordinates beside them
const traceOf = (c, sv = survey) => {
  const raw = desurveyHole(c, sv.filter((s) => s.hole_id === c.hole_id), "minimumCurvature");
  return { hole_id: c.hole_id, pts: raw.map((p) => ({ md: p.md, x: p.x, y: p.z, z: -p.y })), wx: raw.map((p) => p.x), wy: raw.map((p) => p.y), wz: raw.map((p) => p.z) };
};
const traces = collars.map((c) => traceOf(c));

// the viewer's context: the data and the settings these runs read (the app's own defaults), recorders for what they add; any other setter is a no-op
function harness(over = {}) {
  const got = { notices: [], surfaces: [], meshes: [], voxels: [] };
  const base = {
    collars, survey, assays, assayElements: [{ symbol: "Cu", unit: "%" }], layers: { litho: [], alt, vein }, customLayers: [], explicitSurfaces: [], domains: [], lithoGroups: [], modellingCodes: null,
    tracesRef: { current: traces }, excludedIntercepts: [], interceptInActiveSet: () => true, fitBox: () => {}, desurveyMethod: "minimumCurvature",
    setNotices: (f) => { got.notices = typeof f === "function" ? f(got.notices) : f; },
    setImplicitSurfaces: (f) => { got.surfaces = typeof f === "function" ? f(got.surfaces) : f; },
    addVoxelModel: (m) => { got.voxels.push(m); return `v${got.voxels.length}`; },
    implicitGroupRef: { current: { add: (m) => { got.meshes.push(m); }, remove: () => {}, children: [] } }, implicitMeshesRef: { current: [] },
    apiToScene: (v) => ({ x: v[0], y: v[2], z: -v[1] }), sceneToApi: (p) => ({ x: p.x, y: -p.z, z: p.y }), originRef: { current: { x: 0, y: 0, z: 0 } },
    trendWarp: () => ({ enabled: false }), isSameProject: () => true, getProjectToken: () => 1, modelArea: "all", visibleHoles: Object.fromEntries(collars.map((c) => [c.hole_id, true])),
    numericSymbol: "Cu", numericCutoff: 1, numericCellSize: 10, numericSearchRadius: 80, numericFlatReach: "", numericCellHeight: "", numericMethod: "idw2", numericCloseShell: false,
    numericMinHoles: 2, numericIncludeQAQC: false, numericPadding: 25, numericUseComposites: true, numericCompositeLength: 2, numericMinCoverage: 0.5, numericMaxBlocks: 200000,
    alterationCellSize: 10, alterationSearchRadius: 60, veinDip: "", veinDipDir: "", veinCellSize: 0, veinSearchRadius: 0, ...over,
  };
  const ctx = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^set[A-Z]/.test(k) ? () => {} : typeof k === "string" && /Ref$/.test(k) ? { current: null } : undefined), has: () => true });
  return { got, runs: createModellingRuns(ctx, { current: {} }) };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function drive(h, call) {
  const n0 = h.got.surfaces.length, m0 = h.got.meshes.length, k0 = h.got.notices.length;
  call();
  for (let i = 0; i < 120 && h.got.surfaces.length === n0 && !h.got.notices.slice(k0).some((q) => /failed/i.test(String(q.text || q.message || q))); i++) await wait(100);
  await wait(200);
  const failed = h.got.notices.slice(k0).map((q) => String(q.text || q.message || q)).filter((t) => /failed/i.test(t));
  return { surfaces: h.got.surfaces.slice(n0), meshes: h.got.meshes.slice(m0), failed };
}
// a scene mesh -> a query in world coordinates
const worldQuery = (mesh) => {
  const p = mesh.geometry.attributes.position.array, w = new Float64Array(p.length);
  for (let i = 0; i < p.length; i += 3) { w[i] = p[i]; w[i + 1] = -p[i + 2]; w[i + 2] = p[i + 1]; }
  return buildMeshQuery(w, mesh.geometry.index.array);
};
const at = (c, d) => ({ x: c.x, y: c.y, z: TOP - d });

const h = harness();
const shell = await drive(h, () => h.runs.runNumericModel({}));
const halo = await drive(h, () => h.runs.runAlterationModel("SER", {}, null));
const veinRun = await drive(h, () => h.runs.runVeinModel("QV"));

test("#4107 the Grade shell, Alteration halo and Vein runs each add their surfaces, with geometry, and report no failure", () => {
  for (const [name, r, types] of [["Grade shell", shell, ["mineralization_envelope"]], ["Alteration halo", halo, ["alteration_envelope"]], ["Vein", veinRun, ["vein_footwall", "vein_hangingwall", "vein_solid"]]]) {
    assert.deepEqual(r.failed, [], `${name}: ${r.failed.join(" | ")}`);
    assert.deepEqual(r.surfaces.map((s) => s.type).sort(), [...types].sort(), `${name} added ${JSON.stringify(r.surfaces.map((s) => s.type))}`);
    assert.ok(r.surfaces.every((s) => s.vertexCount > 0 && s.faceCount > 0), `${name}: an empty surface`);
    assert.equal(r.meshes.length, types.length, `${name}: ${r.meshes.length} mesh(es) put in the 3D view`);
  }
});

test("#4108 the grade shell holds the samples at or above its cut-off and leaves the low holes out", () => {
  const q = worldQuery(shell.meshes[0]);
  const rich = assays.filter((r) => r.values.Cu >= 1), low = assays.filter((r) => r.values.Cu < 1 && (r.from + r.to) / 2 > 45 && (r.from + r.to) / 2 < 75);
  const inside = (r) => isPointInsideMesh(q, at(collars.find((c) => c.hole_id === r.hole_id), (r.from + r.to) / 2));
  const share = rich.filter(inside).length / rich.length, lowIn = low.filter(inside).length / low.length;
  assert.ok(share >= 0.8, `${(share * 100).toFixed(0)} % of the ${rich.length} samples at or above 1 % inside the shell`);
  assert.ok(lowIn < 0.1, `${(lowIn * 100).toFixed(0)} % of the low samples beside the body inside the shell`);
});

test("#4108 the alteration halo holds every SER interval and none of the holes logged CHL only", () => {
  const q = worldQuery(halo.meshes[0]);
  const ser = alt.filter((r) => r.value === "SER"), chl = alt.filter((r) => r.value === "CHL" && r.from === 30);
  const mids = (r) => [r.from + 5, (r.from + r.to) / 2, r.to - 5].map((d) => at(collars.find((c) => c.hole_id === r.hole_id), d));
  assert.ok(ser.every((r) => mids(r).every((p) => isPointInsideMesh(q, p))), "a SER interval outside its halo");
  assert.ok(chl.every((r) => mids(r).every((p) => !isPointInsideMesh(q, p))), "a CHL-only hole inside the SER halo");
});

// TASKS.csv #5616 — through the run itself: it rebuilds the vein flat with the Search given, which lost the usual rule's figure (found in the app)
test("#5616 a long vein's record has the Search used and the usual rule's figure; a short one and a typed Search have none", async () => {
  const cs = Array.from({ length: 183 }, (_, k) => ({ hole_id: `LV-${k}`, x: 1000 + Math.floor(k / 3) * 50, y: 2000 + (k % 3) * 50, z: TOP, azimuth: 0, dip: 90, length: 100 }));
  const over = { collars: cs, survey: [], layers: { litho: [], alt: [], vein: cs.map((c, k) => ({ hole_id: c.hole_id, from: 60 + (k % 4) * 0.2, to: 62 + (k % 4) * 0.2, value: "LV" })) }, tracesRef: { current: cs.map((c) => traceOf(c, [])) }, veinCellSize: 0 };
  const solid = async (o) => { const x = harness(o); return (await drive(x, () => x.runs.runVeinModel("LV"))).surfaces.find((q) => q.type === "vein_solid").params; };
  const auto = await solid(over); assert.ok(Math.abs(auto.searchRadiusM - 150) < 0.5, String(auto.searchRadiusM)); assert.equal(auto.searchUsualM, 75);
  assert.equal((await solid({ ...over, veinSearchRadius: 150 })).searchUsualM, undefined);
  assert.equal(veinRun.surfaces.find((q) => q.type === "vein_solid").params.searchUsualM, undefined);
});
// TASKS.csv #5649 — through the run itself: rows over the same metres are one intercept, another vein over the same metres is not, the log stays as it is
test("#5649 a vein logged in overlapping rows builds the solid of one row a hole", async () => {
  const vein2 = vein.flatMap((r, k) => [r, ...(k % 3 ? [] : [{ ...r, to: r.from + 0.9 }]), ...(k % 4 ? [] : [{ ...r }]), { ...r, from: r.from - 2, to: r.from + 4, value: "CARB" }]), before = structuredClone(vein2);
  const x = harness({ layers: { litho: [], alt, vein: vein2 } }), made = await drive(x, () => x.runs.runVeinModel("QV")), of = (q) => q.surfaces.find((s) => s.type === "vein_solid").params;
  for (const k of ["intercepts", "trueThicknessMeanM", "dip", "dipDir", "searchRadiusM", "cellSizeM", "volumeBetweenHolesM3", "volumePastHolesM3"]) assert.equal(of(made)[k], of(veinRun)[k], k);
  assert.equal(of(made).intercepts, 16); assert.deepEqual(vein2, before);
  assert.ok(x.got.notices.some((n) => /10 touching or overlapping row\(s\) merged/.test(String(n.text || n.message || n))), JSON.stringify(x.got.notices.map((n) => n.text || n)));
});
test("#4108 the vein has the dip and the true thickness built into the data", () => {
  const p = veinRun.surfaces.find((s) => s.type === "vein_solid").params;
  const dip = (Math.atan(0.1) * 180) / Math.PI;
  assert.ok(Math.abs(p.dip - dip) < 0.05, `dip ${p.dip} (built ${dip.toFixed(2)})`);
  assert.equal(p.dipDir, 90); // deepening to the east
  assert.ok(Math.abs(p.trueThicknessMeanM - 1.5 * Math.cos(Math.atan(0.1))) < 0.005, `true thickness ${p.trueThicknessMeanM}`);
  assert.equal(p.intercepts, 16);
});

// TASKS.csv #5585 / #5586 — the same vein with three more holes: one in the middle and one 40 m past the edge, both logged as andesite through it, and one with no log
const more = [["BAR-IN", 1075, 2075], ["BAR-OUT", 1190, 2075], ["NOLOG", 1025, 2075]].map(([hole_id, x, y]) => ({ hole_id, x, y, z: TOP, azimuth: 0, dip: 90, length: 120 }));
const moreSurvey = more.map((c) => ({ hole_id: c.hole_id, depth: 0, azimuth: 0, dip: 90 }));
const withMore = (veinRows) => harness({ collars: [...collars, ...more], survey: [...survey, ...moreSurvey], layers: { litho: ["BAR-IN", "BAR-OUT"].map((hole_id) => ({ hole_id, from: 0, to: 120, value: "AND" })), alt, vein: veinRows },
  tracesRef: { current: [...traces, ...more.map((c) => traceOf(c, moreSurvey))] } });
const says = (x, re) => x.got.notices.filter((q) => re.test(q.text || ""));

test("#5585 the run says how much of the solid lies between the holes, and names the holes that logged no vein in it", async () => {
  const x = withMore(vein), r = await drive(x, () => x.runs.runVeinModel("QV")), s = r.surfaces.find((q) => q.type === "vein_solid"), p = s.params;
  const between = 150 * 150 * 1.5; // the drilled square, in plan, times the thickness down the hole
  assert.ok(Math.abs(p.volumeBetweenHolesM3 - between) < 0.001 * between, `${p.volumeBetweenHolesM3} against ${between}`);
  assert.ok(p.volumePastHolesM3 > 2 * between, String(p.volumePastHolesM3));
  assert.deepEqual(p.barrenHoles, ["BAR-IN", "BAR-OUT"]);
  assert.equal(says(x, /Solid [\d,]+ m³: [\d,]+ between the holes, [\d,]+ past them/).length, 1);
  assert.deepEqual(says(x, /passes through 2 hole\(s\) that logged no vein there/).map((n) => n.more), ["BAR-IN, BAR-OUT"]);
  assert.equal(says(x, /walls miss the logged vein/).length, 0); assert.equal(veinMissM(p), null);
  const v = veinResult(r.surfaces); assert.deepEqual([v.parts.between, v.barren.length, v.missM], [p.volumeBetweenHolesM3, 2, null]);
  assert.equal(paramRows(p).find((q) => q.key === "barrenHoles").text, "BAR-IN, BAR-OUT"); // the card's Parameters used
  // the project keeps them; an edited or cut solid no longer shows the split
  const kept = JSON.parse(JSON.stringify(p)), total = p.volumeBetweenHolesM3 + p.volumePastHolesM3;
  assert.deepEqual(veinParts(kept, total), v.parts);
  for (const [q, vol] of [[kept, total * 0.9], [{ ...kept, manuallyEdited: true }, total], [{ ...kept, truncatedBy: [{ cutter: "F1" }] }, null], [{}, 5]]) assert.equal(veinParts(q, vol), null);
  const head = provenanceLines("QV", kept, { volumeM3: total }).join("\n");
  assert.match(head, /Volume as built: \d+ m3 between the holes \(inside the outline of the intercepts\), \d+ m3 past them\n/); assert.match(head, /logged none there: 2 \(BAR-IN, BAR-OUT\)/);
  assert.doesNotMatch(head, /Other parameters:.*(barrenHoles|HolesM3)/); assert.match(provenanceLines("QV", kept, { volumeM3: total / 2 }).join("\n"), /changed since/);
});

test("#5586 a vein offset 28 m by a fault: the walls miss it by more than its thickness, and the run says so", async () => {
  const cut = vein.map((r) => ({ ...r, ...(Number(r.hole_id[3]) > 1 ? { from: r.from + 28, to: r.to + 28 } : {}) })), x = withMore(cut), r = await drive(x, () => x.runs.runVeinModel("QV")), p = r.surfaces.at(-1).params;
  assert.ok(p.contactResidualRmsM > 3 * p.trueThicknessMeanM, `${p.contactResidualRmsM} m for a ${p.trueThicknessMeanM} m vein`);
  const [n] = says(x, /its walls miss the logged vein by [\d.]+ m, more than its thickness/); assert.equal(n?.level, "error");
  assert.equal(veinResult(r.surfaces).missM, p.contactResidualRmsM);
  assert.match(provenanceLines("QV", p).join("\n"), /WARNING: the walls miss the logged contacts/);
});

test("#5585 holes in two groups the Search does not join: no split anywhere, the groups and the Search that joins them instead", async () => {
  const rows = vein.filter((r) => /^DH-[03]/.test(r.hole_id)); // the first and the last row of holes, 150 m apart east
  const x = harness({ layers: { litho: [], alt, vein: rows }, veinSearchRadius: 60 }), r = await drive(x, () => x.runs.runVeinModel("QV")), p = r.surfaces.find((q) => q.type === "vein_solid").params;
  const want = Math.ceil(Math.hypot(150 / Math.cos(Math.atan(0.1)), 50) / 2); // it covers the ground from row to row, not only half the gap
  assert.deepEqual([p.holeGroups, p.joinSearchM, p.volumeBetweenHolesM3, p.volumePastHolesM3], [2, want, undefined, undefined]);
  assert.equal(says(x, new RegExp(`Solid [\\d,]+ m³, on 2 hole groups farther apart than Search: ${want} m joins them`)).length, 1); assert.equal(says(x, /between the holes, /).length, 0);
  assert.deepEqual(veinResult(r.surfaces).parts, { groups: 2, joinM: want }); assert.equal(veinParts({ ...p, manuallyEdited: true }), null);
  const head = provenanceLines("QV", p, { volumeM3: 1 }).join("\n");
  assert.match(head, new RegExp(`Holes in 2 groups farther apart than the search reaches.* a search of ${want} m joins them`)); assert.doesNotMatch(head, /Volume as built|Other parameters:.*(holeGroups|joinSearchM)/);
  const y = harness({ layers: { litho: [], alt, vein: rows }, veinSearchRadius: want }), q = (await drive(y, () => y.runs.runVeinModel("QV"))).surfaces.find((z) => z.type === "vein_solid").params;
  assert.equal(q.holeGroups, undefined); assert.ok(q.volumeBetweenHolesM3 > 0);
});

// TASKS.csv #5586 — the same vein 12 m deeper east of x = 1075, with a vertical fault built there: through the run itself, which reads the built
// faults. One sheet misses it by metres; with the fault each side is its own sheet, on its picks and ending on the fault.
const stepped = vein.map((r) => (collars.find((c) => c.hole_id === r.hole_id).x > 1075 ? { ...r, from: r.from + 12, to: r.to + 12 } : r));
const faultMesh = (x, y0 = 1850, y1 = 2300) => { // scene frame: x east, y up, z = -north
  const g = new THREE.BufferGeometry(), at = (y, z) => [x, z, -y];
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([...at(y0, 300), ...at(y1, 300), ...at(y1, 520), ...at(y0, 520)]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return new THREE.Mesh(g);
};
async function veinWith(surfaces, meshes) {
  const x = harness({ layers: { litho: [], alt, vein: stepped }, implicitSurfacesRef: { current: surfaces }, implicitMeshesRef: { current: { ...meshes } } });
  const r = await drive(x, () => x.runs.runVeinModel("QV"));
  for (let i = 0, n = -1; i < 40 && n !== x.got.surfaces.length; i++) { n = x.got.surfaces.length; await wait(300); } // each sheet lands in turn
  return { x, made: x.got.surfaces, meshes: x.got.meshes, failed: r.failed };
}
const solidsOf = (r) => r.made.filter((s) => s.type === "vein_solid");
const shapeOf = (r) => r.meshes.map((m) => Array.from(m.geometry.attributes.position.array));

test("#5586 a built fault through the vein: a sheet on each side, on its picks, ended on the fault, the volume parts those of the cut solid", async () => {
  const F = { id: "F1", type: "fault", name: "Fault: Fault 1" }; // the Faults pane's surface name
  const without = await veinWith([], {}), cut = await veinWith([F], { F1: faultMesh(1075) });
  assert.deepEqual([...without.failed, ...cut.failed], []);
  assert.equal(solidsOf(without).length, 1);
  assert.ok(solidsOf(without)[0].params.contactResidualRmsM > 1.5, "one sheet misses the stepped vein by more than its thickness");
  const solids = solidsOf(cut);
  assert.deepEqual(solids.map((s) => s.name), ["Vein: QV · sheet 1 — solid", "Vein: QV · sheet 2 — solid"]);
  assert.equal(cut.made.length, 6);
  assert.deepEqual([...solids.map((s) => s.params.endedOnFaults), veinResult(cut.made).faults], [["Fault 1"], ["Fault 1"], ["Fault 1"]]); // the pane's "Ended on fault" row
  assert.equal(solidsOf(without)[0].params.endedOnFaults, undefined);
  assert.match(provenanceLines("QV", solids[0].params).join("\n"), /^Ended on the built fault\(s\): Fault 1$/m);
  assert.doesNotMatch(provenanceLines("QV", solids[0].params).join("\n"), /endedOnFaults/);
  assert.deepEqual(paramRows(solids[0].params).find((q) => q.key === "endedOnFaults"), { key: "endedOnFaults", label: "Ended on fault", text: "Fault 1" }); // the card's list
  assert.equal(paramRows({ endedOnFaults: ["A", "B"] })[0].label, "Ended on faults");
  for (const s of solids) {
    assert.equal(s.params.intercepts, 8);
    assert.ok(s.params.contactResidualRmsM < 0.1, `${s.params.contactResidualRmsM} m off its picks`);
    assert.ok(Math.abs(s.params.dip - 5.7) < 0.5, `dip ${s.params.dip}`);
  }
  assert.equal(says(cut.x, /2 flat sheets/).length, 1);
  assert.equal(says(cut.x, /walls miss the logged vein/).length, 0);
  // every wall stays on one side of x = 1075 and reaches it
  const reach = cut.meshes.map((m) => { const p = m.geometry.attributes.position.array, xs = []; for (let i = 0; i < p.length; i += 3) xs.push(p[i]); return [Math.min(...xs), Math.max(...xs)]; });
  for (const [lo, hi] of reach) assert.ok((hi <= 1075.01 && hi > 1074.9) || (lo >= 1074.99 && lo < 1075.1), `${lo} to ${hi}`);
  // between + past on each card is the volume of that card's solid
  const volume = (m) => { const p = m.geometry.attributes.position.array, ix = m.geometry.index.array; let v = 0; for (let t = 0; t < ix.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => { const i = ix[t + k] * 3; return new THREE.Vector3(p[i] - 1075, p[i + 1] - 430, p[i + 2] + 2075); }); v += a.dot(b.cross(c)) / 6; } return v; };
  const meshSolids = cut.meshes.filter((m) => /solid/.test(m.userData.tip));
  solids.forEach((s, k) => { const v = volume(meshSolids[k]); assert.ok(Math.abs(s.params.volumeBetweenHolesM3 + s.params.volumePastHolesM3 - v) < 0.01 * v, `${s.params.volumeBetweenHolesM3} + ${s.params.volumePastHolesM3} against ${v}`); });
});

test("#5586 a fault that does not reach the holes, a superseded one and a surface that is not a fault leave the vein as it was", async () => {
  const without = await veinWith([], {});
  const far = await veinWith([{ id: "F1", type: "fault", name: "far" }], { F1: faultMesh(1075, 2400, 2600) });
  const old = await veinWith([{ id: "F1", type: "fault", name: "old" }, { id: "F2", type: "fault", name: "new", supersedes: "F1" }], { F1: faultMesh(1075), F2: faultMesh(1400) });
  const contact = await veinWith([{ id: "S1", type: "stratigraphic_contact", name: "contact" }], { S1: faultMesh(1075) });
  for (const r of [far, old, contact]) {
    assert.deepEqual(r.failed, []);
    assert.equal(solidsOf(r).length, 1);
    assert.deepEqual(shapeOf(r), shapeOf(without));
  }
});

// the side past x = 1125 has one line of four holes, which cannot fix an attitude of its own: it takes the other side's
test("#5586 a side of the fault with one line of holes takes the larger side's attitude, and is on its picks", async () => {
  const one = vein.map((r) => (collars.find((c) => c.hole_id === r.hole_id).x > 1125 ? { ...r, from: r.from + 12, to: r.to + 12 } : r));
  const x = harness({ layers: { litho: [], alt, vein: one }, implicitSurfacesRef: { current: [{ id: "F1", type: "fault", name: "Fault 1" }] }, implicitMeshesRef: { current: { F1: faultMesh(1125) } } });
  const r = await drive(x, () => x.runs.runVeinModel("QV"));
  for (let i = 0, n = -1; i < 40 && n !== x.got.surfaces.length; i++) { n = x.got.surfaces.length; await wait(300); }
  assert.deepEqual(r.failed, []);
  const solids = x.got.surfaces.filter((s) => s.type === "vein_solid");
  assert.deepEqual(solids.map((s) => s.params.intercepts), [12, 4]);
  assert.equal(solids[1].params.dip, solids[0].params.dip);
  assert.ok(solids.every((s) => s.params.contactResidualRmsM < 0.1), String(solids.map((s) => s.params.contactResidualRmsM)));
});

// TASKS.csv #5985 — through the run itself: 25 vertical holes on 50 m, each cutting two flat 10 m sheets under one code (Codex's geology review)
const TWO = Array.from({ length: 25 }, (_, k) => ({ hole_id: `TV-${String(k).padStart(2, "0")}`, x: 1000 + (k % 5) * 50, y: 2000 + Math.floor(k / 5) * 50, z: TOP, azimuth: 0, dip: 90, length: 150 }));
const twoRows = (apart, t = 10) => TWO.flatMap((c) => [-1, 1].map((k) => ({ hole_id: c.hole_id, from: 75 + (k * apart) / 2 - t / 2, to: 75 + (k * apart) / 2 + t / 2, value: "TV" })));
const twoRun = async (rows, litho = [], code = "TV", over = {}) => { const x = harness({ ...over, collars: TWO, survey: [], layers: { litho, alt: [], vein: rows }, tracesRef: { current: TWO.map((c) => traceOf(c, [])) } }), r = await drive(x, () => x.runs.runVeinModel(code)); return { x, r, solids: r.surfaces.filter((s) => s.type === "vein_solid"), mesh: (s) => r.meshes[r.surfaces.indexOf(s)] }; };
const heights = (m) => { const p = m.geometry.attributes.position.array, y = []; for (let i = 1; i < p.length; i += 3) y.push(p[i]); return [Math.min(...y), Math.max(...y)]; };

test("#5985 two sheets cut by the same holes are two solids where they were logged, none of either in the rock between, whatever the order of the rows", async () => {
  for (const apart of [15, 20, 39, 41, 60]) for (const rows of [twoRows(apart), twoRows(apart).reverse()]) {
    const { x, solids, mesh } = await twoRun(rows); assert.equal(solids.length, 2, `${apart} m apart`);
    assert.deepEqual(solids.map((s) => heights(mesh(s)).map(Math.round)).sort((a, b) => a[0] - b[0]), [1, -1].map((k) => [TOP - 80 - (k * apart) / 2, TOP - 70 - (k * apart) / 2].map(Math.round)));
    const between = solids.reduce((s, q) => s + q.params.volumeBetweenHolesM3, 0); assert.ok(Math.abs(between - 800000) < 800, String(between));
    assert.ok(solids.every((s) => s.params.intercepts === 25 && s.params.contactResidualRmsM < 0.01 && !s.params.holesCutTwice));
    assert.deepEqual(solids.map((s) => s.params.sheetOf), [[1, 2], [2, 2]]); assert.deepEqual(veinResult(solids).sheetOf, [2, 2]); // the pane's figures are one sheet's, and its title says which
    assert.doesNotMatch(provenanceLines("TV", solids[1].params, {}).join("\n"), /sheetOf/);
    assert.equal(says(x, /most holes cut it more than once with other rock between: 2 sheets/).length, 1); assert.equal(says(x, /one sheet, but/).length, 0);
  }
});

test("#5985 too few holes with other rock between: one vein, and the run, the record and the export say which holes it goes through twice; a stretch not logged is not said", async () => {
  const { x, solids } = await twoRun(twoRows(20).filter((r) => r.from < 70 || Number(r.hole_id.slice(3)) < 5)); assert.equal(solids.length, 1); const p = solids[0].params; assert.equal(p.sheetOf, undefined); assert.equal(p.wasteBandHoles, undefined);
  assert.equal(p.holesCutTwice.length, 5); const said = says(x, /"Vein: TV": one sheet, but 5 of 25 hole\(s\) cut it twice with other rock between\./); assert.equal(said.length, 1); assert.match(said[0].more, /TV-00, TV-01/);
  assert.match(provenanceLines("TV", p, {}).join("\n"), /Holes that cut the vein twice with other rock between, where this is one sheet: 5 \(TV-00/); assert.ok(paramRows(p).some((q) => q.key === "holesCutTwice"));
  assert.equal(veinResult([{ params: p }])?.twice.length, 5);
  const gap = (value) => TWO.map((c) => ({ hole_id: c.hole_id, from: 70, to: 80, value })), rest = TWO.flatMap((c) => [[0, 60], [90, 150]].map(([from, to]) => ({ hole_id: c.hole_id, from, to, value: "AND" })));
  for (const [litho, n] of [[[...rest, ...gap("AND")], 2], [[...rest, ...gap("Not logged")], 1], [rest, 1]]) { const r = await twoRun(twoRows(20), litho); assert.equal(r.solids.length, n); assert.equal(says(r.x, /one sheet, but/).length, 0); }
});

test("#6054 a waste band in every hole: the solid holds the vein and the waste, and the run, the result, the record and the export say how much", async () => {
  const { x, solids, mesh } = await twoRun(twoRows(12)); assert.equal(solids.length, 1); const p = solids[0].params;
  assert.deepEqual(heights(mesh(solids[0])).map(Math.round), [TOP - 86, TOP - 64]); assert.ok(p.volumeBetweenHolesM3 > 879000, String(p.volumeBetweenHolesM3)); // 200 x 200 x 22 m between the holes: it was islands round them, 0
  assert.ok(Math.abs(p.wasteInsideM3 / (p.volumeBetweenHolesM3 + p.volumePastHolesM3) - 2 / 22) < 0.001); assert.equal(p.wasteBandHoles.length, 25); assert.equal(p.intercepts, 25); assert.equal(p.holesCutTwice, undefined);
  const said = says(x, /"Vein: TV": [\d,.]+ m³ of waste inside: thin bands in 25 hole\(s\)\./); assert.equal(said.length, 1); assert.match(said[0].more, /TV-00, TV-01/); assert.equal(says(x, /one sheet, but/).length, 0);
  assert.match(provenanceLines("TV", p, {}).join("\n"), /Waste inside the volume as built: \d+ m3, thin bands not logged as vein in 25 hole\(s\) \(TV-00/); assert.ok(["wasteInsideM3", "wasteBandHoles"].every((k) => paramRows(p).some((q) => q.key === k)));
  assert.deepEqual(veinResult([{ params: p }]).waste, { m3: p.wasteInsideM3, holes: p.wasteBandHoles }); assert.equal(veinResult([{ params: { ...p, manuallyEdited: true } }]).waste, null);
});

test("#6054 with a typed dip, and on both sides of a fault, a waste band is joined the same way", async () => {
  const typed = await twoRun(twoRows(12), [], "TV", { veinDip: 0, veinDipDir: 90 }); assert.equal(typed.solids.length, 1); assert.equal(typed.solids[0].params.wasteBandHoles.length, 25); assert.ok(typed.solids[0].params.volumeBetweenHolesM3 > 879000);
  const { x } = await twoRun(twoRows(12), [], "TV", { implicitSurfacesRef: { current: [{ id: "F1", type: "fault", name: "Fault 1" }] }, implicitMeshesRef: { current: { F1: faultMesh(1075) } } });
  for (let i = 0, n = -1; i < 40 && n !== x.got.surfaces.length; i++) { n = x.got.surfaces.length; await wait(300); }
  const made = x.got.surfaces.filter((s) => s.type === "vein_solid"); assert.equal(made.length, 2); assert.deepEqual(made.map((s) => s.params.wasteBandHoles.length).sort((a, b) => a - b), [10, 15]);
  for (const { params: p } of made) assert.ok(Math.abs(p.wasteInsideM3 / (p.volumeBetweenHolesM3 + p.volumePastHolesM3) - 2 / 22) < 0.001);
});

test("#6054 two veins that fold together are two curved solids, and both notices are given", async () => {
  const bend = (r) => { const d = 20 * Math.cos((((Number(r.hole_id.slice(3)) % 5) * 50 - 100) / 100) * Math.PI); return { ...r, from: r.from - d, to: r.to - d }; };
  const { x, solids } = await twoRun(twoRows(20).map(bend)); assert.equal(solids.length, 2); assert.ok(solids.every((s) => s.params.shape === "curved" && s.params.volumeBetweenHolesM3 > 350000), JSON.stringify(solids.map((s) => s.params.volumeBetweenHolesM3)));
  assert.equal(says(x, /other rock between: 2 sheets/).length, 1); assert.equal(says(x, /reads as folded/).length, 2);
});

test("#5985 a dyke logged in the lithology goes the same way: two sheets with other rock between, one where the stretch between is not logged", async () => {
  const log = (between) => TWO.flatMap((c) => [[0, 60, "AND"], [60, 70, "DIAB"], [70, 80, between], [80, 90, "DIAB"], [90, 150, "AND"]].filter((r) => r[2]).map(([from, to, value]) => ({ hole_id: c.hole_id, from, to, value })));
  for (const [between, n] of [["AND", 2], ["Not logged", 1], [null, 1]]) assert.equal((await twoRun([], log(between), "litho:DIAB")).solids.length, n, String(between));
});

// TASKS.csv #6011 — each side of a fault takes only the core at its own intercepts. 16 vertical holes on 50 m; west of the fault the vein dips `west` east, east of it
// 10°. The mean of all the core was held against each side's plane, so a side with no core of its own was turned to the dip measured across the fault.
const DIPS = { west: 65, east: 10 }, tan = (d) => Math.tan((d * Math.PI) / 180);
const SIDED = []; for (const x of [1000, 1050, 1100, 1150]) for (let j = 0; j < 4; j++) SIDED.push({ hole_id: `CS-${x}-${j}`, x, y: 2000 + j * 50, z: TOP, azimuth: 0, dip: 90, length: 300 });
const topOf = (c) => (c.x < 1075 ? 40 + tan(DIPS.west) * (c.x - 1000) : 90 + tan(DIPS.east) * (c.x - 1100));
const coreAt = (holes, dip, n = 1) => holes.flatMap((id) => { const c = SIDED.find((q) => q.hole_id === id); return Array.from({ length: n }, (_, k) => ({ hole_id: id, depth: topOf(c) + 0.3 + k * 0.4, value: "Vein", dip: dip + (k % 2) * 0.5, azimuth: 90 })); });
async function sided({ drop = [], structure = [], faults = [1075], over = {}, top = topOf, again = () => false } = {}) { // again: the holes that cut it a second time, 40 m deeper
  const cs = SIDED.filter((c) => !drop.includes(c.hole_id)), ids = faults.map((_, k) => `F${k}`);
  const x = harness({ collars: cs, survey: [], layers: { litho: [], alt: [], structure, vein: cs.flatMap((c) => (again(c) ? [0, 40] : [0]).map((d) => ({ hole_id: c.hole_id, from: top(c) + d, to: top(c) + d + 1.5, value: "Vein A" }))) }, tracesRef: { current: cs.map((c) => traceOf(c, [])) },
    implicitSurfacesRef: { current: ids.map((id, k) => ({ id, type: "fault", name: `Fault: F${k}` })) }, implicitMeshesRef: { current: Object.fromEntries(ids.map((id, k) => [id, faultMesh(faults[k])])) }, ...over });
  const r = await drive(x, () => x.runs.runVeinModel("Vein A"));
  for (let i = 0, n = -1; i < 40 && n !== x.got.surfaces.length; i++) { n = x.got.surfaces.length; await wait(300); }
  assert.deepEqual(r.failed, []);
  return { x, sheets: x.got.surfaces.filter((s) => s.type === "vein_solid").map((s) => ({ name: s.name, holes: s.params.intercepts, dip: Math.round(s.params.dip * 10) / 10, from: s.params.attitudeSource, core: s.params.coreHoles, over: s.params.coreOverride?.measurements })) };
}
const FIT = "fitted to intercept midpoints", W = ["CS-1000-0", "CS-1050-1"], E = ["CS-1100-0", "CS-1150-1"];
const bySide = (r) => Object.fromEntries(r.sheets.map((s) => [s.dip > 30 ? "steep" : "flat", s]));

test("#6011 core on one side of a fault leaves the other side on its own plane, whichever side comes first", async () => {
  for (const drop of [["CS-1150-3"], ["CS-1000-3"]]) { // the larger side is made first: the west one, then the east one
    const r = await sided({ drop, structure: coreAt(W, 65, 2) }), { steep, flat } = bySide(r);
    assert.deepEqual(r.sheets.map((s) => s.holes), [8, 7]); assert.equal(r.sheets[0] === steep, drop[0] === "CS-1150-3");
    assert.deepEqual([steep.dip, flat.dip], [65, 10]); assert.deepEqual([steep.from, flat.from], [FIT, FIT]); assert.equal(flat.over, undefined); assert.equal(flat.core, undefined);
    assert.equal(says(r.x, /measurement\(s\) at the intercepts average/).length, 1, "the check is said of the side that has the core");
  }
});

test("#6011 core on the other side, on both and on none", async () => {
  const west = bySide(await sided({ structure: coreAt(E, 10, 2) })); assert.deepEqual([west.steep.dip, west.flat.dip], [65, 10]); assert.equal(west.steep.from, FIT);
  const both = await sided({ structure: [...coreAt(W, 65, 2), ...coreAt(E, 55, 2)] }), own = both.sheets.filter((s) => s.over); // the holes there fit 10°, the core says 55°: overruled as without a fault, by its own four
  assert.deepEqual([...new Set(both.sheets.map((s) => s.dip))].sort(), [55.3, 65]); assert.ok(own.length && own.every((s) => s.dip === 55.3 && s.over === 4)); assert.deepEqual(own[0].core, ["CS-1100-0 (2)", "CS-1150-1 (2)"]);
  assert.deepEqual(bySide(await sided()).flat.from, FIT);
});

test("#6011 a side that cannot fix its own dip: its own core first, else the side that can, and the record and the notice name it", async () => {
  const line = SIDED.filter((c) => c.x === 1150).map((c) => c.hole_id); // east: one line of holes
  const none = await sided({ drop: line, structure: coreAt(W, 65, 2) }); assert.deepEqual(none.sheets.map((s) => [s.holes, s.dip, s.from]), [[8, 65, FIT], [4, 65, `${FIT} of sheet 1, across the fault`]]);
  assert.equal(says(none.x, /sheet 2".*fitted to intercept midpoints of sheet 1, across the fault/).length, 1);
  const has = await sided({ drop: line, structure: [...coreAt(W, 65, 2), ...coreAt(["CS-1100-0"], 12)] }); assert.equal(has.sheets[1].dip, 12); assert.deepEqual(has.sheets[1].core, ["CS-1100-0 (1)"]); assert.match(has.sheets[1].from, /^mean of 1 oriented-core measurement\(s\) \(Vein\) at the intercepts$/);
  // the larger side is the one that cannot: it takes the smaller one's
  const big = await sided({ drop: [...SIDED.filter((c) => c.x === 1050).map((c) => c.hole_id), "CS-1100-3", "CS-1150-3", "CS-1150-2", "CS-1100-2", "CS-1150-1"] }); assert.deepEqual(big.sheets.map((s) => [s.holes, s.dip, s.from]), [[4, 10, `${FIT} of sheet 2, across the fault`], [3, 10, FIT]]);
  // neither can, and one has core: the other takes that core, and says whose it is
  const two = await sided({ drop: [...SIDED.filter((c) => c.x === 1050).map((c) => c.hole_id), ...line], structure: coreAt(E.slice(0, 1), 20) }); const [a, b] = two.sheets;
  assert.deepEqual([a.dip, b.dip], [20, 20]); assert.ok(two.sheets.some((s) => /^mean of 1 oriented-core .* of sheet [12], across the fault$/.test(s.from))); assert.deepEqual([a.core, b.core], [["CS-1100-0 (1)"], ["CS-1100-0 (1)"]]);
});

test("#6011 core that lies along the fault, on one side only: the fault still parts the vein, and the far side keeps its own plane", async () => {
  for (const dip of [76, 85]) {
    const top = (c) => 60 + tan(10) * (c.x - 1000), structure = W.flatMap((id) => [0.3, 0.7].map((q) => ({ hole_id: id, depth: top(SIDED.find((c) => c.hole_id === id)) + q, value: "Vein", dip, azimuth: 90 })));
    const r = await sided({ top, structure }), far = r.sheets.filter((s) => s.dip === 10); assert.deepEqual(far.map((s) => [s.holes, s.from, s.over, s.core]), [[8, FIT, undefined, undefined]], `core at ${dip}`);
    assert.ok(r.sheets.length > 1 && r.sheets.every((s) => s === far[0] || (s.dip === dip && s.over === 4)));
  }
});

test("#6011 two sheets, or a fold, on one side only: the side across the fault keeps its own plane", async () => {
  for (const [side, core, dip] of [["west", W, 65], ["east", E, 10]]) {
    const r = await sided({ again: (c) => (c.x < 1075) === (side === "west"), structure: coreAt(core, side === "west" ? 65 : 10, 2) }), mine = r.sheets.filter((s) => s.dip === dip), other = r.sheets.filter((s) => s.dip !== dip);
    assert.equal(mine.length, 2, side); assert.deepEqual(other.map((s) => [s.holes, s.dip, s.from, s.over, s.core]), [[8, side === "west" ? 10 : 65, FIT, undefined, undefined]]); assert.ok(mine.every((s) => s.holes === 8 && s.from === FIT));
  }
  // a fold in the west (a third row of holes: a curved surface needs one), a steep side with the core in the east: the fold is not turned to the core across the fault
  SIDED.push(...[0, 1, 2, 3].map((j) => ({ hole_id: `CS-950-${j}`, x: 950, y: 2000 + j * 50, z: TOP, azimuth: 0, dip: 90, length: 300 })));
  try {
  const top = (c) => (c.x < 1075 ? 60 + Math.abs(c.y - 2075) * 0.5 : 40 + tan(65) * (c.x - 1100)), r = await sided({ top, structure: E.flatMap((id) => { const c = SIDED.find((q) => q.hole_id === id); return [0.3, 0.7].map((d) => ({ hole_id: id, depth: top(c) + d, value: "Vein", dip: 65, azimuth: 90 })); }) });
  assert.equal(says(r.x, /reads as folded/).length, 1); const fold = r.sheets.filter((s) => s.dip < 30); assert.deepEqual(fold.map((s) => [s.holes, s.from, s.over, s.core]), [[12, FIT, undefined, undefined]]); assert.equal(r.sheets.filter((s) => s.dip === 65).length, 1);
  } finally { SIDED.length = 16; }
});

test("#6011 three blocks, a typed dip, and no fault", async () => {
  const more = [1200, 1250].flatMap((x) => [0, 1, 2, 3].map((j) => ({ hole_id: `CS-${x}-${j}`, x, y: 2000 + j * 50, z: TOP, azimuth: 0, dip: 90, length: 300 }))); SIDED.push(...more);
  try {
    const top = (c) => (c.x < 1075 ? topOf(c) : c.x < 1175 ? topOf(c) : 60 + tan(30) * (c.x - 1200));
    const r = await sided({ faults: [1075, 1175], structure: coreAt(W, 65, 2), top }); assert.deepEqual(r.sheets.map((s) => s.dip).sort((p, q) => p - q), [10, 30, 65]); assert.ok(r.sheets.every((s) => s.from === FIT && !s.over));
  } finally { SIDED.length = 16; }
  const typed = await sided({ structure: coreAt(W, 65, 2), over: { veinDip: "40", veinDipDir: "90" } }); assert.ok(typed.sheets.length >= 2 && typed.sheets.every((s) => s.dip === 40 && s.from === "user-supplied" && s.core === undefined));
  const whole = await sided({ faults: [], structure: coreAt(W, 65, 2) }); assert.ok(whole.sheets.every((s) => s.from.startsWith("oriented-core override: mean of 4 measurement(s) (Vein), "))); assert.deepEqual(whole.sheets[0].core, ["CS-1000-0 (2)", "CS-1050-1 (2)"]);
});

test("#6013 core in one hole only: the walls stay on the plane through the holes, and the notice names the hole, how far off it is and that the dip can be typed", async () => {
  const top = (c) => 60 + tan(10) * (c.x - 1000), core = (id, n) => coreAt([id], 70, n).map((r, k) => ({ ...r, dip: 70, depth: top(SIDED.find((c) => c.hole_id === id)) + 0.3 + k * 0.4 }));
  const one = await sided({ faults: [], structure: core("CS-1100-0", 3), top }), s = one.sheets[0]; assert.deepEqual([one.sheets.length, s.dip, s.from, s.over, s.core], [1, 10, FIT, undefined, undefined]);
  const [n] = says(one.x, /average 70° \/ 90°/); assert.match(n.text, /60° from the plane/); assert.match(n.text, / All are in CS-1100-0: the dip can be typed\.$/);
  const two = await sided({ faults: [], structure: [...core("CS-1100-0", 2), ...core("CS-1000-1", 2)], top }); assert.ok(two.sheets.every((q) => q.over === 4));
  assert.equal(says(two.x, /can be typed/).length, 0);
});

// TASKS.csv #6014 — the core codes the user switched on are the build's, and the record names them; an unswitched project builds as before
test("#6014 a code switched on turns the vein; the source and the record name it; the vein keeps the choice it was built on", async () => {
  const core = coreAt(["CS-1000-0", "CS-1100-0"], 60, 2).map((r) => ({ ...r, value: "V" })), top = (c) => 60 + tan(10) * (c.x - 1000), structure = core.map((r, k) => ({ ...r, depth: top(SIDED.find((c) => c.hole_id === r.hole_id)) + 0.3 + (k % 2) * 0.4 }));
  const build = async (over) => { const r = await sided({ faults: [], structure, top, over }); return { r, s: r.sheets[0], params: r.x.got.surfaces[0].params }; };
  for (const veinCodes of [undefined, { rule: 2 }]) { const { s, params } = await build({ veinCodes }); assert.deepEqual([s.dip, s.from, params.coreCodes], [10, FIT, undefined]); }
  let kept = null; const setVeinCodes = (f) => { kept = { veinCodes: f({ rule: 2, last: { vein: { on: ["V"], off: [] } } }) }; };
  const on = await build({ veinCodes: { rule: 2, last: { vein: { on: ["V"], off: [] } } }, setVeinCodes });
  assert.equal(on.s.dip, 60.3); assert.match(on.s.from, /^oriented-core override: mean of 4 measurement\(s\) \(V\), 50° from the midpoint fit 10° \/ 90°$/); assert.deepEqual(on.params.coreCodes, ["V"]);
  assert.deepEqual(kept.veinCodes.by, { "Vein A": { on: ["V"], off: [] } });
  assert.deepEqual(veinResult(on.r.x.got.surfaces).coreCodes, ["V"]); assert.ok(paramRows(on.params).some((q) => q.key === "coreCodes")); assert.match(provenanceLines("V", on.params, {}).join("\n"), /\(V\)/);
  const typed = await build({ veinCodes: { by: { "Vein A": { on: ["V"], off: [] } } }, veinDip: "40", veinDipDir: "90" }); assert.deepEqual([typed.s.dip, typed.s.from, typed.params.coreCodes], [40, "user-supplied", undefined]);
});
