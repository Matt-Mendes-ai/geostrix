// TASKS.csv #5326 (data-loss review, finding 14) — a point survey of 2,000+ rows kept about 7 digits: absolute gravity moved by 0.03 mGal. All data here is synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { compactPointRows, expandPointRows } from "../src/lib/compactRows.js";
import { withoutBadCounts } from "../src/lib/storedCounts.js";
import { f32ToB64 } from "../src/lib/base64.js";
import { payloadFromFields, projectPartsSliced, joinParts, emptyFields, fieldsFromPayload, EMPTY_LAYERS } from "../src/lib/projectFields.js";

const dp = (v, d) => Number(v.toFixed(d)); // as parsed from a file's text
const table = (n, f) => Array.from({ length: n }, (_, i) => ({ x: dp(500000.37 + i * 12.51, 2), y: dp(6200000.04 + (i % 40) * 25.3, 2), z: dp(1234.567 + (i % 7), 3), value: dp(980123.456 + i * 0.001, 3), ...f?.(i) }));
const reopen = (rows) => expandPointRows(JSON.parse(JSON.stringify(compactPointRows(rows))));

test("#5326 gravity, UTM coordinates and elevations come back exact at 2,000 rows and more", () => {
  for (const n of [1999, 2000, 2001]) assert.deepEqual(reopen(table(n)), table(n), `${n} rows`);
});
test("#5326 computed values, gaps and large negatives come back exact", () => {
  const rows = table(2000, (i) => ({ value: i === 5 ? -99999.125 : Math.sin(i) * 1e5, zAgl: i % 3 ? 30 + i / 7 : undefined }));
  rows.forEach((r) => { if (r.zAgl === undefined) delete r.zAgl; });
  delete rows[7].value; rows[8].z = null;
  assert.deepEqual(reopen(rows), rows);
});
test("#5326 a file's decimals take no more room than before", () => {
  const rows = table(2000), c = compactPointRows(rows), old = f32ToB64(new Float32Array(2000)).length;
  for (const k of ["x", "y", "z", "value"]) assert.equal((c.cols[k] || c.dec[k].b64).length, old, k);
  assert.equal(c.cols64, undefined);
});
test("#5326 a file from before (Float32 columns) still opens, and saves again as it was", () => {
  const old = { __compactRows: 1, n: 2, base: [500000, 6200000], cols: { x: f32ToB64([0, 1.5]), y: f32ToB64([0, 2]), value: f32ToB64([980123.456, 1]) }, text: {} };
  const rows = expandPointRows(old);
  assert.equal(rows[0].value, Math.fround(980123.456));
  assert.equal(rows[1].x, 500001.5);
  assert.equal(compactPointRows(rows), rows, "under the threshold");
});
test("#5326 the project file and the autosave's sliced build keep them exact; a cut column is caught", async () => {
  const live = { ...emptyFields(), layers: { ...EMPTY_LAYERS, geophys_pts: table(2000, (i) => ({ zAgl: Math.PI * i })) } };
  const want = live.layers.geophys_pts.map((r) => ({ ...r }));
  const sliced = joinParts(await projectPartsSliced({ ...live, layers: { ...live.layers, geophys_pts: [...live.layers.geophys_pts] } }));
  for (const text of [JSON.stringify(payloadFromFields(live)), sliced]) {
    assert.deepEqual(fieldsFromPayload(JSON.parse(text), "t.geostrix.json").layers.geophys_pts, want);
    for (const cut of [(p) => { p.dec.value.b64 = p.dec.value.b64.slice(0, -8); }, (p) => { p.cols64.zAgl = p.cols64.zAgl.slice(0, -16); }]) {
      const payload = JSON.parse(text); cut(payload.layers.geophys_pts);
      assert.ok(!withoutBadCounts(payload).layers?.geophys_pts?.__compactRows, "a short column is not decoded");
    }
  }
});
