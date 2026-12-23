// TASKS.csv #5427 — a ';' or tab file whose columns are mostly whole numbers: '10,5' stayed text in From / To, X or a survey depth, and the import left
// the row out. The comma and the point version of a table have to be read the same, by both readers. Made-up holes and values.
import test from "node:test";
import assert from "node:assert/strict";
import { parseTableText, parseTableChunks } from "../src/lib/tabular.js";

const plain = (o) => JSON.parse(JSON.stringify(o.rows));
const pieces = (t, n) => { const b = new TextEncoder().encode(t), out = []; for (let i = 0; i < b.length; i += n) out.push(b.subarray(i, i + n)); return out; };
const both = async (t, opts = {}) => [parseTableText(t, opts), await parseTableChunks(pieces(t, 11), opts)];
const col = (o, k) => plain(o).map((r) => r[k]);
const TABLES = {
  collars: "Hole;East;North;Elev;Depth\nDH-23-001;500000;6200000;812;12\nDH-23-002;500050;6200000;815;12\nDH-23-003;500100,5;6200000;820,5;12\nDH-23-004;500150;6200000;818;12,5\n",
  survey: "Hole;Depth;Azimuth;Dip\nDH-23-001;0;90;-60\nDH-23-001;6;91;-60\nDH-23-001;10,5;92;-61,5\n",
  litho: "Hole;From;To;Lith\nDH-23-001;0;1;BAS\nDH-23-001;1;2;BAS\nDH-23-001;2;3;AND\nDH-23-001;3;10,5;AND\nDH-23-001;10,5;12;TUF\n",
  assays: "Hole;From;To;Au_ppm;Cu_ppm\nDH-23-001;0;1;1,5;100\nDH-23-001;1;2;<0,05;120\nDH-23-001;2;3;2,25;90\nDH-23-001;3;10,5;0,8;110,5\nDH-23-001;10,5;12;ND;95\n",
};

for (const [name, t] of Object.entries(TABLES)) test(`${name}: comma and point versions are read the same, ';' and tab, both readers`, async () => {
  const want = plain(parseTableText(t.replace(/(\d),(\d)/g, "$1.$2")));
  for (const file of [t, t.replaceAll(";", "\t")]) for (const o of await both(file)) { assert.deepEqual(plain(o), want); assert.match(o.note, /Comma decimals detected/); }
});

test("a composite on import keeps those rows too", async () => {
  const opts = { composite: { hole: "Hole", from: "From", to: "To", lengthM: 3 } }, t = TABLES.assays, want = plain(parseTableText(t.replace(/(\d),(\d)/g, "$1.$2"), opts));
  for (const o of await both(t, opts)) { assert.deepEqual(plain(o), want); assert.equal(o.composited.skipped, 0); }
});

test("three digits after the comma: decimal once the file shows one, otherwise left and said", async () => {
  for (const o of await both("Hole;From;To;Au\nH1;0;1;1,5\nH1;1;2;2,5\nH1;2;10,125;4,5\n")) assert.deepEqual(col(o, "To"), [1, 2, 10.125]);
  for (const o of await both("Hole;X;Y\nH1;500;1\nH2;600;2\nH3;1,250;3\n")) { assert.deepEqual(col(o, "X"), [500, 600, "1,250"]); assert.match(o.note, /1,250/); }
});

test("kept as text: lists, two commas, code columns, ids", async () => {
  const t = "Hole;Batch;Codes;Big;Mixed;Au\n10,5;10,12;3;1,234,567;A1;1,5\n11;12;4,5,6;1;B2;2,5\n12;13;7;2;10,5;0,4\n13;14;8,9;3;C;1\n";
  for (const o of await both(t)) {
    assert.equal(col(o, "Hole")[0], "10,5"); assert.equal(col(o, "Batch")[0], "10,12"); assert.deepEqual(col(o, "Codes"), [3, "4,5,6", 7, "8,9"]);
    assert.equal(col(o, "Big")[0], "1,234,567"); assert.equal(col(o, "Mixed")[2], "10,5"); assert.deepEqual(col(o, "Au"), [1.5, 2.5, 0.4, 1]);
  }
});

test("code columns stay text, a density or a trace-element column does not", async () => {
  for (const o of await both("Hole;Codes;Rock_density;Au\nH1;10,12;2,7;tr\nH1;10,14;2,65;tr\nH1;11,12;3;0,5\nH1;12;2,8;tr\n")) {
    assert.deepEqual(col(o, "Codes"), ["10,12", "10,14", "11,12", 12]); assert.deepEqual(col(o, "Rock_density"), [2.7, 2.65, 3, 2.8]); assert.deepEqual(col(o, "Au"), ["tr", "tr", 0.5, "tr"]);
  }
});

test("a depth beside a code name is a depth", async () => {
  for (const o of await both("Hole;Zone_From;Zone_To\nH1;0;1\nH1;1;2\nH1;2;10,5\n")) assert.deepEqual(col(o, "Zone_To"), [1, 2, 10.5]);
});

test("a comma-separated file is judged as before: whole numbers count against a quoted comma", async () => {
  for (const o of await both('Hole,From,To\nH1,0,1\nH1,1,2\nH1,2,"10,5"\n')) assert.deepEqual(col(o, "To"), [1, 2, "10,5"]);
});
