// TASKS.csv #6014 — which core-log codes count as a vein: the codes switched on by themselves, what the user switched (kept per vein, and the start of the next vein of
// the same kind), an older project's rule, the card's rows, and the build. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { coreCodeRows, coreCodeTest, coreCodeClass, veinKindOf, withCode, keepChoice, codeChoice } from "../src/lib/veinCodes.js";
import { loggedVeinAttitude } from "../src/lib/veinOrientations.js";
import { emptyFields, fieldsFromPayload, extraDirtyValues } from "../src/lib/projectFields.js";
import { setLithologyNoteRoles } from "../src/lib/layers.js";

const NEW = { veinCodes: { rule: 2 } }, on = (project, pick, ...codes) => codes.filter(coreCodeTest(project, pick).isOn).join();
setLithologyNoteRoles(null);

test("#6014 on by itself: the vein's own code, vein words, and the vein codes of the map-structure import; a bare V, a contact and a dyke are not", () => {
  const codes = ["QTZ", "qtz", "Vein", "Veinlet", "VNL", "VNM", "VBR", "QV", "V", "CONT", "DYK", "Dyke", "FOL", "FZ"];
  assert.equal(on(NEW, "QTZ", ...codes), "QTZ,qtz,Vein,Veinlet,VNL,VNM,VBR,QV");
  assert.equal(on(NEW, "Dyke 2", ...codes), "DYK,Dyke"); // the Veins log holds dykes too
  assert.equal(on(NEW, "litho:Dyke", ...codes, "DK"), "DYK,Dyke,DK");
  assert.equal(on({ ...NEW, structureCodeClasses: { V: "vein", VNL: "other" } }, "QTZ", "V", "VNL", "VNM"), "V,VNM"); // the project's own classes win
});

test("#6014 a dyke's kind: a cross-cutting code that is not a vein; for a breccia or a fault no dyke code is on by itself", () => {
  assert.deepEqual(["QTZ", "litho:F9", "mcode:P1", "litho:QV", "Dyke 1"].map((p) => veinKindOf(p).kind), ["vein", "dyke", "dyke", "vein", "dyke"]);
  assert.equal(on(NEW, "litho:F9", "DYK", "CONT"), "DYK");
  assert.equal(on(NEW, "litho:Fault breccia", "DYK", "CONT"), "");
  assert.deepEqual(["DYK", "Dyke contact", "CONT", "CON", "VN"].map((c) => coreCodeClass(c)), ["dyke", "dyke", "contact", "contact", "vein"]);
});

test("#6014 a project saved before has today's rule until a code is changed, and then only that code changes", () => {
  const codes = ["QTZ", "Vein", "VNL", "V"], old = fieldsFromPayload({ project: { epsg: 28351, name: "a" } }, "a").project;
  assert.equal(old.veinCodes, undefined);
  assert.equal(on(old, "QTZ", ...codes), "QTZ"); assert.equal(on(old, "Quartz vein A", ...codes), "Vein"); // as loggedVeinAttitude alone
  for (const pick of ["QTZ", "Quartz vein A", "Dyke 2"]) for (const c of [...codes, "Dyke", "Veinlet", "CONT", "qtz"]) {
    const I = [{ holeId: "A", from: 10, to: 11 }], S = [{ hole_id: "A", depth: 10, value: c, dip: 50, azimuth: 90 }];
    assert.equal(loggedVeinAttitude(I, S, { veinValue: pick, isOn: coreCodeTest(old, pick).isOn }).n, loggedVeinAttitude(I, S, { veinValue: pick }).n, `${pick} ${c}`);
  }
  const next = { ...old, veinCodes: withCode(old.veinCodes, "QTZ", coreCodeTest(old, "QTZ"), "V", true) };
  assert.equal(next.veinCodes.rule, undefined); assert.equal(on(next, "QTZ", ...codes), "QTZ,V");
});

test("#6014 a new project takes the rule and saves it; a change marks the project unsaved", () => {
  const p = emptyFields().project; assert.deepEqual(p.veinCodes, { rule: 2 });
  const back = fieldsFromPayload(JSON.parse(JSON.stringify({ project: p })), "a").project; assert.deepEqual(back.veinCodes, { rule: 2 });
  const changed = { ...p, veinCodes: withCode(p.veinCodes, "QTZ", coreCodeTest(p, "QTZ"), "V", true) };
  assert.notDeepEqual(extraDirtyValues({ project: p }), extraDirtyValues({ project: changed }));
  assert.equal(on(fieldsFromPayload(JSON.parse(JSON.stringify({ project: changed })), "a").project, "QTZ", "V", "CONT"), "V");
});

