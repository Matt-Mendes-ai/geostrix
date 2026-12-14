// TASKS.csv #4682 (audit GS-55) — a point survey of 2,000+ rows is stored as columns; Float32 merged large fiducials
// (16777216 and 16777217 both came back 16777216). All data here is synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { compactPointRows, expandPointRows } from "../src/lib/compactRows.js";
import { rowsToGeophysPoints } from "../src/lib/geophysColumns.js";
import { payloadFromFields, projectPartsSliced, joinParts, emptyFields, fieldsFromPayload, EMPTY_LAYERS } from "../src/lib/projectFields.js";

const table = (n, fid, extra = {}) => rowsToGeophysPoints(
  Array.from({ length: n }, (_, i) => ({ E: 500000 + i, N: 6200000 + (i % 40), V: 56000 + (i % 100), F: fid(i), ...extra })),
  { x: "E", y: "N", value: "V", fid: "F", z: "Z" });
const reopen = (rows) => expandPointRows(JSON.parse(JSON.stringify(compactPointRows(rows))));

test("#4682 large fiducials survive on both sides of the column threshold, and still join", () => {
  for (const n of [1999, 2000, 2001]) {
    const rows = table(n, (i) => 16777216 + i);
    const back = reopen(rows);
    assert.deepEqual(back.map((r) => r.fid), rows.map((r) => r.fid), `${n} rows`);
    const byFid = new Map(back.map((r) => [r.fid, r]));
    assert.equal(byFid.size, n, `${n} rows: distinct`);
    for (const r of rows) assert.equal(byFid.get(r.fid).x, r.x);
  }
});

test("#4682 decimal fiducials come back exact; mixed text and numbers keep their type", () => {
  const rows = table(2000, (i) => (i === 3 ? "L1-7" : i === 4 ? "" : 1000 + i / 10));
  const back = reopen(rows);
  assert.deepEqual(back.map((r) => r.fid), rows.map((r) => r.fid));
  assert.equal("fid" in back[4], false);
});

test("#4682 small whole fiducials are stored as before (the smaller columns)", () => {
  const c = compactPointRows(table(2000, (i) => i));
  assert.ok(c.cols.fid);
  assert.equal(c.cols64, undefined);
});

test("#4682 a survey with no elevation at all keeps z null", () => {
  const rows = table(2000, (i) => i);
  assert.equal(rows[0].z, null);
  const back = reopen(rows);
  assert.ok(back.every((r) => r.z === null));
  const noZ = rows.map(({ z, ...r }) => r); // rows that never had a z gain none
  assert.ok(reopen(noZ).every((r) => !("z" in r)));
});

test("#4682 the project file and the autosave's sliced build keep them too", async () => {
  const live = { ...emptyFields(), layers: { ...EMPTY_LAYERS, geophys_pts: table(2000, (i) => 16777216 + i) } };
  const want = live.layers.geophys_pts.map((r) => r.fid);
  const sliced = joinParts(await projectPartsSliced({ ...live, layers: { ...live.layers, geophys_pts: [...live.layers.geophys_pts] } }));
  for (const text of [JSON.stringify(payloadFromFields(live)), sliced]) {
    const f = fieldsFromPayload(JSON.parse(text), "t.geostrix.json");
    assert.deepEqual(f.layers.geophys_pts.map((r) => r.fid), want);
  }
});
