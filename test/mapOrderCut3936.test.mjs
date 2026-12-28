// TASKS.csv #3936 — Model from map on a regional map: the order cut down to GemPy's 16 units (lib/mapOrderCut.js), each choice with its reason:
// units only outside the drilled area left out, neighbours of one group / formation or one age merged, the rest ranked by area and contact.
// A synthetic 27-unit map (made-up names and ages); the role list keeps the user's choice ('Change these').
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { cutMapOrder, groupKey, rockKind } from "../src/lib/mapOrderCut.js";

// 27 units in east-west strips 500 m wide (unit i from y = 500 i), 20 km long; the holes in the middle (x 9-11 km, y 5-15 km): the drilled area
// with its margin (2.5 km) runs y 2.5-17.5 km, so units 0-4 lie only outside it. Units 10-12 are one group, 14-15 one age, 16-18 another.
function map27() {
  const names = Array.from({ length: 27 }, (_, i) => `Unit ${String.fromCharCode(65 + (i % 26))}${i >= 26 ? "2" : ""}`);
  names[10] = "Kappa Gp (lower)"; names[11] = "Kappa Gp (middle)"; names[12] = "Kappa Gp (upper)";
  const ages = names.map(() => "");
  ages[14] = ages[15] = "Devonian"; ages[16] = ages[17] = ages[18] = "Silurian";
  const features = names.map((n, i) => {
    const y0 = 500 * i, y1 = y0 + 500;
    return { attributes: { unit: n, age: ages[i] }, parts: [[[0, y0], [20000, y0], [20000, y1], [0, y1], [0, y0]]] };
  });
  const order = names.slice().reverse(); // youngest (north) first
  // contact length with each neighbour: 20 km, except the youngest unit (2 km: little evidence)
  const pairs = names.slice(1).map((n, i) => ({ a: names[i], b: n, lengthM: i === 25 ? 2000 : 20000 }));
  const collars = [];
  for (let x = 9000; x <= 11000; x += 1000) for (let y = 5000; y <= 15000; y += 2500) collars.push({ x, y });
  return { layer: { features }, field: "unit", ageField: "age", order, pairs, collars, names };
}

test("27 units cut to 16: outside left out, a group and two ages merged, the weakest ranked out", () => {
  const m = map27(), r = cutMapOrder(m);
  assert.equal(r.before, 27);
  assert.equal(r.after, 16);
  assert.equal(r.kept.length, 16);
  const out = r.leftOut.filter((x) => x.why === "outside").map((x) => x.unit).sort();
  assert.deepEqual(out, m.names.slice(0, 5).sort()); // only outside the drilled area
  const g = r.merged.find((x) => x.why === "group");
  assert.deepEqual([g.name, g.members.sort()], ["Kappa Gp", ["Kappa Gp (lower)", "Kappa Gp (middle)", "Kappa Gp (upper)"]]);
  assert.ok(r.merged.some((x) => x.why === "age")); // a run of one age merged while still over the limit
  for (const [member, name] of Object.entries(r.merge)) assert.ok(r.kept.includes(name), `${member} -> ${name}`);
  // still over after the merges: the weakest (little contact, a strip's area) ranked out, with its figures
  const ranked = r.leftOut.filter((x) => x.why === "rank");
  assert.ok(ranked.length >= 1);
  assert.ok(ranked.some((x) => x.unit === m.names[26] && x.contactKm === 2));
  assert.ok(ranked.every((x) => x.areaKm2 > 0));
  // the order keeps its sequence: kept units in the same relative order as before
  const pos = (u) => m.order.indexOf(r.merged.find((x) => x.name === u)?.members[0] ?? u);
  for (let i = 1; i < r.kept.length; i++) assert.ok(pos(r.kept[i - 1]) < pos(r.kept[i]), r.kept.join(" | "));
});

test("within the limit: no cut; only neighbours merge; no collars: nothing is called outside", () => {
  const m = map27();
  assert.equal(cutMapOrder({ ...m, order: m.order.slice(0, 16) }), null);
  // group members apart in the order are not merged
  const apart = m.order.slice(); const k = apart.indexOf("Kappa Gp (middle)"); apart.splice(k, 1); apart.push("Kappa Gp (middle)");
  const r = cutMapOrder({ ...m, order: apart });
  assert.ok(!r.merged.some((x) => x.members.includes("Kappa Gp (middle)") && x.members.length > 1 && x.why === "group" && !x.members.includes("Kappa Gp (lower)")));
  const noHoles = cutMapOrder({ ...m, collars: [] });
  assert.equal(noHoles.leftOut.filter((x) => x.why === "outside").length, 0);
  assert.equal(noHoles.after, 16);
  assert.equal(groupKey("Earn Gp"), "earn group");
  assert.equal(groupKey("Earn Group: Portrait Lake Fm"), "earn group");
  assert.equal(groupKey("Road River Fm (shale; minor chert)"), "road river formation");
  assert.equal(groupKey("Unit A"), null);
});

