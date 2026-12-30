// TASKS.csv #5884 — poor TEM decay fits: the uncertainty of tau by least squares, the stations that fit poorly, and a suggested noise floor.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { decayTau, tauAll, poorFit, suggestFloor, maskNoisy, readTemText, channelMatrix } from "../src/lib/temLines.js";

const T = Array.from({ length: 24 }, (_, k) => 0.1 * 1.3 ** k); // ms, to 41 ms
const decay = (tau, noise = 0) => T.map((t, k) => 1000 * Math.exp(-t / tau) + noise * [1, -0.6, 0.8, -1, 0.4][k % 5]);
const matrix = (rows) => ({ n: rows.length, m: rows[0].length, v: Float64Array.from(rows.flat()) });

test("#5884 a clean decay has no uncertainty; scatter about the line gives the least-squares one", () => {
  assert.ok(decayTau(T, decay(5)).unc < 1e-9);
  // by hand: x = 1, 2, 3, 4 and ln V = 3.1, 1.9, 1.1, -0.1 -> slope -1.04, residual sum of squares 0.052 - checked below
  const x = [1, 2, 3, 4], y = [3.1, 1.9, 1.1, -0.1];
  const all = decayTau([0.1, 0.2, 0.3, ...x], [1e9, 1e9, 1e9, ...y.map(Math.exp)]); // the later half is the last four
  assert.equal(all.n, 4);
  const mx = 2.5, my = 1.5, sxx = 5, b = x.reduce((s, q, i) => s + (q - mx) * (y[i] - my), 0) / sxx, a = my - b * mx;
  const ss = x.reduce((s, q, i) => s + (y[i] - a - b * q) ** 2, 0), want = Math.sqrt(ss / 2 / sxx) / Math.abs(b);
  assert.ok(Math.abs(all.unc - want) < 1e-12, `${all.unc} for ${want}`);
});

test("#5884 a fit is poor over 10 %, and when its uncertainty cannot be told", () => {
  assert.equal(poorFit({ unc: 0.1 }), false);
  assert.equal(poorFit({ unc: 0.1001 }), true);
  assert.equal(poorFit({ unc: NaN }), true);
  assert.equal(poorFit(null), false, "no fit is not a poor fit");
});

test("#5884 the poor stations are counted, and tau stays what it was at every one", () => {
  const rows = [decay(5), decay(1, 0.3), T.map(() => -1)], r = tauAll(matrix(rows), T);
  assert.deepEqual([r.fitted, r.poorCount, Array.from(r.poor)], [2, 1, [0, 1, 0]]);
  rows.forEach((v, i) => assert.equal(Number.isFinite(r.tau[i]) ? r.tau[i] : null, decayTau(T, v)?.tau ?? null));
});

test("#5884 the suggested floor is 3 x the rms of the last fifth, the middle one of the stations that end in noise", () => {
  const ends = (last) => [...Array(15).fill(100), ...last]; // 20 gates: the last five
  const rms = (l) => 3 * Math.sqrt(l.reduce((s, v) => s + v * v, 0) / l.length);
  const a = [1, -1, 1, -1, 1], b = [-2, -2, -2, -2, -2], c = [4, 4, -4, 4, 4], up = [5, 4, 3, 2, 1];
  const s = suggestFloor(matrix([ends(a), ends(b), ends(c), ends(up)]));
  assert.deepEqual([s.floor, s.noisy, s.of, s.few], [rms(b), 3, 4, false]);
  // too few of them: none, and how many there were
  assert.deepEqual(suggestFloor(matrix([ends(a), ends(b), ends(up), ends(up)])), { floor: null, noisy: 2, of: 4, few: false }, "three at least");
  assert.equal(suggestFloor(matrix([ends(a), ends(b), ends(c), ...Array(13).fill(ends(up))])).floor, null, "a fifth of the stations at least");
  assert.deepEqual(suggestFloor(matrix(Array(5).fill([9, 8, 7, 1, -1, 1, -1]))), { floor: null, noisy: 0, of: 5, few: true }, "seven gates: five for the noise leave two");
  assert.equal(suggestFloor(matrix(Array(5).fill([9, 8, 7, 0, 0, 0, 0, 0]))).floor, null, "zeros are no level");
});

