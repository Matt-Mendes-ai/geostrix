// TASKS.csv #4793 — .dbf field names are cut to 10 characters: columns that collide get their own names, and no value is lost.
import test from "node:test";
import assert from "node:assert/strict";
import { buildShapefileZip, parseShapefileZip } from "../src/lib/shapefile.js";

const roundTrip = async (names) => {
  const attributes = Object.fromEntries(names.map((n, i) => [n, i + 1]));
  const zip = buildShapefileZip({ epsg: 3156, baseName: "t", geomType: "point", features: [{ geometry: [[500000, 6000000]], attributes }] });
  const { features } = await parseShapefileZip(zip);
  return features[0].attributes;
};
const check = async (names) => {
  const got = await roundTrip(names), keys = Object.keys(got);
  assert.equal(keys.length, names.length, keys.join(" "));
  assert.ok(keys.every((k) => k.length <= 10));
  assert.equal(new Set(keys.map((k) => k.toUpperCase())).size, keys.length);
  assert.deepEqual(Object.values(got), names.map((_, i) => i + 1), "every value, in its column's order");
  return keys;
};

test("12 and 120 colliding names keep every value", async () => {
  for (const n of [12, 120]) await check(Array.from({ length: n }, (_, i) => `sample_code_${i}`));
});

test("a column whose own name looks like a suffixed one keeps it", async () => {
  const keys = await check(["abcdefghijX", "abcdefghijY", "abcdefgh_1"]);
  assert.equal(keys[2], "ABCDEFGH_1");
  assert.equal(keys[0], "ABCDEFGHIJ");
  assert.deepEqual(await check(["au", "AU", "au_1"]), ["AU", "AU_2", "AU_1"]);
});
