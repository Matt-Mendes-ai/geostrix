// TASKS.csv #5406 — "Reload from database" repeats every choice of the first import: units, the local grid, the elevation shift, and the
// magnetic-north table a magnetic azimuth needs. The pipeline is run here with a mocked database.
import test from "node:test";
import assert from "node:assert/strict";
import { reprojectXY } from "../src/lib/reproject.js";
import { app, asked, asks, tables, cleanUp } from "./helpers/dbReloadHarness.mjs";

test.after(cleanUp);
const places = (collars) => collars.map((c) => [c.hole_id, ...["x", "y", "z", "length"].map((k) => Math.round(c[k] * 100) / 100)]);

tables.collar_tbl = [
  { hole_id: "SYN-1", x: 1000, y: 2000, z: 3280.84, length: 328.084 },
  { hole_id: "SYN-2", x: 1100, y: 2050, z: 3290, length: 164.042 },
];
const GRID = "1000 2000 500000 6200000\n2000 2000 501000 6200000"; // a shift, no turn or scale
const collarChoices = { units: "ft", localGridOn: true, localGridText: GRID, zShift: 1000 };
const collarMap = { hole_id: "hole_id", x: "x", y: "y", z: "z", length: "length" };

test("#5406 a reload puts the collars where the first import did: feet, local grid and elevation shift", async () => {
  const first = await app();
  await first.dialogImport(asked("collar_tbl", "collars", collarMap, collarChoices));
  assert.deepEqual(places(first.state.collars)[0], ["SYN-1", 500000, 6200000, 2000, 100]);
  assert.equal(first.state.dbImports.length, 1, "the import is recorded");
  const again = await app({ dbImports: first.state.dbImports });
  await again.reload();
  assert.deepEqual(places(again.state.collars), places(first.state.collars), again.state.notices.join(" | "));
});

tables.survey_tbl = [{ hole_id: "SYN-1", depth: 0, azimuth: 90, dip: -60 }, { hole_id: "SYN-1", depth: 30, azimuth: 92, dip: -61 }];
test("#5406 a reload in a new session converts magnetic azimuths as the first import did", async () => {
  const start = { collars: [{ hole_id: "SYN-1", x: 500000, y: 6200000, z: 1000, length: 100 }] };
  const first = await app(start);
  await first.dialogImport(asked("survey_tbl", "survey", { hole_id: "hole_id", depth: "depth", azimuth: "azimuth", dip: "dip" }, { azimuthRef: "magnetic", azimuthDate: "2024-06-01", dipConvention: "neg_down" }));
  const want = first.state.survey.map((s) => Math.round(s.azimuth * 100) / 100);
  assert.ok(Math.abs(want[0] - 90) > 5, `turned from magnetic: ${want}`);
  const again = await app({ ...start, dbImports: first.state.dbImports });
  await again.reload();
  assert.deepEqual(again.state.survey.map((s) => Math.round(s.azimuth * 100) / 100), want, again.state.notices.join(" | "));
});

test("#5406 after the project's CRS changed, a reload converts from the control points' CRS; a second reload does the same", async () => {
  const first = await app();
  await first.dialogImport(asked("collar_tbl", "collars", collarMap, collarChoices));
  const want = places(first.state.collars).map(([id, x, y, z, length]) => { const p = reprojectXY(x, y, 26909, 26910); return [id, Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100, z, length]; });
  let records = first.state.dbImports;
  for (let k = 0; k < 2; k++) { // the second reads what the first reload recorded
    const again = await app({ dbImports: records, project: { name: "Synthetic", epsg: 26910, crsSet: true } });
    await again.reload();
    assert.deepEqual(places(again.state.collars), want, `${k}: ${again.state.notices.join(" | ")}`);
    records = again.state.dbImports;
  }
});

test("#5406 a record made before the control points' CRS was kept reloads into the project's", async () => {
  const first = await app();
  await first.dialogImport(asked("collar_tbl", "collars", collarMap, collarChoices));
  const old = first.state.dbImports.map((r) => ({ ...r, choices: { ...r.choices, gridEpsg: undefined } }));
  const again = await app({ dbImports: old });
  await again.reload();
  assert.deepEqual(places(again.state.collars), places(first.state.collars), again.state.notices.join(" | "));
});

const oldRecord = (records) => records.map((r) => ({ ...r, choices: { ...r.choices, gridEpsg: undefined } }));
const inCrs = (collars, to) => collars.map((c) => { const p = reprojectXY(c.x, c.y, 26909, to); return { ...c, x: p.x, y: p.y }; });

test("#5406 an old record in a project whose CRS changed since: the reload asks before moving holes", async () => {
  const first = await app();
  await first.dialogImport(asked("collar_tbl", "collars", collarMap, collarChoices));
  const project = { name: "Synthetic", epsg: 26910, crsSet: true }, held = inCrs(first.state.collars, 26910);
  const start = () => ({ collars: held.map((c) => ({ ...c })), project: { ...project }, dbImports: oldRecord(first.state.dbImports) });
  asks.said.length = 0; asks.answer = false;
  const no = await app(start());
  await no.reload();
  assert.equal(asks.said.length, 1, no.state.notices.join(" | "));
  assert.match(asks.said[0], /collar_tbl: move 2 hole\(s\) by up to [\d,.]+ m\? Check the CRS first\./);
  assert.deepEqual(places(no.state.collars), places(held), "declined: nothing moved");
  assert.match(no.state.notices.at(-1).text, /Nothing was imported/);
  asks.said.length = 0; asks.answer = true;
  const yes = await app(start());
  await yes.reload();
  assert.equal(asks.said.length, 1);
  assert.deepEqual(places(yes.state.collars).map((c) => c.slice(0, 3)), places(first.state.collars).map((c) => c.slice(0, 3)), "accepted: the table's values through the grid");
});

test("#5406 no question where nothing would move, or where the record holds the CRS", async () => {
  const first = await app();
  await first.dialogImport(asked("collar_tbl", "collars", collarMap, collarChoices));
  asks.said.length = 0; asks.answer = false;
  const same = await app({ collars: first.state.collars, dbImports: oldRecord(first.state.dbImports) });
  await same.reload();
  const changed = await app({ collars: inCrs(first.state.collars, 26910), project: { name: "Synthetic", epsg: 26910, crsSet: true }, dbImports: first.state.dbImports });
  await changed.reload();
  assert.deepEqual(asks.said, []);
});

test("#5406 reloading again gives the same coordinates: no shift or unit is applied twice", async () => {
  const one = await app();
  await one.dialogImport(asked("collar_tbl", "collars", collarMap, collarChoices));
  const want = places(one.state.collars);
  for (let k = 0; k < 3; k++) { await one.reload(); assert.deepEqual(places(one.state.collars), want, `reload ${k + 1}`); }
});
