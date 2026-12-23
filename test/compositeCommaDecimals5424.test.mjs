// TASKS.csv #5424 — composite on import of a decimal-comma file: the commas were converted after the compositor had read the rows, so '1,5' was text
// to it: one cell's value stood for the mean, and a row whose From was '0,5' was left out. The comma and the point version of one table have to
// give the same composites, by both readers. Made-up holes and values.
import test from "node:test";
import assert from "node:assert/strict";
import { parseTableText, parseTableChunks } from "../src/lib/tabular.js";

const comp = { hole: "Hole", from: "From", to: "To", lengthM: 3 }, opts = { composite: comp };
const pieces = (t, size) => { const b = new TextEncoder().encode(t), out = []; for (let i = 0; i < b.length; i += size) out.push(b.subarray(i, i + size)); return out; };
const comma = (t) => t.replace(/(\d)\.(\d)/g, "$1,$2");
const plain = (o) => JSON.parse(JSON.stringify(o.rows));

test("the reported table: the mean over 0.5-3 m, and no row left out", async () => {
  const csv = "Hole;From;To;Au\nH1;0,5;1;1,5\nH1;1;2;4,5\nH1;2;3;2,5\n";
  for (const o of [parseTableText(csv, opts), await parseTableChunks(pieces(csv, 7), opts)]) {
    assert.deepEqual(plain(o), [{ Hole: "H1", From: 0.5, To: 3, Au: (0.75 + 4.5 + 2.5) / 2.5 }]);
    assert.equal(o.composited.skipped, 0); assert.match(o.note, /Comma decimals detected .* 4 value\(s\) across 2 column\(s\) \(From, Au\)/);
  }
});

test("comma and point versions agree, both readers: limits, negative codes, quoted cells, a tab file", async () => {
  let s = 5424; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const rows = [];
  for (const h of ["H1", "H2", "H3"]) for (let a = 0.5; a < 40; ) { const b = a + [0.5, 1, 1.5][Math.floor(rnd() * 3)], u = rnd(); rows.push([h, a.toFixed(1), b.toFixed(1), u < 0.2 ? "<0.05" : u < 0.3 ? "-0.005" : u < 0.35 ? "-999" : u < 0.4 ? ">10.5" : (rnd() * 9).toFixed(2), rnd() < 0.5 ? "BAS" : "AND"]); a = b; }
  const text = (d, f = (v) => v) => ["Hole,From,To,Au,Lith".split(","), ...rows].map((r) => r.map(f).join(d)).join("\n") + "\n";
  const want = plain(parseTableText(text(","), opts));
  assert.ok(want.length > 40 && want.some((r) => String(r.Au).startsWith("<")));
  const files = { semicolon: comma(text(";")), tab: comma(text("\t")), quoted: text(",", (v) => (/\d\.\d/.test(v) ? `"${comma(v)}"` : v)) };
  for (const [name, t] of Object.entries(files)) {
    assert.deepEqual(plain(parseTableText(t, opts)), want, name);
    for (const size of [64, 1 << 20]) assert.deepEqual(plain(await parseTableChunks(pieces(t, size), opts)), want, `${name} ${size}`);
    assert.deepEqual(plain(await parseTableChunks(() => pieces(t, 100), opts)), want, `${name} read anew`);
    assert.deepEqual(plain(await parseTableChunks((async function* () { yield* pieces(t, 100); })(), opts)), want, `${name} a stream`);
  }
});

test("a comma met only in a later part still counts for the whole file", async () => {
  const rows = ["Hole;From;To;Au"];
  for (let i = 0; i < 40000; i++) rows.push(`H${Math.floor(i / 100)};${i % 100};${i % 100 + 1};${i === 39990 ? "0,5" : 2}`);
  const t = rows.join("\n"); assert.ok(t.length > 1.5 * (256 << 10));
  const a = parseTableText(t, opts), b = await parseTableChunks(() => pieces(t, 100000), opts);
  assert.deepEqual(plain(b), plain(a)); assert.ok(b.parts > 1); assert.equal(a.rows.length, 400 * 34); assert.equal(a.rows.filter((r) => r.Au !== 2).length, 1);
});

test("the reader's rule stays: '1,234' alone is not proof, and a point file is read once", async () => {
  const amb = "Hole;From;To;Mass\nH1;0;1;1,234\nH1;1;2;1,234\nH1;2;3;2,500\n";
  for (const o of [parseTableText(amb, opts), await parseTableChunks([new TextEncoder().encode(amb)], opts)]) { assert.equal(o.rows[0].Mass, "1,234"); assert.match(o.note, /thousands separator/); }
  let reads = 0; const pt = "Hole;From;To;Au\nH1;0.5;1;1.5\nH1;1;3;2\n";
  assert.equal((await parseTableChunks(() => { reads++; return pieces(pt, 9); }, opts)).rows.length, 1); assert.equal(reads, 1);
});
