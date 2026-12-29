// TASKS.csv #6014 — which core-log codes count as this vein. The vein tool took the readings whose code is the vein's own or holds a vein (dyke) word;
// real logs use other codes: 356 readings coded V lay at the intercepts of QTZ and none was used, and a dyke had only its contacts (CONT). The Core codes
// card lists every code read within 2 m of the intercepts and lets the user say. Pure: the card and the build ask the same functions.
//
// project.veinCodes: { rule: 2, by: { [the vein as the tool lists it]: { on: [], off: [] } }, last: { vein, dyke: the same } }, on / off being what the user
// switched. A project saved before this has none of it and keeps the rule of then (loggedVeinAttitude's own), so its veins stay the same until a code is
// changed; `rule: 2` comes with a new project (lib/projectFields.js) and adds the codes the map-structure import knows.
import { structureClass } from "./mapStructures.js";
import { roleForLithology } from "./layers.js";
import { sameFamily, readingsNear, meanOfReadings } from "./veinOrientations.js";

export const VEIN_CODE_RULE = 2;
export const coreCodeKey = (v) => String(v ?? "").toUpperCase(); // as the vein's own code has always been compared
const held = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : null);
const DYKE_CODE = /^(dyk|dyke|dk)$/i, DYKE_WORD = /dyke|dike/i;

// the class the map-structure import gives a code (its contacts hold the dykes): "vein" | "dyke" | "contact" | another class
export function coreCodeClass(code, codeClasses = null) {
  const cls = structureClass(code, codeClasses), t = String(code ?? "");
  return cls === "contact" && (DYKE_CODE.test(t.trim().split(/[^a-z0-9]+/i).find(Boolean) || "") || DYKE_WORD.test(t)) ? "dyke" : cls;
}

// pick: a line of the tool's list ("QTZ" of the Veins log, "litho:F", "mcode:P1") -> { value, kind: "vein" | "dyke", named, known }
// The list holds veins, dykes and the other cross-cutting codes: what is not a vein is treated as a dyke. named: its name, notes or log say which it is;
// known: false for a breccia or a fault, so that no dyke code is switched on for it.
export function veinKindOf(pick) {
  const log = !/^(litho|mcode):/.test(String(pick)), value = log ? String(pick) : String(pick).slice(6);
  const cls = coreCodeClass(value), role = roleForLithology(value);
  if (cls === "dyke" || role === "dyke") return { value, kind: "dyke", named: true, known: true };
  if (log || cls === "vein" || role === "vein") return { value, kind: "vein", named: true, known: true };
  return { value, kind: "dyke", named: false, known: role !== "breccia" && role !== "fault" };
}

// is this code switched on by itself?
export function codeMatches(code, { value, kind, known }, { rule = null, codeClasses = null } = {}) {
  if (coreCodeKey(code) === coreCodeKey(value) || sameFamily(code, value)) return true; // the rule of before #6014
  return rule === VEIN_CODE_RULE && known && coreCodeClass(code, codeClasses) === kind;
}

// what the user has switched for this vein -> { on, off, from: "own" | "last" | null }: its own choice, else the last one made for a vein of its kind
export function codeChoice(veinCodes, pick, vein = veinKindOf(pick)) {
  const own = held(veinCodes?.by, pick);
  if (own) return { on: own.on || [], off: own.off || [], from: "own" };
  const last = held(veinCodes?.last, vein.kind);
  return last ? { on: last.on || [], off: (last.off || []).filter((k) => k !== coreCodeKey(vein.value)), from: "last" } : { on: [], off: [], from: null };
}

// -> (code) => is it in use, for one vein of this project ({ veinCodes, structureCodeClasses })
export function coreCodeTest(project, pick) {
  const vein = veinKindOf(pick), choice = codeChoice(project?.veinCodes, pick, vein), rule = { rule: project?.veinCodes?.rule ?? null, codeClasses: project?.structureCodeClasses };
  const matched = (code) => codeMatches(code, vein, rule);
  return { vein, choice, matched, isOn: (code) => { const k = coreCodeKey(code); return choice.on.includes(k) || (!choice.off.includes(k) && matched(code)); } };
}

// the project's veinCodes with one code of one vein switched; the next vein of the same kind starts from it
export function withCode(veinCodes, pick, test, code, on) {
  const k = coreCodeKey(code), rest = (a) => a.filter((x) => x !== k), c = { on: rest(test.choice.on), off: rest(test.choice.off) };
  if (on !== test.matched(code)) (on ? c.on : c.off).push(k);
  return keepChoice({ ...veinCodes, last: { ...veinCodes?.last, [test.vein.kind]: c } }, pick, c);
}
// a vein built on the last choice keeps it: a later change for another vein must not turn this one
export const keepChoice = (veinCodes, pick, { on, off }) => ({ ...veinCodes, by: { ...veinCodes?.by, [pick]: { on, off } } });

// the card's rows, from the readings at the intercepts: [{ code, key, on, matched, n, holes, mean }], those in use first, then a dyke's contacts (also those of
// a code that may be one and has no reading of its own), then by readings. used: the mean of those in use together
export function coreCodeRows(intercepts, structures, project, pick) {
  const test = coreCodeTest(project, pick), near = readingsNear(intercepts, structures), by = new Map();
  for (const r of near) { const k = coreCodeKey(r.value); (by.get(k) || by.set(k, []).get(k)).push(r); }
  const contacts = test.vein.kind === "dyke" && (test.vein.named || ![...by.values()].some((list) => test.matched(list[0].value)));
  const contact = (r) => contacts && coreCodeClass(r.code, project?.structureCodeClasses) === "contact";
  const rows = [...by].map(([key, list]) => { const code = String(list[0].value), mean = meanOfReadings(list); return { key, code, on: test.isOn(code), matched: test.matched(code), n: mean.n, holes: mean.holes, mean }; });
  rows.sort((a, b) => b.on - a.on || contact(b) - contact(a) || b.n - a.n || (a.key < b.key ? -1 : 1));
  return { rows, test, used: meanOfReadings(near.filter((r) => test.isOn(r.value))) };
}