// #5966 (Matt, 2026-12-28) — Rouyn-Noranda's 31 units are all of one age: the cut merged the whole run into one unit, which cannot be built. Made-up names and sizes.
const strips = (names, { age = "", small = () => false, touch = () => true, desc } = {}) => {
  const features = names.map((n, i) => { const w = small(i) ? 2000 : 20000; return { attributes: { unit: n, age }, parts: [[[0, 500 * i], [w, 500 * i], [w, 500 * i + 500], [0, 500 * i + 500], [0, 500 * i]]] }; });
  return { layer: { features }, field: "unit", ageField: age ? "age" : null, order: names.slice(), units: names.map((unit) => ({ unit, description: desc?.(unit) || "" })), pairs: names.slice(1).map((n, i) => ({ a: names[i], b: n, lengthM: 2000 })).filter((p, i) => touch(i)) };
};

test("#5966 one age: pile neighbours of the same rock are merged, only as far as the limit needs; different rocks never", () => {
  // five rhyolites, five andesites, then ten rocks alternating: twenty of one age
  const names = [...["", " massive", " porphyrique", " bréchique", " laminée"].map((x) => `Rhyolite${x}`), ...["", " coussinée", " laminée", " variolitique", " porphyrique"].map((x) => `Andésite${x}`),
    ...Array.from({ length: 5 }, (_, i) => [`Tuf felsique ${i}`, `Basalte ${i}`]).flat()];
  const small = (i) => [1, 2, 7, 8].includes(i), r = cutMapOrder(strips(names, { age: "Archean", small }));
  assert.deepEqual([r.before, r.after, r.leftOut.length], [20, 16, 0]);
  assert.deepEqual(r.merged.map((m) => [m.name, m.why, m.rock, m.members]), [["Rhyolite (+2)", "age", "felsic", names.slice(0, 3)], ["Andésite coussinée (+2)", "age", "intermediate", names.slice(6, 9)]]); // the four small ones, each into a neighbour of its rock
  assert.deepEqual(r.kept, ["Rhyolite (+2)", ...names.slice(3, 6), "Andésite coussinée (+2)", ...names.slice(9)]); // the pile's sequence stays
  // two over: a pair that touches on the map before a smaller one that does not
  assert.deepEqual(cutMapOrder({ ...strips(names, { age: "Archean", small, touch: (i) => i === 3 }), max: 19 }).merged[0].members, names.slice(3, 5));
  // no two neighbours of one rock: nothing is merged across rocks, the least mapped are left out
  const mixed = Array.from({ length: 18 }, (_, i) => `${i % 2 ? "Andesite" : "Rhyolite"} ${i}`), x = cutMapOrder(strips(mixed, { age: "Archean", small: (i) => i === 4 || i === 9 }));
  assert.deepEqual([x.after, x.merged.length, x.leftOut.map((u) => u.unit).sort()], [16, 0, ["Andesite 9", "Rhyolite 4"]]);
});

test("#5966 names that say no rock: one age or one group still stops at the limit, never at one unit", () => {
  for (const [names, age, why] of [[Array.from({ length: 31 }, (_, i) => `Unit ${i}`), "Archean", "age"], [Array.from({ length: 31 }, (_, i) => `Kappa Group: member ${i}`), "", "group"]]) {
    const r = cutMapOrder(strips(names, { age, small: (i) => i > 7 && i < 24 }));
    assert.deepEqual([r.after, r.leftOut.length], [16, 0], why);
    assert.ok(r.merged.every((m) => m.why === why && /\(\+\d+\)$/.test(m.name)), JSON.stringify(r.merged.map((m) => m.name)));
  }
  // the holes over one unit only: the units outside are ranked, not all left out
  const one = cutMapOrder({ ...strips(Array.from({ length: 20 }, (_, i) => `Unit ${i}`)), collars: [{ x: 10000, y: 250 }], marginM: 0 });
  assert.ok(one.after >= 2);
});

