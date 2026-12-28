// TASKS.csv #4237 (Kendal review) — the .xyz readers and tie lines. parseXYZ reads 'Tie nnnn' as a header and keeps the type (#4158 (9)); the streamed reader
// (streamXyzRows, files over 8 MB since #4154) matched 'Tie' but dropped the type, so 'Tie 10040' and traverse 'Line 10040' were one line. Both readers now give the
// same ids, and the survey card says traverse and tie lines apart. Synthetic file.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseXYZ } from "../src/lib/geosoft.js";
import { streamXyzRows } from "../src/lib/streamTable.js";
import { surveyStats } from "../src/lib/geophysSurveyTools.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // #5947
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const text = ["/ X Y TMI", "Line 10040", "500000 6000000 57001", "500010 6000000 57002", "Line 500.2", "500000 6000100 57003",
  "Tie 10040", "500005 6000050 57004", "500005 6000060 57005", "Tie 10010.1", "500015 6000050 57006", ""].join("\n");

test("#4237 both readers: six readings, the tie lines typed and apart from the traverse of the same number", async () => {
  const whole = parseXYZ(text);
  assert.equal(whole.rows.length, 6);
  assert.deepEqual([...new Set(whole.rows.map((r) => r._line))], ["10040", "500.2", "Tie 10040", "Tie 10010.1"]);
  const blob = new Blob([text]);
  const st = await streamXyzRows(blob, { columns: whole.columns, chunkBytes: 16 });
  assert.equal(st.seen, 6);
  assert.deepEqual(st.rows.map((r) => r._line), whole.rows.map((r) => r._line), "the streamed reader gives the same ids");
});

test("#4237 the card counts traverse and tie lines apart", () => {
  const pts = parseXYZ(text).rows.map((r) => ({ _src: "mag", x: r.X, y: r.Y, value: r.TMI, line: r._line }));
  const [s] = surveyStats(pts);
  assert.deepEqual([s.lines, s.ties], [4, 2]);
  const g = geophysicsSource();
  assert.equal((g.match(/sv\.ties \? tr\(", \{n\} traverse and \{m\} tie lines", \{ n: sv\.lines - sv\.ties, m: sv\.ties \}\)/g) || []).length, 1); // #5947: one line for a survey with and without values
});
