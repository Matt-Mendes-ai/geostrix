// TASKS.csv #6020 — a duplicate pair with a '<x' or '>x' side was judged by its stored number (half the limit, or the limit): '<100' with 80 failed at 46 %, though 80 with
// 80 is possible, and a pair with '>100' was dropped (surface) or called over range (drill), even against 10. The ranges decide now. Made-up results.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { duplicatePair, pairVerdict, pairSide, pairRpd, duplicatePairs, duplicateSummary } from "../src/lib/qaqc.js";
import { duplicatePairsSurface, duplicateStats, qcFromCertificates, addCertificateRecords } from "../src/lib/surfaceQaqc.js";
import { qaqcDuplicateRows } from "../src/lib/analysisExports.js";
import { surfaceQaqcRows } from "../src/lib/tableExports.js";

const read = (t) => (typeof t === "number" ? [t, null] : t[0] === "<" ? [Number(t.slice(1)) / 2, "<"] : [Number(t.slice(1)), ">"]);
const pair = (a, b, floor) => duplicatePair(...read(a), ...read(b), floor), said = (a, b, floor, lim = 30) => pairVerdict(pair(a, b, floor), lim);
// every value the ranges allow, tried one by one: the answer the rule must give
const tried = (a, b, lim) => {
  const list = (t) => { const [v, q] = read(t); return !q ? [v] : q === "<" ? [...Array.from({ length: 400 }, (_, i) => (2 * v * i) / 400), 2 * v * (1 - 1e-9)] : [...Array.from({ length: 400 }, (_, i) => v * (1 + 1e-9 + i / 100)), 1e9]; };
  let pass = 0, fail = 0;
  for (const x of list(a)) for (const y of list(b)) { const r = x === y ? 0 : (200 * Math.abs(x - y)) / (x + y); if (r > lim) fail++; else pass++; }
  return !pass ? "fail" : !fail ? "pass" : "unresolved";
};

test("the ranges decide: against every value tried, both ways round", () => {
  for (const [a, b] of [["<100", 80], ["<100", 135], ["<100", 136], ["<100", 400], [">100", 80], [">100", 70], [">100", 10], [">100", 300], ["<10", "<10"], ["<10", ">100"], [">100", ">200"], ["<10", "<500"], [100, 120], [100, 140], ["<100", ">100"]])
    for (const lim of [10, 30]) for (const [x, y] of [[a, b], [b, a]]) assert.equal(said(x, y, 0, lim), tried(x, y, lim), `${x} with ${y}, limit ${lim}`);
  assert.deepEqual([said("<100", 80), said("<100", 400), said(">100", 10), said(">100", 300)], ["unresolved", "fail", "fail", "unresolved"]);
});

test("the pair floor stays, by the stored values; a '>' side can be over it", () => {
  assert.equal(said("<1", 2, 10), null); assert.equal(said(2, 3, 10), null);
  assert.equal(said(">2", 3, 10), "unresolved", "its mean may be over the floor"); assert.equal(said(">100", 10, 10), "fail");
});

test("written as reported, with the least RPD the ranges allow", () => {
  const p = pair("<100", 400);
  assert.deepEqual([pairSide(p, 1), pairSide(p, 2), pairRpd(p, 30, 1)], ["<100", 400, "≥ 120.0"]);
  assert.equal(pairRpd(pair("<100", 80), 30, 1, "?"), "?"); assert.equal(pairRpd(pair(100, 120), 30, 1), "18.2");
});

const u = { Au: "ppm" }, res = (t) => { const [v, q] = read(t); return { values: { Au: v }, ...(q ? { qualifiers: { Au: q } } : {}) }; };
const drill = (a, b, how = "parent") => duplicatePairs([{ hole_id: "H", from: 0, to: 1, sample_id: "P", ...res(a) }, how === "repeat" ? { hole_id: "H", from: 0, to: 1, sample_id: "Q", ...res(b) } : { hole_id: "H", from: 0, to: 1, sample_id: "D", sample_type: "field dup", parent_id: "P", ...res(b) }], "Au", u, undefined, { repeatedIntervals: how === "repeat" });