test("#6014 kept per vein; the next vein of the same kind starts from it, a dyke does not; its own code is never off because another vein's was", () => {
  let p = { ...NEW }; const set = (pick, code, v) => { p = { ...p, veinCodes: withCode(p.veinCodes, pick, coreCodeTest(p, pick), code, v) }; };
  set("V1", "V", true); set("V1", "VNL", false); set("litho:F9", "CONT", true);
  assert.equal(on(p, "V1", "V1", "V", "VNL", "CONT"), "V1,V"); assert.equal(on(p, "V2", "V1", "V2", "V", "VNL", "CONT"), "V2,V"); assert.equal(on(p, "mcode:P1", "V", "CONT", "DYK"), "CONT,DYK");
  set("V1", "V1", false); assert.equal(on(p, "V1", "V1", "V"), "V");
  set("V1", "V2", false); assert.equal(on(p, "V2", "V2", "V"), "V2,V", "the start of V2 keeps V2");
  // a vein built on the last choice keeps it when another changes
  const c = codeChoice(p.veinCodes, "V2"); assert.equal(c.from, "last"); p = { ...p, veinCodes: keepChoice(p.veinCodes, "V2", c) }; set("V3", "V", false);
  assert.equal(on(p, "V2", "V2", "V"), "V2,V"); assert.equal(on(p, "V3", "V3", "V"), "V3"); assert.equal(codeChoice(p.veinCodes, "V2").from, "own");
  // switched back: nothing is left of it
  set("V2", "V", false); assert.deepEqual(p.veinCodes.by.V2.on, []);
});

const I = [{ holeId: "A", from: 100, to: 102 }, { holeId: "B", from: 50, to: 51 }];
const at = (hole_id, depth, value, dip = 80, azimuth = 90) => ({ hole_id, depth, value, dip, azimuth });
test("#6014 the card's rows: within 2 m, one row per code, those in use first, a dyke's contacts next, then by readings", () => {
  const S = [at("A", 99, "FRAC", 10, 0), at("A", 101, "FRAC", 80, 100), at("B", 50, "FRAC", 45, 200), at("A", 100, "CONT"), at("B", 52.9, "CONT", 82, 92), at("A", 101, "cont", 81, 91), at("A", 104.1, "CONT"), at("C", 100, "CONT"), at("A", 100.5, "VNL"), at("A", 100, "CONT"), { ...at("A", 100, "CONT"), dip: "" }];
  const rows = (p, pick) => coreCodeRows(I, S, p, pick).rows.map((r) => `${r.on ? "+" : ""}${r.code} ${r.n}/${r.holes}${r.matched ? " m" : ""}`);
  assert.deepEqual(rows(NEW, "litho:F9"), ["CONT 3/2", "FRAC 3/2", "VNL 1/1"]); // the contacts first; the same reading twice is one
  assert.deepEqual(rows(NEW, "litho:FRAC"), ["+FRAC 3/2 m", "CONT 3/2", "VNL 1/1"]); assert.deepEqual(rows(NEW, "litho:VNL"), ["+VNL 1/1 m", "CONT 3/2", "FRAC 3/2"]);
  const more = [...S, at("B", 50.2, "FRAC", 40, 10), at("B", 50.3, "SER"), at("B", 50.4, "DYK")]; // the contacts of a code with a reading of its own keep their place; a named dyke's come first all the same
  const codes = (pick) => coreCodeRows(I, more, NEW, pick).rows.map((r) => r.code).join(); assert.deepEqual([codes("litho:SER"), codes("litho:Dyke")], ["DYK,SER,FRAC,CONT,VNL", "DYK,CONT,FRAC,SER,VNL"]);
  assert.deepEqual(rows(NEW, "QTZ"), ["+VNL 1/1 m", "CONT 3/2", "FRAC 3/2"]);
  const p = { ...NEW, veinCodes: withCode(NEW.veinCodes, "litho:F9", coreCodeTest(NEW, "litho:F9"), "CONT", true) }, r = coreCodeRows(I, S, p, "litho:F9");
  assert.deepEqual(rows(p, "litho:F9"), ["+CONT 3/2", "FRAC 3/2", "VNL 1/1"]);
  assert.deepEqual([r.used.n, r.used.holes, Math.round(r.used.meanDip), Math.round(r.used.meanDipDir)], [3, 2, 81, 91]);
  assert.deepEqual(coreCodeRows([], S, NEW, "QTZ").rows, []); assert.equal(coreCodeRows(I, null, NEW, "QTZ").used.n, 0);
});

// The card once asked the store for a setProject it does not give: a tick did nothing and nothing failed. So: every name a component takes from the store is there.
test("#6014 the store gives everything the components take from it", () => {
  const bare = (f) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*/g, ""), src = new URL("../src/", import.meta.url), names = (s) => s.match(/[A-Za-z_$][\w$]*/g) || [];
  const store = bare(new URL("lib/store.jsx", src)), at = store.search(/\n\s+project, setForwardValues/); assert.ok(at > 0);
  const gives = new Set(names(store.slice(store.lastIndexOf("{", at), store.indexOf("};", at)))), missing = []; let taken = 0;
  assert.ok(gives.has("setVeinCodes") && !gives.has("setProject"));
  for (const f of readdirSync(src, { recursive: true }).filter((n) => /\.jsx?$/.test(n))) {
    const s = bare(new URL(f.replaceAll("\\", "/"), src)); if (!s.includes("useStore()")) continue;
    const takes = [...s.matchAll(/\{([^{}]*)\}\s*=\s*useStore\(\)/g)].flatMap((m) => m[1].split(",").map((x) => names(x)[0]).filter(Boolean));
    if (/\bstore\s*=\s*useStore\(\)/.test(s)) takes.push(...[...s.matchAll(/\bstore\.(?!jsx\b)(\w+)/g)].map((m) => m[1]));
    taken += takes.length; missing.push(...takes.filter((n) => !gives.has(n)).map((n) => `${f}: ${n}`));
  }
  assert.ok(taken > 700, `${taken} names read`); assert.deepEqual(missing, []);
});