test("#5966 the kind of rock is read from the name, else the description, in the map's language", () => {
  for (const [n, k] of [["Brèche pyroclastique rhyolitique", "felsic"], ["Andésite et basalte, localement coussinés", "intermediate"], ["Tuf intermédiaire à lapillis", "intermediate"], ["Dacite", "felsic"], ["Metabasalt", "mafic"], ["Wacke et siltstone", "sandstone"], ["Lutita negra", "mudstone"],
    ["Syénite porphyrique", "syenite"], ["Major: {shale},Minor: {andesite}", "mudstone"], ["Unit 5", null], ["", null]]) assert.equal(rockKind(n), k, n);
  assert.equal(rockKind("Kv2", "Rhyolite flows"), "felsic");
});

test("Model from map offers the cut before the run, with the reasons and 'Change these'", () => {
  const p = readFileSync(new URL("../src/components/MapModelPanel.jsx", import.meta.url), "utf8");
  assert.match(p, /cutMapOrder\(\{/);
  assert.match(p, /<CutOffer plan=\{plan\} onTake=\{\(\) => takeCut\(false\)\} onChange=\{\(\) => takeCut\(true\)\} \/>/);
  assert.match(p, /mergeUnits\(layer, unitField, cut\.merge\)/);
  assert.match(p, /<CutReasons plan=\{cut\.plan\} \/>/); // #5966: what was merged stays in view once the cut is taken
});

// #5949 (Matt, 2026-12-28: "Shorten it") — on Rouyn-Noranda the offer named all its units and filled the panel
test("the offer is a count per reason, with every unit and its figures on hover", async () => {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "cut3936-"));
  try {
    const out = path.join(dir, "b.mjs");
    writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "MapModelCut.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"],
      banner: { js: `import { createRequire } from "node:module"; const require = createRequire(${JSON.stringify(import.meta.url)});` } }).outputFiles[0].contents);
    const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
    const { default: CutOffer } = await import(pathToFileURL(out).href);
    const plan = cutMapOrder(map27()), h = renderToStaticMarkup(React.createElement(CutOffer, { plan, onTake() {}, onChange() {} }));
    const shown = h.replace(/<[^>]+>/g, "\n"), n = (why) => plan.leftOut.filter((x) => x.why === why).length, members = plan.merged.flatMap((m) => m.members);
    const tip = Object.fromEntries([...h.matchAll(/<button type="button" data-btn-own="" data-cut-why="(\w+)" class="sp-link" aria-expanded="false" title="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    assert.ok(shown.includes(`${n("outside")} left out: outside the drilled area`));
    for (const [why, rule] of [["group", "same group"], ["age", "same age"]]) { const l = plan.merged.filter((m) => m.why === why); assert.ok(shown.includes(`${l.flatMap((m) => m.members).length} merged into ${l.length}: ${rule}\n`), rule); } // #5966: these names say no rock
    assert.ok(shown.includes(`${n("rank")} left out: least area and contact`));
    assert.equal(plan.before - n("outside") - n("rank") - members.length + plan.merged.length, plan.after); // the counts add up
    for (const x of plan.leftOut) { assert.ok(tip[x.why].includes(x.unit), x.unit); assert.ok(!shown.includes(x.unit), `${x.unit} is still named in the box`); }
    for (const m of plan.merged) for (const u of [m.name, ...m.members]) { assert.ok(tip[m.why].includes(u), u); assert.ok(!shown.includes(u), u); }
    assert.match(tip.rank, /km², 2 km of contact/);
    assert.ok(shown.includes("Left-out units are kept on the map"));
    const none = renderToStaticMarkup(React.createElement(CutOffer, { plan: { ...plan, leftOut: [] }, onTake() {}, onChange() {} }));
    assert.ok(!none.includes("Left-out units are kept on the map")); // nothing left out: nothing to say
    // #5966 — one age and one rock: said as the rule, in the line and in the tip
    const rock = renderToStaticMarkup(React.createElement(CutOffer, { plan: { ...plan, leftOut: [], merged: [{ name: "Rhyolite (+1)", members: ["Rhyolite", "Dacite"], why: "age", key: "Archean", rock: "felsic" }] }, onTake() {}, onChange() {} }));
    assert.match(rock, /title="Merged into Rhyolite \(\+1\), the same mapped age \(Archean\) and rock next to each other in the order: Rhyolite, Dacite\."[^>]*>2 merged into 1: same age and rock</);
    for (const b of ["Cut the order down for me", "Change these"]) assert.ok(shown.includes(b), b);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
