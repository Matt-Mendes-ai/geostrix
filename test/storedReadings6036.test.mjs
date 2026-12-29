// TASKS.csv #6036 (Codex v0.2.49 check, fault 2) — the readings kept with a 3D DC / IP model, the stations of an inversion and the rock units of an imported model are packed too, and were not checked on
// opening: cut by 16 characters three readings lost their residual with no word, cut by 4 the result card, the electrodes and a change of coordinate system threw. Only that part is left out, and named.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar, answer } from "./helpers/saveHarness.mjs";
import { f32ToB64, bytesToB64 } from "../src/lib/base64.js";
import { packReadings, readingsOf, poorOf, readingsCsv } from "../src/lib/dcip3dReadings.js";
import { keepUnits, scanColumn, unitBlocks } from "../src/lib/rockUnits.js";
import { decodeStationData } from "../src/lib/modelExport.js";
import { compactVoxelModels, expandVoxelModels, PROJECT_VERSION, EMPTY_LAYERS } from "../src/lib/projectFields.js";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { withoutBadCounts } from "../src/lib/storedCounts.js";

const LEFT = Symbol.for("geostrix.leftOut"), copy = (v) => JSON.parse(JSON.stringify(v)), N = 40;
// made-up readings: a line of electrodes, every third reading with a pole
const readings = Array.from({ length: N }, (_, i) => { const e = (k) => [500000 + 25 * (i + k), 6000000 + (i % 4) * 10, 100 - i]; return [...e(0), ...(i % 3 ? e(1) : [null, null, null]), ...e(2), ...e(3)]; });
const packed = (more = {}) => packReadings({ readings, observed: readings.map((_, i) => 100 + i), predicted: readings.map((_, i) => 100 + i + (i % 9 ? 1 : 40)), error: readings.map(() => 5),
  of: { rows: readings.map((_, i) => i + 1), lines: readings.map((_, i) => i % 2), names: ["L1", "L2"], flag: { column: "QC", values: ["0", "1"], at: readings.map((_, i) => (i % 5 ? i % 2 : -1)) }, ...more } });
const cells = (n = 27) => Array.from({ length: n }, (_, i) => ({ x: 500000 + (i % 3) * 10, y: 6000000 + ((i / 3 | 0) % 3) * 10, z: (i / 9 | 0) * 10, dx: 10, dy: 10, dz: 10, value: i / 3 }));
const units = () => { const blocks = [...cells(), { ...cells()[0], z: 300 }, { ...cells()[1], x: 500050, z: 310 }].map((c, i) => ({ ...c, coverage: i === 28 ? 0.5 : 1 })); return keepUnits(blocks, [scanColumn("Lith", blocks.length, (i) => (i % 2 ? "Schist" : "Granite")), scanColumn("Au", blocks.length, (i) => i + 0.5)], cells()); };
const stations = () => { const c = (k) => f32ToB64(Array.from({ length: 9 }, (_, i) => i * k)); return { base: [500000, 6000000], x: c(25), y: c(10), z: c(1), observed: c(2), predicted: c(2.1), std: c(0.1) }; };
const models = () => compactVoxelModels([
  { id: "dc", name: "Resistivity", method: "dc-3d", source: "simpeg", cells: cells(), readings3d: packed() }, { id: "ip", name: "Chargeability", method: "ip-3d", source: "simpeg", cells: cells(), readings3d: packed({ lines: null, names: undefined, flag: null }) },
  { id: "mag", name: "Mag", method: "mag", source: "simpeg", cells: cells(), stationData: stations() }, { id: "imp", name: "Imported", source: "csv", cells: cells(), rockUnits: units() }]);
const good = () => copy({ version: PROJECT_VERSION, project: { name: "P", epsg: 26909, crsSet: true }, collars: collar("R"), voxelModels: models() });
const without = (m, key) => { const { [key]: _, ...rest } = m; return rest; };
// what is left out of the model at `i` when `spoil` has been at its part, and that nothing else is touched
function only(i, key, name, spoil) {
  const d = good(); spoil(d.voxelModels[i][key], d.voxelModels[i]); const was = JSON.stringify(d), out = withoutBadCounts(d);
  assert.deepEqual(out[LEFT], [`voxelModels (${d.voxelModels[i].name}, ${name})`]);
  assert.deepEqual(out.voxelModels[i], without(d.voxelModels[i], key), "its blocks and the rest of it stay");
  out.voxelModels.forEach((m, k) => { if (k !== i) assert.equal(m, d.voxelModels[k], "the same object"); });
  assert.equal(JSON.stringify(d), was, "what was read is not changed"); assert.equal(out.collars, d.collars);
  return out;
}
// a packed column of the readings, wherever it is
const TEXT = { x: [(r) => r, "x"], y: [(r) => r, "y"], z: [(r) => r, "z"], observed: [(r) => r, "observed"], predicted: [(r) => r, "predicted"], error: [(r) => r, "error"], ends: [(r) => r.ends, "b64"], rows: [(r) => r.rows, "b64"], lines: [(r) => r.lines, "b64"], flag: [(r) => r.flag.at, "b64"] };
const HARM = { "cut by 4": (s) => s.slice(0, -4), "cut by 16": (s) => s.slice(0, -16), "cut by 1": (s) => s.slice(0, -1), "4 longer": (s) => `AAAA${s}`, "not base64": (s) => `${s.slice(0, 5)}!${s.slice(6)}`, "no text": () => 5, gone: () => undefined };

