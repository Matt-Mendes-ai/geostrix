// TASKS.csv #5741 — a GOCAD VSet of a point layer wrote only the first 24 numeric columns, without a word. All of them are written: GeoStrix's
// own reader, and the format, take any number. The message names the first of a long list. Made-up points only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { vectorGocadText } from "../src/lib/viewer/vectorGocad.js";
import { parseGocad } from "../src/lib/gocad.js";

const names = Array.from({ length: 70 }, (_, i) => `E${i + 1}`);
const features = [1, 2].map((n) => ({ geometry: [[500000 + n, 6000000, 100]], attributes: Object.fromEntries(names.map((k, i) => [k, n * 1000 + i])) }));

test("#5741 every numeric column is written, and read back", () => {
  const out = vectorGocadText({ features, geomType: "point" }, { label: "Soils", epsg: 32609 });
  assert.deepEqual(out.properties, names);
  const [obj] = parseGocad(out.text);
  assert.deepEqual(obj.properties, names);
  assert.equal(obj.points.length, 2);
  assert.equal(obj.points[1].values[69], 2069);
});

test("#5741 the message names no more than 24 of them", () => {
  const src = readFileSync(new URL("../src/modules/viewer/vectorExport.js", import.meta.url), "utf8");
  assert.match(src, /props: g\.properties\.slice\(0, 24\)\.join\(", "\) \+ \(g\.properties\.length > 24 \? ", …" : ""\)/);
});