test("the drill window: counted apart, out of the percentages, and said in the file", () => {
  const all = [...drill("<100", 80), ...drill(">100", 10), ...drill(100, 101), ...drill("<100", 80, "repeat")];
  const s = duplicateSummary(all, { field: 30, unknown: 20 });
  assert.deepEqual([s.used, s.within, s.unresolved, s.below, s.pctWithin], [2, 1, 2, 0, 50]);
  const rows = qaqcDuplicateRows(all, { field: "field", unknown: "type not stated" }, () => 30);
  assert.deepEqual(rows.map((r) => [r.original_value, r.duplicate_value, r.rpd_pct, r.counted, r.within_limit]), [["<100", 80, "", false, "can't be judged"], [">100", 10, "≥ 163.64", true, false], [100, 101, "1.00", true, true], ["<100", 80, "", false, "can't be judged"]]);
  const p = readFileSync(new URL("../src/components/QAQCPanel.jsx", import.meta.url), "utf8");
  assert.match(p, /S\.unresolved > 0 && .*\{n\} can't be judged/); assert.ok(!/S\.over/.test(p));
});

const surf = (t) => { const [v, q] = read(t); return { values: { Au: v }, ...(q === "<" ? { bdl: ["Au"] } : q ? { over: ["Au"] } : {}) }; };
const dupOf = (t, more = {}) => ({ kind: "duplicate", sample_id: "D", parent_id: "P", dupType: "field", batch: "B", ...surf(t), ...more });

test("the surface window by the same rule: a project sample, two that name each other, a certificate's original", () => {
  const one = (a, b) => duplicatePairsSurface([dupOf(b)], [{ sample_id: "P", ...surf(a) }], "Au", u)[0];
  for (const [a, b] of [["<100", 80], [80, "<100"], ["<100", 400], [">100", 10], [10, ">100"], [">100", 300], [100, 120]]) assert.equal(one(a, b).unresolved ? "unresolved" : one(a, b).fails ? "fail" : "pass", said(a, b), `${a} with ${b}`);
  const mutual = duplicatePairsSurface([{ ...dupOf(">100"), sample_id: "A", parent_id: "B1" }, { ...dupOf(300), sample_id: "B1", parent_id: "A" }], [], "Au", u);
  assert.deepEqual([mutual.length, mutual[0].unresolved, mutual[0].over1], [1, true, true]);
  const all = Object.assign([one("<100", 80), one(">100", 10), one(100, 101)]), st = duplicateStats(all);
  assert.deepEqual([st.n, st.used, st.within, st.unresolved], [3, 2, 1, 1]);
  const rows = surfaceQaqcRows({ batches: [], stds: [], blanks: [], pairs: all, symbol: "Au", unit: "ppm", blankLimit: 1 });
  assert.deepEqual(rows.map((r) => [r.original, r.duplicate, r.rpd_pct, r.result]), [["<100", 80, "", "can't be judged"], [">100", 10, "≥ 163.6", "over RPD limit"]]);
});

test("a certificate's '<' original keeps its mark, also when the certificate is added again", () => {
  const cert = (file, rows, type) => ({ meta: { certificate: "C1", file, ...(type ? { type } : {}) }, columns: [{ header: "Au", symbol: "Au", unit: "ppm" }], rows });
  const parsed = [cert("a.csv", [{ sample_id: "R-1", Au: "<100" }, { sample_id: "R-1-DUP", Au: "80" }])];
  const { records } = qcFromCertificates(parsed, [], u), d = records.find((r) => r.kind === "duplicate");
  assert.ok(d, "a duplicate by its name"); assert.deepEqual(d.origBdl, ["Au"]);
  assert.equal(duplicatePairsSurface(records, [], "Au", u)[0].unresolved, true);
  const old = records.map(({ origBdl, ...r }) => r);
  assert.deepEqual(addCertificateRecords(old, records).records.find((r) => r.kind === "duplicate").origBdl, ["Au"]);
});