test("#6036 a sound project passes as the same object, and its readings, stations and units are read", () => {
  const d = good(); assert.equal(withoutBadCounts(d), d);
  const [dc, ip, mag, imp] = expandVoxelModels(d.voxelModels);
  assert.deepEqual([readingsOf(dc).n, poorOf(readingsOf(dc)).length, readingsOf(ip).n], [N, 5, N]); assert.equal(decodeStationData(mag.stationData).x.length, 9); assert.equal(unitBlocks(imp, "Lith").cells.length, 29);
});

for (const [col, [at, key]] of Object.entries(TEXT)) test(`#6036 the readings' ${col}: cut, longer, not base64 or gone`, () => {
  for (const [how, harm] of Object.entries(HARM)) { if (how === "gone" && col === "flag") continue; only(0, "readings3d", "readings", (r) => { const o = at(r); assert.ok(o[key].length > 16); o[key] = harm(o[key]); }); }
});

const bytes = (v) => ({ bytes: 1, b64: bytesToB64(Uint8Array.from(v, (x) => x + 1)) }), f32 = (i, v) => { const a = Array(N).fill(5); a[i] = v; return f32ToB64(a); };
const WRONG = {
  "a count of 0": (r) => { r.n = 0; }, "one more": (r) => { r.n++; }, "a count as text": (r) => { r.n = String(r.n); }, "no count": (r) => { delete r.n; }, "half a reading": (r) => { r.n = 39.5; },
  "no base": (r) => { delete r.base; }, "a base with a hole": (r) => { r.base[1] = null; }, "a base of two": (r) => { r.base.pop(); },
  "one electrode less in z": (r) => { r.z = f32ToB64(Array(3).fill(0)); }, "no electrode": (r) => { r.x = r.y = r.z = ""; },
  "an electrode nowhere": (r) => { const n = (r.x.length / 4 * 3 / 4) | 0; r.x = f32ToB64(Array.from({ length: n }, (_, i) => (i === 3 ? NaN : i))); },
  "an observed of no value": (r) => { r.observed = f32(7, NaN); }, "a predicted without end": (r) => { r.predicted = f32(7, Infinity); }, "an error of 0": (r) => { r.error = f32(N - 1, 0); }, "an error under 0": (r) => { r.error = f32(0, -1); }, "an error of no value": (r) => { r.error = f32(0, NaN); },
  "an electrode past the last": (r) => { const n = Math.round(r.x.replace(/=+$/, "").length * 3 / 16); r.ends = bytes([...Array(4 * N - 1).fill(0), n]); },
  "3 bytes a number": (r) => { r.rows.bytes = 3; }, "2 bytes a number for 1": (r) => { r.rows.bytes = 2; }, "rows as text": (r) => { r.rows = r.rows.b64; },
  "a line past the last name": (r) => { r.lines = bytes([...Array(N - 1).fill(0), 2]); }, "a reading on no line": (r) => { r.lines = bytes([...Array(N - 1).fill(0), -1]); }, "lines without names": (r) => { delete r.names; },
  "a flag past the last value": (r) => { r.flag.at = bytes([...Array(N - 1).fill(0), 2]); }, "a flag with no values": (r) => { delete r.flag.values; }, "a flag with nothing": (r) => { r.flag = {}; }, "a list of them": (r, m) => { m.readings3d = [r]; }, "a word": (r, m) => { m.readings3d = "readings"; },
};
for (const [what, spoil] of Object.entries(WRONG)) test(`#6036 readings with ${what}`, () => { only(0, "readings3d", "readings", spoil); });

test("#6036 what a sound record may hold: numbers of 2 and 4 bytes, no lines, no flag, null for none", () => {
  for (const rows of [300, 70000]) { const d = good(); d.voxelModels[0].readings3d = copy(packed({ rows: readings.map((_, i) => rows + i) })); assert.equal(withoutBadCounts(d), d); assert.equal(readingsOf(d.voxelModels[0]).rows[1], rows + 1); }
  const d = good(); Object.assign(d.voxelModels[1].readings3d, { lines: null, flag: null, names: null }); d.voxelModels[2].readings3d = null; Object.assign(d.voxelModels[2], { rockUnits: null }); d.voxelModels[3].stationData = null; assert.equal(withoutBadCounts(d), d);
});

test("#6036 the stations of an inversion: only they are left out", () => {
  for (const k of ["x", "y", "z", "observed", "predicted", "std"]) for (const how of ["cut by 4", "cut by 16", "not base64"]) only(2, "stationData", "stations", (s) => { s[k] = HARM[how](s[k]); });
  only(2, "stationData", "stations", (s) => { s.base = [500000]; }); only(2, "stationData", "stations", (s) => { delete s.x; });
  const d = good(); for (const k of ["z", "observed", "predicted", "std"]) delete d.voxelModels[2].stationData[k]; assert.equal(withoutBadCounts(d), d, "a column that was never there");
});