// the sheet Matt saw (sides-0245/side1/tem5884/tem_poor_fits.png), on the Geological Survey of Queensland's open samples
const DIR = new URL("../sample_data/", import.meta.url);
const SHEET = {
  "Altia South": [["gsq_altia_south/geophysics/em/ION_MLEM_2017.tem"], { Z: [7, 27, 0, 0], X: [11, 12, 0, 12], Y: [20, 22, 6, 5] }],
  "Carbo Creek OSB018": [["gsq_carbo_creek/geophysics/em/OSB018_BField_groundem_mga54.tem"], { Z: [72, 102, 1, 0], X: [45, 53, 16, 19], Y: [71, 75, 18, 41] }],
  "Carbo Creek OSB060": [["gsq_carbo_creek/geophysics/em/OSB060_BField_groundem_mga54.tem"], { Z: [15, 27, 0, 0], X: [13, 14, 3, 9], Y: [21, 25, 7, 2] }],
  "Carbo Creek OSB064": [["gsq_carbo_creek/geophysics/em/OSB064_BField_groundem_mga54.tem"], { Z: [11, 21, 0, 0], X: [7, 7, 0, 6], Y: [17, 20, 6, 4] }],
  "Carbo Creek OSB065": [["gsq_carbo_creek/geophysics/em/OSB065_BField_groundem_mga54.tem"], { Z: [7, 25, 0, 0], X: [11, 13, 1, 8], Y: [20, 22, 11, 7] }],
  "Cloncurry, six lines": [[3, 4, 5, 6, 7, 8].map((n) => `gsq_cloncurry/geophysics/em/fixedloop_7563${n}00.00.tem`), { Z: [88, 103, 53, 0], X: [73, 83, 63, 12], Y: [92, 96, 73, 1] }],
};
const read = (f) => readTemText(fs.readFileSync(new URL(f, DIR), "utf8"), f.split("/").pop());

test("#5884 the sheet's table: poor today, of how many fits, poor with the one floor, and stations that lost their fit", () => {
  for (const [name, [files, want]] of Object.entries(SHEET)) {
    const got = Object.fromEntries(Object.keys(want).map((c) => [c, [0, 0, 0, 0]]));
    for (const d of files.map(read)) for (const g of d.groups.filter((x) => got[x.component])) {
      const t = d.gateTimes(g), mat = channelMatrix(d, g), now = tauAll(mat, t), { floor } = suggestFloor(mat);
      const after = floor == null ? now : tauAll(mat, t, { prepare: (i, row) => maskNoisy(row, null, { floor }).values });
      [now.poorCount, now.fitted, after.poorCount, now.tau.filter((v, i) => Number.isFinite(v) && !Number.isFinite(after.tau[i])).length].forEach((v, k) => { got[g.component][k] += v; });
    }
    assert.deepEqual(got, want, name);
  }
});

test("#5884 Carbo Creek OSB018 Z is offered 0.14 pT/A; Cloncurry 7563300 Z none, one station of 17 ending in noise", () => {
  const z = (f) => { const d = read(f); return [d, suggestFloor(channelMatrix(d, d.groups.find((g) => g.component === "Z")))]; };
  const [d, s] = z(SHEET["Carbo Creek OSB018"][0][0]);
  assert.equal(d.units, "pT/A");
  assert.equal(Number(s.floor.toPrecision(2)), 0.14);
  assert.deepEqual(z(SHEET["Cloncurry, six lines"][0][0])[1], { floor: null, noisy: 1, of: 17, few: false });
});

// ---- the pane, on Carbo Creek OSB018 (102 stations)
import { temPane, wait, words } from "./helpers/temPane.mjs";
const OSB018 = SHEET["Carbo Creek OSB018"][0][0], textOf = (f) => fs.readFileSync(new URL(f, DIR), "utf8");
async function pane(file = OSB018, name = "OSB018.tem") {
  const got = { layers: { geophys_pts: [] }, rasters: [] };
  globalThis.ImageData ??= class { constructor(d, w, h) { this.data = d; this.width = w; this.height = h; } };
  const p = await temPane({ on: { setLayers: (f) => { got.layers = f(got.layers); }, addRaster: (r) => got.rasters.push(r) }, project: { epsg: 28354, crsSet: true } });
  globalThis.document.createElement ??= () => ({ getContext: () => ({ putImageData() {}, fillRect() {}, drawImage() {}, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) }), toDataURL: () => "data:image/png;base64,AA==" });
  await p.choose(name, textOf(file));
  const text = (k) => words(p.card(k));
  const tick = () => p.card("decays").findAll((n) => n.type === "input" && n.props.type === "checkbox")[0];
  const floor = () => p.card("data").findAll((n) => n.type === "input" && /left out of the fit/.test(n.props["aria-label"] || ""))[0];
  const map = async () => { got.layers = { geophys_pts: [] }; got.rasters.length = 0; p.button("Map the decay constant").props.onClick(); await wait(); return got.layers.geophys_pts.map((q) => q.value); };
  return { ...p, got, text, tick, floor, map };
}
const today = () => { const d = read(OSB018), g = d.groups.find((x) => x.component === "Z"); return Array.from(tauAll(channelMatrix(d, g), d.gateTimes(g)).tau, (v) => +v.toPrecision(5)); };

