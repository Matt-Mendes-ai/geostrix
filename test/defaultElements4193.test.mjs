// TASKS.csv #4193 — the multi-element defaults were "the first complete columns": the Anomaly score ticked Al Ba Ca Co Cr Cu Fe K Mg Mn P S (the file's order, alphabetical) and left out Mo, Zn,
// Pb and Ag, which pass the same test; Domains ticked all 49 rock elements, rhenium (67 % on the floor) and a calculated K2O + Na2O among them. Equals are now ordered by the spread of
// their log values, and Domains has the Anomaly score's floor rule and leaves calculated columns unticked. SYNTHETIC rows.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { defaultMcdElements } from "../src/lib/mcd.js";
import { defaultDomainElements } from "../src/lib/geochemDomains.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
// 60 complete samples; the order of the columns is the file's: rock-forming elements first, in alphabetical order, then the ore-related ones
const N = 60;
const rockSyms = ["Al", "Ba", "Ca", "Co", "Cr", "Fe", "K", "Mg", "Mn", "P"], oreSyms = ["Cu", "Mo", "Pb", "Zn", "Ag"];
const val = (i, k, spread) => Math.exp(Math.log(100 * (k + 1)) + spread * Math.sin(i * (k + 2) * 1.37)); // lognormal-ish: ln sd about spread / sqrt 2
const rows = Array.from({ length: N }, (_, i) => ({ values: { ...Object.fromEntries(rockSyms.map((s, k) => [s, val(i, k, 0.15)])), ...Object.fromEntries(oreSyms.map((s, k) => [s, val(i, k + 10, 1.4)])) } }));
const els = [...rockSyms, ...oreSyms].map((symbol) => ({ symbol }));

test("equals are ordered by the spread of their log values, not by the file's order: the cut at 12 keeps the five ore elements, not the first twelve columns", () => {
  const d = defaultMcdElements(rows, els, { max: 8 }); // n / 5 = 12 would not bind: ask for 8
  assert.equal(d.length, 8);
  for (const s of oreSyms) assert.ok(d.includes(s), `${s} (wide spread) is in the defaults though it comes last in the file`);
  assert.ok(!d.includes("P") && !d.includes("Mn"), "the narrowest, last-but-one rock elements are not");
  // the old rule: the file's first eight
  assert.deepEqual(els.slice(0, 8).map((e) => e.symbol), ["Al", "Ba", "Ca", "Co", "Cr", "Fe", "K", "Mg"]);
});

test("completeness and detection still come before spread; the file's order only decides what is still equal", () => {
  const partial = rows.map((r, i) => ({ values: { ...r.values, Mo: i % 3 ? r.values.Mo : null } })); // Mo on 2 / 3 of the rows: under the 90 % share
  assert.ok(!defaultMcdElements(partial, els, { max: 15 }).includes("Mo"));
  // two columns with the SAME spread keep the file's order
  const twin = Array.from({ length: 50 }, (_, i) => ({ values: { A: 10 + (i % 7), B: 10 + (i % 7), C: 10 + (i % 7) } }));
  assert.deepEqual(defaultMcdElements(twin, ["A", "B", "C"].map((symbol) => ({ symbol }))), ["A", "B", "C"]);
  const bdl = rows.map((r, i) => ({ ...r, qualifiers: { Cu: i < 40 ? "<" : "" } })); // Cu 2 / 3 below detection: out
  assert.ok(!defaultMcdElements(bdl, els, { max: 15 }).includes("Cu"));
});

test("Domains ticks assayed elements that are not mostly on the floor: a calculated column and a floored element are left unticked (but can be ticked by hand)", () => {
  const units = { Cu: "ppm", Zn: "ppm", Re: "ppb", Alk: "%" };
  const samples = Array.from({ length: 40 }, (_, i) => ({ sample_id: `S${i}`, medium: "rock chip", x: i, y: 0, values: { Cu: 100 + i, Zn: 50 + 2 * i, Re: i < 27 ? 0.5 : 0.5 + (i - 26) * 0.1, Alk: 4 + (i % 5) * 0.1 } }));
  const elements = [{ symbol: "Cu", unit: "ppm" }, { symbol: "Zn", unit: "ppm" }, { symbol: "Re", unit: "ppb" }, { symbol: "Alk", unit: "%", calculated: { expr: "K2O + Na2O" } }];
  const d = defaultDomainElements(samples, elements, units);
  assert.deepEqual(d, ["Cu", "Zn"], "Re: 27 of 40 results on one floor value (67 %); Alk is calculated");
  assert.deepEqual(defaultDomainElements(samples, elements.slice(0, 2), units), ["Cu", "Zn"], "without those two nothing changes");
});

test("wired: the Domains panel uses defaultDomainElements for what it ticks first; the Anomaly score sorts by spread", () => {
  const p = read("../src/components/DomainsPanel.jsx");
  assert.match(p, /const usable = useMemo\(\(\) => defaultDomainElements\(subset, surfaceElements, units, coverage\.symbols\)/);
  const m = read("../src/lib/mcd.js");
  assert.match(m, /\|\| b\.spread - a\.spread\)/);
});