test("#6036 the rock units of an imported model: only they are left out", () => {
  const cut = (o, k, by) => { o[k] = o[k].slice(0, -by); };
  for (const by of [4, 16]) { only(3, "rockUnits", "rock units", (r) => cut(r.columns[0], "ids", by)); only(3, "rockUnits", "rock units", (r) => cut(r, "coverage", by)); }
  only(3, "rockUnits", "rock units", (r) => cut(r.at.x, "b64", 4)); only(3, "rockUnits", "rock units", (r) => { delete r.at.z; }); only(3, "rockUnits", "rock units", (r) => { delete r.at; }); only(3, "rockUnits", "rock units", (r) => { r.at.dx.base = null; });
  only(3, "rockUnits", "rock units", (r) => { r.columns[0].units.pop(); }); only(3, "rockUnits", "rock units", (r) => { r.n++; }); only(3, "rockUnits", "rock units", (r) => { r.cells = 30; }); only(3, "rockUnits", "rock units", (r) => { r.columns = {}; }); only(3, "rockUnits", "rock units", (r) => { r.columns.push(null); });
  const d = good(); d.voxelModels[3].rockUnits = { rotated: true, columns: [{ name: "Lith", n: 3, kind: "text" }], n: 0, cells: 0 }; assert.equal(withoutBadCounts(d), d, "a turned grid keeps no units");
});

test("#6036 two parts of one model, and a model that is out as a whole is named once", () => {
  const d = good(); d.voxelModels[0].stationData = { base: 1 }; d.voxelModels[0].readings3d.n = 1; d.voxelModels[1].compactCells.n++; d.voxelModels[1].readings3d.n = 1;
  const out = withoutBadCounts(d); assert.deepEqual(out[LEFT], ["voxelModels (Resistivity, readings, stations)", "voxelModels (Chargeability)"]); assert.deepEqual(out.voxelModels.map((m) => m.id), ["dc", "mag", "imp"]); assert.equal(out.voxelModels[1], d.voxelModels[2]);
});

test("#6036 opened, saved under another name and opened again; the coordinate system changed after opening; Restore, the tab behind too", { timeout: 90000 }, async () => {
  const name = "voxelModels (Resistivity, readings)", d = good(), r3 = d.voxelModels[0].readings3d; r3.predicted = r3.predicted.slice(0, -4);
  const text = JSON.stringify(d), file = "C:/p/bad.geostrix.json", see = (s) => { assert.deepEqual(s.voxelModels.map((m) => [m.id, m.cells.length]), [["dc", 27], ["ip", 27], ["mag", 27], ["imp", 27]]); assert.equal(readingsOf(s.voxelModels[0]), null, "Data fit is grey"); assert.equal(readingsOf(s.voxelModels[1]).n, N); assert.equal(readingsCsv(readingsOf(s.voxelModels[1]), "ms").split("\n").length, N + 1); };
  reset(); fake.disk.set(file, text); const m = await mount();
  try {
    const open = async (f) => { let r; await m.run(async () => { r = await m.s.openProject({ ok: true, content: fake.disk.get(f), filePath: f, name: f.split("/").pop() }); }, 400); return r; };
    assert.deepEqual((await open(file)).dropped, [name]); see(m.s);
    const moved = reprojectProject({ project: m.s.project, collars: m.s.collars, survey: [], assays: [], layers: { ...EMPTY_LAYERS }, voxelModels: m.s.voxelModels }, 26909, 26910).fields.voxelModels;
    assert.equal(moved[0].cells.length, 27); assert.ok(!moved[0].readings3d); assert.equal(readingsOf(moved[1]).n, N); assert.ok(Math.abs(readingsOf(moved[1]).electrodes[0][0] - 500000) > 100000);
    const { done } = await m.save(); const w = await answer(m, { filePath: "C:/p/new.geostrix.json" }); assert.equal(w.via, "saveFile", "Save asks where"); assert.equal((await done).ok, true); assert.equal(fake.disk.get(file), text);
    await m.run(() => m.s.closeWorkspaceTab(m.s.activeTabId), 200); assert.deepEqual((await open("C:/p/new.geostrix.json")).dropped, []); see(m.s);
  } finally { await m.unmount(); }
  reset(); fake.autosave = JSON.stringify({ ...d, backgroundTabs: [{ name: "Behind", payload: { ...d, project: { name: "Behind" } } }] }); const kept = fake.autosave, w = await mount();
  try {
    let found; await w.run(async () => { found = await w.s.checkAutosave(); }, 400); assert.deepEqual(found.damaged, [name, `Behind: ${name}`]); assert.equal(fake.kept[0], kept);
    await w.run(() => w.s.restoreAutosave(found.data), 200); see(w.s); await w.run(() => w.s.switchToTab(w.s.workspaceTabs.find((t) => t.name === "Behind").id), 500); assert.equal(w.s.project.name, "Behind"); see(w.s);
  } finally { await w.unmount(); }
});
