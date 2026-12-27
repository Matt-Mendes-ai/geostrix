// TASKS.csv #5873 — a Geochem classifier whose run classified nothing asked "Replace the {n} intervals…?" and then wrote an empty layer over the old one. It works out the result
// first, asks only when there is something to put in its place, and says that nothing was classified and why. The function is run as it stands in GeochemModule, with a made-up store.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as D from "../src/lib/geochemDiagrams.js";
import * as Q from "../src/lib/qaqc.js";
import * as DG from "../src/lib/digestion.js";
import * as E from "../src/lib/geochemErrors.js";
import * as N from "../src/lib/notices.js";
import { t as tr } from "../src/lib/i18n.js";

const g = fs.readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const a = g.indexOf("const runMethod = async ("), b = g.indexOf("\n  // ---------- exports", a);
assert.ok(a > 0 && b > a);
const OLD = [{ hole_id: "H1", from: 0, to: 5, value: "OLD" }], els = (...s) => s.map((symbol) => ({ symbol, unit: "%", methods: ["Fusion XRF"] }));
const row = (i, values, more = {}) => ({ hole_id: "H1", sample_id: `S${i}`, from: i, to: i + 1, values, ...more });

async function run(key, { assays, elements, litho = [], alt = [], before = OLD, setup = null, volcanic = null, answer = true }) {
  const target = D.GEOCHEM_METHODS[key].target === "litho" ? "litho_gc" : "alt_gc", asked = [], written = []; let notices = [];
  const deps = { ...D, ...Q, ...DG, ...E, ...N, tr, assays, assayElements: elements, assayUnits: Object.fromEntries(elements.map((e) => [e.symbol, e.unit])), assaySymSet: new Set(elements.map((e) => e.symbol)), layers: { litho, alt, [target]: before }, collars: [{ hole_id: "H1" }],
    store: {}, entryOf: () => null, codeMeaning: () => "", setVolcModal: () => assert.fail("asked for the volcanic codes"), setAltBoxOpen: () => assert.fail("opened the set-up"), setAssayElements: () => {}, askChoice: async () => assert.fail("asked for the digestion"),
    askConfirm: async (q) => { asked.push(q); return /Replace the/.test(q) ? answer : true; }, setNotices: (f) => { notices = f(notices); }, replaceLayer: (k, rows) => written.push([k, rows]) };
  const names = Object.keys(deps).filter((k) => k !== "default");
  await new Function(...names, `${g.slice(a, b)}\nreturn runMethod;`)(...names.map((k) => deps[k]))(key, setup, volcanic);
  return { replaceAsked: asked.filter((q) => /Replace the/.test(q)).length, written, said: notices.map((n) => N.noticeText(n)).join("\n"), last: notices.at(-1) };
}
const kept = (r, layer, why) => {
  assert.equal(r.replaceAsked, 0, "no question about replacing");
  assert.deepEqual(r.written, [], "the old layer is left alone");
  assert.ok(r.said.includes(`Nothing was classified: the ${layer} layer is kept.`), r.said);
  assert.match(r.said, why);
  assert.equal(N.noticeLevel(r.last), "error", "it stays until it is closed");
};
const LITHO = "Lithology (geochem)", ALT = "Alteration (geochem)";
const JEN = { Al: 8, Fe: 7, Ti: 0.8, Mg: 4 }, WIN = { Zr: 0.02, Ti: 0.6, Nb: 0.001, Y: 0.003 }, BOX = { Na: 2, K: 1, Mg: 3, Ca: 4, Fe: 6 };
const setup = (more) => ({ boxes: D.PROVISIONAL_ALTERATION_BOXES, map: {}, source: "logged", fitCodes: [], trendRoles: {}, ...more });

test("#5873 Winchester, every sample below detection: the old layer is kept, and the notice says so", async () => {
  const r = await run("litho_winchester", { elements: els("Zr", "Ti", "Nb", "Y"), assays: [0, 1, 2].map((i) => row(i, WIN, { qualifiers: { Nb: "<" } })) });
  kept(r, LITHO, /3 sample\(s\) were not classified: a below-detection operand is not a measurement \(Nb below detection in 3\)/);
});

test("#5873 Jensen, a needed element missing from every sample: kept, with the element named", async () => {
  const r = await run("litho_jensen", { elements: els("Al", "Fe", "Ti", "Mg"), assays: [0, 1].map((i) => row(i, { ...JEN, Mg: null })) });
  kept(r, LITHO, /2 sample\(s\) miss one of Mg\./);
});

test("#5873 Jensen, no logged code ticked as volcanic: kept, with the codes left out", async () => {
  const r = await run("litho_jensen", { elements: els("Al", "Fe", "Ti", "Mg"), assays: [0, 1].map((i) => row(i, JEN)), litho: [{ hole_id: "H1", from: 0, to: 9, value: "SHL" }], volcanic: new Set() });
  kept(r, LITHO, /2 sample\(s\) were not classified: their logged codes were not ticked as volcanic \(SHL 2\)/);
});

test("#5873 AI / CCPI, no logged interval at any sample: kept, with the reason", async () => {
  const r = await run("alteration_boxplot", { elements: els("Na", "K", "Mg", "Ca", "Fe"), assays: [0, 1].map((i) => row(i, BOX)), litho: [{ hole_id: "H9", from: 0, to: 9, value: "BAS" }], setup: setup({ map: { BAS: "basalt" } }) });
  kept(r, ALT, /2 sample\(s\) not classified: no protolith/);
});

test("#5873 only pXRF readings: kept, and the readings left out are said", async () => {
  const r = await run("litho_jensen", { elements: els("Al", "Fe", "Ti", "Mg"), assays: [0, 1].map((i) => row(i, JEN, { source: "pXRF" })) });
  kept(r, LITHO, /2 pXRF reading\(s\) were left out/);
});

test("#5873 no old layer and nothing classified: no empty layer is made", async () => {
  const r = await run("litho_winchester", { before: null, elements: els("Zr", "Ti", "Nb", "Y"), assays: [row(0, WIN, { qualifiers: { Y: "<" } })] });
  assert.deepEqual([r.replaceAsked, r.written], [0, []]);
  assert.ok(r.said.includes("Nothing was classified.") && !r.said.includes("is kept"), r.said);
});

test("#5873 with something classified: asked once, written once; No leaves the old layer and says nothing", async () => {
  const input = { elements: els("Al", "Fe", "Ti", "Mg"), assays: [0, 1].map((i) => row(i, JEN)) };
  const yes = await run("litho_jensen", input);
  assert.equal(yes.replaceAsked, 1); assert.equal(yes.written.length, 1);
  assert.equal(yes.written[0][0], "litho_gc"); assert.equal(yes.written[0][1].length, 1, "touching samples of one class");
  assert.match(yes.said, /Generated 1 intervals from 2 samples/);
  const no = await run("litho_jensen", { ...input, answer: false });
  assert.deepEqual([no.replaceAsked, no.written, no.said], [1, [], ""]);
  assert.equal((await run("litho_jensen", { ...input, before: [] })).replaceAsked, 0, "nothing to replace");
});

test("#5873 the sentences are in every language", () => {
  for (const l of ["es", "pt", "fr", "ar"]) { const d = JSON.parse(fs.readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8")); for (const k of ["Nothing was classified: the {v} layer is kept.{detail}", "Nothing was classified.{detail}", " {n} sample(s) miss one of {list}."]) assert.ok(d[k] && d[k] !== k, `${l} ${k}`); }
});
