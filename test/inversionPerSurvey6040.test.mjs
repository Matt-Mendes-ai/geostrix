// #6040 (Matt's yes, 2026-12-29): station heights, the Earth's field and a result belong to one survey. A magnetic survey's 30 m over the terrain moved the
// stations of a gravity survey measured on the ground; the field of one place stood for another; a result stayed under the next survey's name. Made-up surveys.
import test from "node:test";
import assert from "node:assert/strict";
import { wait, until } from "./helpers/twoTabStore.mjs";
import { pane, started, ends, words } from "./helpers/inversionPane.mjs";

const FLAT = { name: "flat", bbox: [499000, 6199000, 501500, 6201500], gridW: 2, gridH: 2, elevations: [800, 800, 800, 800] };
const other = (src, top, dx = 0) => Array.from({ length: 81 }, (_, i) => { const x = 500000 + dx + (i % 9) * 50, y = 6200000 + Math.floor(i / 9) * 50; return { x, y, z: 800, value: top / (1 + ((x - dx - 500150) ** 2 + (y - 6200250) ** 2) / 22500) ** 1.5, _src: src }; });
async function open() { const p = await pane(); p.v.s.setEpsg(26909); await wait(); p.v.s.addTerrain(FLAT); p.v.s.setLayers((l) => ({ ...l, geophys_pts: [...l.geophys_pts, ...other("mag2.csv", 60, 500)] })); p.v.s.updateGeophysSurvey("mag2.csv", { method: "mag" }); await wait(); return p; }
const put = async (p, l, v, step = "data") => { const f = p.field(l, step); assert.ok(f, l); f.onChange(v); await wait(); };
const heights = (p) => [p.field("Station heights", "data").value, p.field("Height above ground", "data")?.value ?? null, p.field("z datum", "data")?.value ?? p.field("Vertical datum of the station z values", "data")?.value ?? null];
const FIELD = ["Strength (nT)", "Inclination (°)", "Declination (° true)"];
const field = (p) => [p.all(p.body("field")).find((e) => e.props.type === "date").props.value, ...FIELD.map((l) => p.field(l, "field").value)];
const putField = async (p, date, ...v) => { p.all(p.body("field")).find((e) => e.props.type === "date").props.onChange({ target: { value: date } }); await wait(); for (const [i, x] of v.entries()) await put(p, FIELD[i], x, "field"); };
const size = async (p, floor) => { await put(p, "Core cell", 25, "fit"); await put(p, "Model depth", 400, "fit"); await put(p, "Uncertainty floor", floor, "fit"); };
const run = async (p) => { const n = started.length; p.all(p.body("data")).find((e) => e.type === "input" && e.props.type === "checkbox").props.onChange({ target: { checked: true } }); await wait();
  p.step().action.onClick(); await until(() => started.length > n || /[a-z]/.test(p.said()), "the run"); assert.equal(started.length, n + 1, p.said()); return started.at(-1); };
const setRows = async (p, fn) => { p.v.s.setLayers((l) => ({ ...l, geophys_pts: fn(l.geophys_pts) })); await wait(300); };

test("#6040 station heights, the height above ground and the datum are each survey's own, and are what the engine gets", async () => {
  const p = await open(); await p.choose("mag.csv"); const usual = heights(p);
  await put(p, "Station heights", "drape"); await put(p, "Height above ground", 30);
  await p.choose("grav.csv"); assert.deepEqual(heights(p), usual, "a survey not used yet starts from the usual values");
  await put(p, "Station heights", "ground"); await put(p, "Height above ground", 0.5); await put(p, p.field("z datum", "data") ? "z datum" : "Vertical datum of the station z values", "unknown");
  await size(p, 0.02); const sent = await run(p); assert.equal(sent.sensorHeight, 0.5); assert.ok(sent.stations.every((s) => Math.abs(s[2] - 800.5) < 1e-6), "on the ground plus 0.5 m");
  await p.choose("mag.csv"); assert.deepEqual(heights(p).slice(0, 2), ["drape", "30"]);
  await p.choose("mag2.csv"); assert.deepEqual(heights(p), usual, "nor a second magnetic survey");
  await p.choose("grav.csv"); assert.deepEqual(heights(p), ["ground", "0.5", "unknown"]);
});

