// TASKS.csv #4247 (Kendal review) — a Geosoft line file with no channel-name line (32 columns under 'Line' / 'Tie' headers, a clock time among them) was refused by every door:
// the headerless fallback (#3737) took 3 to 12 plain numbers only. Under a line header it now takes up to 64 columns, '*' nulls and clock times, names them Column 1 …,
// and the picker shows each column's range. Synthetic file.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseXYZ } from "../src/lib/geosoft.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const row = (i) => Array.from({ length: 32 }, (_, k) => (k === 2 ? `16:51:${String(10 + i).padStart(2, "0")}.20` : k === 5 && i === 1 ? "*" : k === 29 ? 500000 + i * 10 : k === 31 ? 6000000 + i * 5 : k + i / 10)).join(" ");

test("#4247 32 unnamed columns under a Line header: Column 1 … Column 32, clock times and '*' read", () => {
  const r = parseXYZ(["Line 10", row(0), row(1), "Tie 20", row(2), ""].join("\n"));
  assert.equal(r.headerless, true);
  assert.equal(r.columns.length, 32);
  assert.deepEqual([r.columns[0], r.columns[31]], ["Column 1", "Column 32"]);
  assert.equal(r.rows.length, 3);
  assert.equal(r.rows[1]["Column 6"], null, "a '*' is a null");
  assert.equal(r.rows[0]["Column 3"], 16 * 3600 + 51 * 60 + 10.2, "a clock time is seconds of the day");
  assert.equal(r.rows[2]["Column 30"], 500020);
  assert.deepEqual(r.rows.map((x) => x._line), ["10", "10", "Tie 20"]);
});

test("#4247 with no line header the old rule holds: 3 to 12 plain numbers", () => {
  assert.throws(() => parseXYZ([row(0), row(1)].join("\n")), /No column header line found/);
  assert.equal(parseXYZ("1 2 3\n4 5 6\n").headerless, true);
});

test("#4247 the picker shows a nameless column's range", () => {
  const g = read("../src/modules/GeophysicsModule.jsx");
  assert.ok(g.includes("if (!cols.some((c) => /^Column \\d+$/.test(c))) return null;"));
  assert.ok(g.includes("{xyzPending.columns.map((c) => <option key={c} value={c}>{xyzRanges?.[c] ? `${c} (${xyzRanges[c]})` : c}</option>) /* #4247 */}"));
});

// found live: the nameless 32-column file then met the point door's EM check (#3804), which read 'Column 1' … 'Column 32' as 32 decay gates
test("#4247 a nameless table is not judged EM by GeoStrix's own column names", async () => {
  const { emPointRefusal } = await import("../src/lib/boreholeEm.js");
  const cols = Array.from({ length: 32 }, (_, i) => `Column ${i + 1}`);
  assert.equal(emPointRefusal("syn.xyz", cols, []), null);
  assert.match(emPointRefusal("syn.xyz", ["X", "Y", ...Array.from({ length: 20 }, (_, i) => `CH${i + 1}`)], []) || "", /multi-channel EM file/, "named gates still are");
});
