// TASKS.csv #4154 (review #4143) — a 52.9 MB airborne .xyz dropped on the 3D view froze the window 6.5 s (read whole: parseXYZ keeps all 37
// channels) before the column picker showed. From 8 MB an .xyz is streamed: its header and a sample choose the columns, and Import reads
// the kept columns in 1 MB slices. The streamed rows are the read-whole rows; a headerless file keeps the read-whole guesses. Synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Blob } from "node:buffer";
import { parseXYZ } from "../src/lib/geosoft.js";
import { streamXyzRows, headText } from "../src/lib/streamTable.js";

const g = readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");

function airborne(lines = 3, per = 4000, extra = 30) { // a Geosoft line file: a header, Line records, X Y and a value with extra channels
  const ch = Array.from({ length: extra }, (_, k) => `CH${k}`);
  const out = [`/ X Y TMI ${ch.join(" ")}`];
  for (let l = 0; l < lines; l++) {
    out.push(`Line ${1000 + 10 * l}`);
    for (let i = 0; i < per; i++) out.push([500000 + 10 * i, 6000000 + 100 * l, (55000 + Math.sin(i / 50) * 40).toFixed(2), ...ch.map((_, k) => (k * 1.5 + i).toFixed(1))].join(" "));
  }
  return out.join("\n") + "\n";
}

test("#4154: the streamed rows are the read-whole rows, read in 1 MB slices", async () => {
  const text = airborne(), blob = new Blob([text]);
  assert.ok(blob.size > 2 << 20, `${blob.size} bytes: more than one slice`);
  const whole = parseXYZ(text), head = parseXYZ(await headText(blob, 64 * 1024));
  assert.deepEqual(head.columns, whole.columns);
  let slices = 0;
  const s = await streamXyzRows(blob, { columns: head.columns, keep: ["X", "Y", "TMI"], every: 1, chunkBytes: 1 << 20, onProgress: () => slices++ });
  assert.ok(slices >= 2, `${slices} slices`);
  assert.equal(s.seen, whole.rows.length);
  for (const i of [0, 1, 3999, 4000, s.rows.length - 1]) {
    for (const k of ["X", "Y", "TMI"]) assert.equal(s.rows[i][k], whole.rows[i][k], `row ${i} ${k}`);
    assert.equal(String(s.rows[i]._line), String(whole.rows[i]._line));
  }
  const half = await streamXyzRows(blob, { columns: head.columns, keep: ["X", "Y", "TMI"], every: 2, chunkBytes: 1 << 20 });
  assert.equal(half.kept, Math.ceil(whole.rows.length / 2), "Keep 1 in 2");
});

test("#4154: a headerless .xyz streams by column position", async () => {
  const text = Array.from({ length: 3000 }, (_, i) => `${500000 + i} ${6000000 + i} ${1200 + i * 0.1} ${i % 7}`).join("\n") + "\n";
  const blob = new Blob([text]), head = parseXYZ(await headText(blob, 16 * 1024));
  assert.ok(head.headerless);
  const s = await streamXyzRows(blob, { columns: head.columns, keep: head.columns, chunkBytes: 32 * 1024 });
  assert.equal(s.seen, 3000);
  assert.deepEqual(head.columns.map((c) => s.rows[2999][c]), [502999, 6002999, 1499.9, 2999 % 7]);
});

test("#4154: an .xyz over 8 MB is streamed, with the read-whole column guesses", () => {
  assert.match(g, /const XYZ_STREAM_FROM_BYTES = 8e6;/);
  assert.match(g, /if \(file\.size > XYZ_STREAM_FROM_BYTES\) \{/);
  assert.match(g, /const \{ columns, rows: sample, headerless \} = parseXYZ\(head\);/);
  assert.match(g, /valueCol: g\.value \|\| onlyValueLeft\(columns, \[gx, gy, g\.z\]\.filter\(Boolean\), sample\), header:/);
  assert.match(g, /streamXyzRows\(st\.file, \{ columns: st\.columns, keep, every: st\.keepEvery, onProgress, signal, chunkBytes: 1 << 20 \}\)/);
});