test("#6040 a ground made from one survey's stations stays when another survey's heights change", async () => {
  const p = await open(); await p.choose("grav.csv"); await put(p, "Station heights", "ground"); await put(p, "Height above ground", 0.5);
  const ground = () => p.field("Ground", "data"); assert.ok(ground(), "the Ground box"); ground().onChange("stations"); await wait(); assert.equal(ground().value, "stations");
  await p.choose("mag.csv"); assert.notEqual(ground()?.value, "stations"); await put(p, "Station heights", "ground");
  await p.choose("grav.csv"); assert.equal(ground().value, "stations");
});

test("#6040 the values go with the readings: a new name or a deletion undone keeps them, another file under the same name starts again", async () => {
  const p = await open(); await p.choose("grav.csv"); const usual = heights(p); await put(p, "Station heights", "ground"); await put(p, "Height above ground", 0.5); const own = heights(p);
  const before = p.v.s.layers.geophys_pts;
  await setRows(p, (r) => r.filter((x) => x._src !== "grav.csv")); await setRows(p, () => before); await p.choose("grav.csv"); assert.deepEqual(heights(p), own, "back after an undo");
  await p.choose("mag2.csv"); await put(p, "Station heights", "drape"); await put(p, "Height above ground", 30);
  await setRows(p, (r) => r.map((x) => (x._src === "mag2.csv" ? { ...x, _src: "north.csv" } : x))); p.v.s.updateGeophysSurvey("north.csv", { method: "mag" }); await wait(); await p.choose("north.csv"); assert.deepEqual(heights(p).slice(0, 2), ["drape", "30"], "a new name");
  await p.choose("grav.csv");
  await setRows(p, (r) => r.map((x) => (x._src === "grav.csv" ? { ...x, value: x.value + 0.1 } : x))); assert.deepEqual(heights(p), usual, "other readings under the same name");
});

test("#6040 the Earth's field is each survey's own, and is what the engine gets", async () => {
  const p = await open(); await p.choose("mag.csv"); await putField(p, "2019-07-01", 55000, 71, 15);
  await p.choose("mag2.csv"); assert.deepEqual(field(p), ["", "", "", ""], "another survey, another place or date");
  await putField(p, "2024-08-01", 57000, 75, 19); await put(p, "Station heights", "drape"); await put(p, "Height above ground", 30); await size(p, 2);
  const sent = JSON.stringify(await run(p)); assert.match(sent, /57000/); assert.doesNotMatch(sent, /55000/);
  await p.choose("mag.csv"); assert.deepEqual(field(p), ["2019-07-01", "55000", "71", "15"]);
  await p.choose("mag2.csv"); assert.deepEqual(field(p), ["2024-08-01", "57000", "75", "19"]);
});

const done = (method, n) => { const a = Array.from({ length: n }, (_, i) => 0.1 + i / 1000), c = (f) => [0, 1, 2].map(f);
  return { kind: "inversion", method, phi_d: n, target: n, rmsNormalized: 1, chiFactor: 1, reachedTarget: true, iterations: 7, predicted: a, observedUsed: a, standardDeviation: a.map(() => 0.02), history: [{ phi_d: 3 * n }, { phi_d: n }],
    cells: { value: c((i) => 0.01 * i), x: c((i) => 500000 + 25 * i), y: c(() => 6200000), z: c(() => 700), dx: c(() => 25), dy: c(() => 25), dz: c(() => 25), support: c(() => 1) } }; };
const shown = (p) => p.v.root.findAll((n) => Array.isArray(n.props?.steps) && "result" in n.props)[0].props.result;
const ready = async (p, name, strength) => { await p.choose(name); if (strength) await putField(p, "2024-08-01", strength, 75, 19); await put(p, "Station heights", "drape"); await put(p, "Height above ground", 30); await size(p, strength ? 2 : 0.02); return run(p); };

