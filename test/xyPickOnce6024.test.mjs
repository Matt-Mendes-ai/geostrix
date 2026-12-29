// TASKS.csv #6024 — Geochem's first opening chose the X-Y scatter's two elements by going through every sample once per element. It now goes through the samples
// once for each choice. The two elements are those the old way chose (helpers/xyPickRef.mjs), and no old answer shows after a change.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build, stop } from "esbuild";
import { leadCommodity, bestPartner, correlationDefaults, MINERALIZED_PPM } from "../src/lib/preferredElement.js";
import { valueIn } from "../src/lib/geochem.js";
import { classifyQAQCRow } from "../src/lib/qaqc.js";
import { WA_SAMPLES, waAssays, waSurface } from "../src/lib/sampleWa.js";
import { oldLead, oldPartner } from "./helpers/xyPickRef.mjs";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = path.join(import.meta.dirname, ".."), cache = path.join(root, "node_modules", ".cache"); fs.mkdirSync(cache, { recursive: true });
const out = path.join(mkTemp(path.join(cache, "gs-6024-")), "lead.mjs");
await build({ entryPoints: [path.join(root, "src/lib/useLeadCommodity.js")], bundle: true, outfile: out, format: "esm", platform: "node", logLevel: "silent",
  plugins: [{ name: "store", setup(b) { b.onLoad({ filter: /[\\/]lib[\\/]store\.jsx$/ }, () => ({ loader: "js", contents: "export const useStore = () => globalThis.__s6024;" })); } }] });
await stop();
const { leadFor, useLeadCommodity } = await import(pathToFileURL(out).href);

const unitsOf = (els) => Object.fromEntries(els.map((e) => [e.symbol, e.unit])), ppm = (els) => { const u = unitsOf(els); return (s, sym) => valueIn(s, sym, "ppm", u); };
// the pair as GeochemModule picks it; all: the lead's samples, shown: the plotted ones
const pair = (lead, partner, shown, els) => { const two = correlationDefaults(els.map((e) => e.symbol), 2, { lead }); return two[0] ? [two[0], partner(shown, two[0], els.filter((e) => !e.calculated).map((e) => e.symbol)) || two[1]].filter(Boolean) : two; };
function same(all, shown, els, what) {
  const old = oldLead(all, ppm(els), MINERALIZED_PPM), now = leadFor(all, els);
  assert.equal(leadCommodity(all, ppm(els)), old, `${what}: lead`); assert.equal(now, old, `${what}: lead, kept`);
  const p = pair(now, bestPartner, shown, els); assert.deepEqual(p, pair(old, oldPartner, shown, els), `${what}: pair`);
  for (const x of [null, "Xx", ...els.map((e) => e.symbol)]) assert.equal(bestPartner(shown, x, els.map((e) => e.symbol)), oldPartner(shown, x, els.map((e) => e.symbol)), `${what}: partner of ${x}`);
  return p;
}

test("#6024 the bundled samples: the same two elements, drill assays and surface samples, with and without the QC inserts", () => {
  const seen = {};
  for (const [id, s] of Object.entries(WA_SAMPLES)) {
    const read = (f) => fs.readFileSync(path.join(root, "sample_data", s.dir, f), "utf8");
    const { rows, elements } = waAssays(read(s.assays)); assert.ok(rows.length, id);
    seen[id] = same(rows, rows, elements, id).join("-");
    const regular = rows.filter((r) => classifyQAQCRow(r) === "regular"); if (regular.length < rows.length) same(rows, regular, elements, `${id}, no QC`);
    for (const [f, medium] of s.surface || []) { const t = waSurface(read(f), medium); same(t.samples, t.samples, t.elements, `${id} ${f}`); }
  }
  assert.ok(new Set(Object.values(seen)).size > 5, JSON.stringify(seen)); // not one pair everywhere
});

let seed = 11;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = (a) => a[Math.floor(rnd() * a.length)];
const el = (list) => list.map((x) => { const [symbol, unit = "ppm"] = x.split(":"); return { symbol, unit }; });
const rowsOf = (n, f) => Array.from({ length: n }, (_, i) => ({ hole_id: "A", from: i, to: i + 1, values: f(i) }));

