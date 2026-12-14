// TASKS.csv #4674 — an id column that the header words do not name (Site_ID) was kept as text only when a zero-padded value ("0045")
// showed in its first 2,000 rows. Past them, "00042" and "42" were both read as the number 42, in the row, sliced and column readers,
// so two sites merged and an export wrote "42" twice. Synthetic ids only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTableText, parseTableTextSliced, parseTableColumns, toExportCsv, idLikeColumns } from "../src/lib/tabular.js";

// n alphanumeric ids, then the two spellings past the first 2,000 rows
const lateFile = (n = 2000, pad = "") => {
  const lines = ["Site_ID,x,y"];
  for (let i = 0; i < n; i++) lines.push(`K${i}${pad},${i},${i + 1}`);
  lines.push("00042,3,4", "42,5,6");
  return lines.join("\n") + "\n";
};
const ids = (rows) => rows.map((r) => r.Site_ID);

test("a zero-padded id past the first 2,000 rows keeps the column as text (row reader)", () => {
  const out = parseTableText(lateFile());
  const got = ids(out.rows).slice(-2);
  assert.deepEqual(got, ["00042", "42"]);
  assert.equal(new Set(ids(out.rows)).size, out.rows.length, "every site stays distinct");
  assert.equal(out.rows[0].x, 0, "the measurement columns stay numbers");
});

test("the sliced reader keeps both spellings too", async () => {
  // past 200,000 characters, so it is read in parts
  const text = lateFile(20000, "-SITE");
  assert.ok(text.length > 200_000);
  const out = await parseTableTextSliced(text);
  assert.deepEqual(ids(out.rows).slice(-2), ["00042", "42"]);
  assert.equal(out.rows.length, 20002);
});

test("the column reader keeps both spellings too", () => {
  const out = parseTableColumns(lateFile(), {});
  assert.ok(out, "read as columns");
  assert.deepEqual(ids(out.rows).slice(-2), ["00042", "42"]);
});

test("an export writes both spellings, and a join by id keeps them apart", () => {
  const { rows } = parseTableText(lateFile());
  const csv = toExportCsv(rows.slice(-2).map((r) => ({ Site_ID: r.Site_ID, x: r.x })));
  assert.deepEqual(csv.split(/\r?\n/), ["Site_ID,x", "00042,3", "42,5"]);
  const byId = new Map(rows.map((r) => [String(r.Site_ID), r]));
  assert.equal(byId.get("00042").x, 3);
  assert.equal(byId.get("42").x, 5);
});

test("an id seen inside the first rows still works, and a measurement column is not caught by a padded id elsewhere", () => {
  const text = "Site_ID,x,code\n0007,1,A\nK1,2,B\n" + Array.from({ length: 3000 }, (_, i) => `K${i + 2},${i},Q`).join("\n") + "\n42,5,0099\n";
  const set = idLikeColumns(text);
  assert.ok(set.has("Site_ID"));
  assert.ok(set.has("code"), "a late padded value in another column is found too");
  assert.ok(!set.has("x"));
  const out = parseTableText(text);
  assert.equal(out.rows.at(-1).code, "0099");
  assert.equal(out.rows.at(-1).x, 5);
});

test("a quoted file with a late padded id keeps it too", () => {
  const lines = ["Site_ID,x,note"];
  for (let i = 0; i < 2500; i++) lines.push(`K${i},${i},"a, b"`);
  lines.push('00042,3,"multi\nline"', "42,5,plain");
  const out = parseTableText(lines.join("\n"));
  assert.deepEqual(ids(out.rows).slice(-2), ["00042", "42"]);
});