test("#6040 a result is on screen with its own survey only; a run that ends after another was chosen lands on the one it was started for", async () => {
  const p = await open(); await ready(p, "mag.csv", 55000); const end = ends.at(-1);
  await p.choose("mag2.csv"); end(done("mag", 81)); await wait(300);
  assert.equal(!!shown(p), false, "mag.csv's result under mag2.csv"); assert.doesNotMatch(words(p.v.root), /Did it fit\?/);
  const model = p.v.s.voxelModels.at(-1); assert.match(model.name, /mag\.csv: 81 nT stations/, "the model in 3D has the name of its survey");
  await p.choose("mag.csv"); await until(() => shown(p), "its result with its survey"); assert.match(words(p.v.root), /Did it fit\?/); const first = shown(p).key;
  await ready(p, "mag2.csv", 57000); ends.at(-1)(done("mag", 81)); await until(() => shown(p), "the second survey's"); assert.notEqual(shown(p).key, first); assert.match(p.v.s.voxelModels.at(-1).name, /mag2\.csv/);
  await p.choose("mag.csv"); await until(() => shown(p)?.key === first, "the first is back"); await p.choose("grav.csv"); assert.equal(!!shown(p), false);
  const kept = [...p.kept].filter(([k]) => k.startsWith("inversion.lastResult")); assert.equal(kept.length, 2);
  for (const [, v] of kept) assert.ok(!v.result.cells && !v.prepared.request, "the model's cells are the block model's, not kept twice");
  await p.choose("mag.csv"); await setRows(p, (r) => r.map((x) => (x._src === "mag.csv" ? { ...x, value: x.value + 5 } : x))); assert.equal(!!shown(p), false, "nor with other readings under the same name");
});

test("#6040 a size estimate that comes back late is not another survey's", async () => {
  const p = await open(); await ready(p, "mag.csv", 55000); ends.at(-1)(done("mag", 81)); await until(() => shown(p), "a result");
  const real = globalThis.fetch; let go; const gate = new Promise((r) => { go = r; }); globalThis.fetch = async (u, o) => { if (/plan$/.test(String(u))) await gate; return real(u, o); };
  try { p.step().action.onClick(); await wait(); await p.choose("mag2.csv"); go(); await wait(300); } finally { globalThis.fetch = real; }
  const link = p.v.root.findAll((n) => n.type === "button" && /^Estimate( again)?$/.test(words(n)))[0]; assert.equal(words(link), "Estimate", "mag2.csv has no estimate yet");
});

test("#6040 a forward model's result stays with its survey, too", async () => {
  const p = await open(), press = async (re) => { p.v.root.findAll((n) => n.type === "button" && re.test(words(n)) && !n.props.disabled)[0].props.onClick(); await wait(); };
  await p.choose("grav.csv"); await press(/^Forward model$/); await press(/^Body$/);
  for (const [k, v] of Object.entries({ cx: 500200, cy: 6200200, cz: 650, dipDirection: 90, dip: 60, thickness: 20, strikeLength: 200, dipExtent: 150, contrast: 0.3 })) { p.v.root.findAll((n) => n.props?.["data-plate-field"] === k)[0].findAll((n) => n.props?.onChange && "value" in n.props)[0].props.onChange(v); await wait(); }
  for (const [l, v] of [["Core cell", 25], ["Model depth", 400]]) { p.v.root.findAll((n) => (n.props?.["aria-label"] || n.props?.label || "").startsWith(l) && n.props.onChange && "value" in n.props)[0].props.onChange(v); await wait(); }
  await put(p, "Station heights", "ground"); await put(p, "Height above ground", 0.5); await run(p); const end = ends.at(-1);
  p.v.s.setLayers((l) => ({ ...l, geophys_pts: [...l.geophys_pts, ...other("grav2.csv", 0.6, 900)] })); p.v.s.updateGeophysSurvey("grav2.csv", { method: "grav" }); await wait(); await p.choose("grav2.csv");
  end({ kind: "forward", method: "grav", body: "plate", rmsObserved: 0.3, runs: [{ dip: 60, rmsResidual: 0.21, baseLevel: 0.1, plateCells: 40, predicted: Array(81).fill(0.1) }] }); await wait();
  assert.doesNotMatch(words(p.v.root), /Forward model result/); await p.choose("grav.csv"); await until(() => /Forward model result/.test(words(p.v.root)), "back with its survey");
});