test("#6024 made-up tables: one element, all below detection, mixed units, no assays, ties and unreadable values", () => {
  assert.deepEqual(same([], [], el(["Cu", "Au"]), "no assays"), ["Cu", "Au"]);
  assert.deepEqual(same([], [], [], "nothing"), []);
  assert.deepEqual(same(rowsOf(30, (i) => ({ Au: i / 10 })), rowsOf(30, (i) => ({ Au: i / 10 })), el(["Au"]), "one element"), ["Au"]);
  const bdl = rowsOf(50, () => ({ Zn: 2.5, Au: 0.0025, As: 1 })).map((r) => ({ ...r, qualifiers: { Zn: "<", Au: "<", As: "<" } }));
  assert.deepEqual(same(bdl, bdl, el(["As", "Zn", "Au"]), "all below detection").length, 2);
  const zero = rowsOf(20, () => ({ Cu: 0, Au: 0 })); same(zero, zero, el(["Cu", "Au"]), "all zero");
  const tie = rowsOf(40, (i) => ({ Cu: 1000 + i, Ni: 1000 + i, Zn: 1000 + i })); same(tie, tie, el(["Zn", "Ni", "Cu"]), "a tie");
  const few = rowsOf(200, (i) => ({ Zn: 1000 + i, Pb: 10 + (i * 7) % 90, ...(i < 9 ? { Cd: 1000 + i } : {}), ...(i < 99 ? { Ag: 1000 + i } : {}) })); same(few, few, el(["Cd", "Ag", "Pb", "Zn"]), "thin elements");
  const odd = [null, undefined, 0, -1, NaN, Infinity, -Infinity, "", " ", "3.5", "<0.5", true, 1e-300, 5];
  const UNITS = ["ppm", "ppb", "%", "g/t", "oz/t", undefined, "% Li2O", "% Fe2O3"], SY = ["Cu", "Au", "Ag", "Fe", "Mn", "Li", "Al", "Bi", "S", "LOI", "constructor"];
  for (let k = 0; k < 300; k++) {
    const els = SY.filter(() => rnd() < 0.6).map((symbol) => ({ symbol, unit: pick(UNITS), ...(rnd() < 0.1 ? { calculated: { expr: "x" } } : {}) }));
    const rows = rowsOf(Math.floor(rnd() * 60), () => { const h = rnd(); return Object.fromEntries(els.filter(() => rnd() < 0.8).map((e) => [e.symbol, rnd() < 0.15 ? pick(odd) : 10 ** (h * 4 + rnd())])); });
    if (rnd() < 0.2) rows.push(null, { hole_id: "B" }, { values: null });
    same(rows, rows.filter(() => rnd() < 0.8), els, `table ${k}`);
  }
});

test("#6024 each sample's grades are read once for each choice", () => {
  let reads = 0;
  const rows = rowsOf(500, (i) => ({ Cu: 1000 + i, Mo: 10 + i, Fe: 3 })).map((r) => { const v = r.values; return Object.defineProperty({ ...r }, "values", { get: () => { reads++; return v; } }); });
  bestPartner(rows, "Cu", ["Cu", "Mo", "Fe"]); assert.equal(reads, 500);
  reads = 0; leadCommodity(rows, () => 1); assert.equal(reads, 500);
});

test("#6024 nothing stale: an import, an edit, an undo, a unit read another way and another project each show their own lead", () => {
  const show = (assays, assayElements, more = {}) => { globalThis.__s6024 = { assays, assayElements, ...more }; return useLeadCommodity(); };
  const els = el(["Cu", "Zn"]), first = rowsOf(20, () => ({ Cu: 2000, Zn: 50 })), edited = first.map((r) => ({ ...r, values: { Cu: 20, Zn: 5000 } }));
  assert.equal(show(first, els), "Cu"); assert.equal(show(edited, els), "Zn", "edited"); assert.equal(show(first, els), "Cu", "undone");
  assert.equal(show([...first, ...edited, ...edited], els), "Zn", "imported");
  const rows = rowsOf(20, () => ({ Cu: 1, Zn: 1500 }));
  assert.equal(show(rows, el(["Cu", "Zn"])), "Zn"); assert.equal(show(rows, el(["Cu:%", "Zn:ppb"])), "Cu", "the same rows, other units"); assert.equal(show(rows, el(["Cu", "Zn"])), "Zn");
  assert.equal(show([], []), null, "a new project"); assert.equal(show([], [], { surfaceSamples: edited, surfaceElements: els }), "Zn", "surface samples only");
});