test("#5884 before the map: how many stations fit poorly, with 'Leave them out' unticked, which gives today's map", async () => {
  const p = await pane();
  assert.match(p.text("decays"), /72 of 102 stations fit poorly/);
  assert.match(p.text("decays"), /Leave them out/);
  assert.equal(p.tick().props.checked, false);
  assert.deepEqual(await p.map(), today());
  assert.equal("poorFitsLeftOut" in p.got.rasters[0].provenance, false, "the record is today's too");
  assert.doesNotMatch(p.said(), /left out/i);
  p.tick().props.onChange({ target: { checked: true } }); await wait();
  assert.equal((await p.map()).length, 30);
  assert.equal(p.got.rasters[0].provenance.poorFitsLeftOut, 72);
  assert.match(p.said(), /at 30 of 102 stations.*Poor fits left out: 72/);
});

test("#5884 a station with a poor fit says so in a full sentence, not as tau's accuracy; a good one says nothing", async () => {
  const p = await pane(), d = read(OSB018), g = d.groups.find((x) => x.component === "Z"), mat = channelMatrix(d, g), t = d.gateTimes(g), all = tauAll(mat, t);
  const first = decayTau(t, mat.v.subarray(0, mat.m));
  assert.equal(all.poor[0], 1);
  assert.match(p.text("decays"), new RegExp(`Poor fit: ± ${String(Number((first.unc * 100).toPrecision(3))).replace(".", "\\.")} % from the scatter alone\\. The true error can be far larger\\.`));
  p.button("Suggested: 0.14 pT/A").props.onClick(); await wait();
  assert.doesNotMatch(p.text("decays"), /Poor fit:/, "the same station with the floor");
});

test("#5884 the suggested floor is a button beside the box: nothing is filled in until it is pressed", async () => {
  const p = await pane();
  assert.equal(p.floor().props.value, "");
  p.button("Suggested: 0.14 pT/A").props.onClick(); await wait();
  assert.equal(p.floor().props.value, "0.14");
  assert.match(p.text("decays"), /1 of 102 stations fits poorly/);
  assert.equal(p.button("Suggested: 0.14 pT/A").props.disabled, true, "it is in the box");
  p.head("data").props.onClick(); await wait();
  assert.match(words(p.head("decays")), /1 of 102 stations fits poorly/, "said on the folded card too");
  assert.equal((await p.map()).length, 102, "still every station: only the floor was asked for");
});

test("#5884 when no floor can be suggested the pane says so, and why", async () => {
  const p = await pane(SHEET["Cloncurry, six lines"][0][0], "7563300.tem");
  assert.match(p.text("data"), /No floor suggested: only 1 of 17 decays ending in noise\./);
  assert.equal(p.v.root.findAll((n) => n.type === "button" && /Suggested/.test(words(n))).length, 0);
  const few = await temPane(); const { mapUtm } = await import("./helpers/temText.mjs");
  await few.choose("timed.xyz", mapUtm());
  assert.match(words(few.card("data")), /No floor suggested: too few gates\./);
  assert.doesNotMatch(words(few.card("decays")), /poorly/, "clean decays: nothing said");
});

test("#5884 the grid's record says which readings were left out of the fits: the noise floor in the file's unit, or none", async () => {
  const p = await pane(), record = () => p.got.rasters[0].provenance;
  await p.map();
  assert.equal(record().noiseFloor, "none");
  assert.equal("maxUncertainty" in record(), false);
  p.button("Suggested: 0.14 pT/A").props.onClick(); await wait();
  await p.map();
  assert.deepEqual([record().noiseFloor, record().noiseFloorUnits], [0.14, "pT/A"]);
  p.floor().props.onChange({ target: { value: "0" } }); await wait(); p.floor().props.onBlur({ target: { value: "0" } }); await wait(); // the box writes when it is left
  await p.map();
  assert.equal(record().noiseFloor, "none", "0 leaves nothing out");
});

test("#5884 a limit on the uncertainty columns is in the record too, with what they were read as", async () => {
  const T8 = [0.1, 0.2, 0.4, 0.8, 1.6, 3.2, 6.4, 12.8], rows = [["X", "Y", ...T8.map((_, k) => `DBDT[${k}]`), ...T8.map((_, k) => `DBDT_STD[${k}]`)].join(",")];
  for (let i = 0; i < 6; i++) rows.push([500000 + i * 100, 6000000, ...T8.map((t) => (1000 * Math.exp(-t / 5)).toFixed(4)), ...T8.map((_, k) => (k > 6 ? 0.4 : 0.2))].join(","));
  const p = await pane(OSB018), record = () => p.got.rasters[0].provenance;
  await p.choose("std.csv", rows.join("\n")); await p.type(T8.join(" "));
  const use = p.card("data").findAll((n) => n.type === "input" && n.props.type === "checkbox")[0];
  use.props.onChange({ target: { checked: true } }); await wait();
  await p.map();
  assert.deepEqual([record().noiseFloor, record().maxUncertainty, record().uncertaintyColumns], ["none", 0.33, "relative"]);
});
