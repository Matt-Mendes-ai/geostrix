// TASKS.csv #5119-#5123, #5136 (Codex audit 39, GS-456 to GS-460, GS-473) — what the Drill program section keeps of its inputs and how a
// saved program is read back. Pure, so the choices that decide which holes are suggested are tested without the component.
import { PROGRAM_DEFAULTS } from "./program.js";

// #5119 (GS-456) — the target by its stable id. A saved program from before it kept the name only: that is read back only when one shown
// closed surface has the name (two named "Body" must be told apart by the geologist); a selected surface that is gone is an error, never an
// unrestricted search. closed: the closed surfaces shown [{ id, name }]; inp: { targetId?, target? (the name) }
// -> { surface: the surface | null (no target) } | { error: "missing" | "ambiguous", name }
export function resolveTarget(closed, inp) {
  const list = closed || [], id = inp?.targetId, name = inp?.target ?? null;
  if (id) { const s = list.find((x) => x.id === id); return s ? { surface: s } : { error: "missing", name: name || String(id) }; }
  if (!name) return { surface: null };
  const named = list.filter((s) => s.name === name);
  if (named.length === 1) return { surface: named[0] };
  return { error: named.length ? "ambiguous" : "missing", name };
}

// #5120 (GS-457) — a saved program's pads read back one to one. saved: [{ x, y, z?, isNew? }] (the ticked ones when it was made), newPads: the
// new pads it kept (a saved pad that is one of them is a new pad, whatever an older record said); drilledPads / newNow: the pads there are now.
// A new pad matches only a new pad and a drilled pad only a drilled pad, each at most once, nearest first: an unticked drilled pad within 10 m of
// a selected new pad is not brought back. -> { pads, missing }
export function resolveRunPads(saved, newPads, drilledPads, newNow, padM = PROGRAM_DEFAULTS.padM) {
  const near = (t, p, m) => Math.hypot(t.x - p.x, t.y - p.y) <= m && !(Math.abs(t.z - p.z) > m); // by level too (#4908); programs saved before it kept no z
  const used = new Set(), pads = []; let missing = 0;
  for (const t of saved || []) {
    const isNew = t.isNew ?? (newPads || []).some((n) => near(n, t, 1e-6));
    const pool = isNew ? newNow : drilledPads, m = isNew ? 1e-6 : padM;
    let best = null, bd = Infinity;
    for (const p of pool || []) { if (used.has(p) || !near(t, p, m)) continue; const d = Math.hypot(t.x - p.x, t.y - p.y); if (d < bd) { bd = d; best = p; } }
    if (best) { used.add(best); pads.push(best); } else missing++;
  }
  return { pads, missing };
}

// #5136 (GS-473) — the dip list as typed: every token judged, never a silent fall-back to the default fan. A blank list is the default (the
// field shows it); anything typed is used as typed or refused. -> { dips, bad: [tokens], blank }
export function parseDips(text) {
  const tokens = String(text ?? "").split(/[,;\s]+/).filter(Boolean), dips = [], bad = [];
  for (const k of tokens) { const d = /^[-+]?(\d+\.?\d*|\.\d+)$/.test(k) ? Number(k) : NaN; if (Number.isFinite(d) && d < 0 && d >= -90) dips.push(d); else bad.push(k); }
  return { dips, bad, blank: !tokens.length };
}

// #5122 / #5123 (GS-459, GS-460) — the grade model and intercept rules a run was made with, kept with its result and with each version, so a
// later change of source, units, composite length or rules neither relabels a result nor goes unsaid on a re-run
export function scenarioOf(source, unit, step, rules, method = null) {
  return { sourceId: source?.id ?? null, element: source?.element ?? null, unit: unit || "", step, rules: { cutoff: rules?.cutoff ?? null, minLength: rules?.minLength ?? null, maxInternalDilution: rules?.maxInternalDilution ?? null }, method: method || null };
}
const same = (a, b) => (a == null && b == null) || Math.abs(Number(a) - Number(b)) < 1e-9;
// what differs between a saved scenario and the one a re-run would use -> the changed fields (empty: the same scenario). A field the saved one did not keep is not compared.
export function scenarioChanges(saved, now) {
  if (!saved) return [];
  const out = [];
  if (saved.element != null && saved.element !== now.element) out.push("element");
  else if (saved.sourceId != null && saved.sourceId !== now.sourceId) out.push("source");
  if (saved.unit != null && (saved.unit || "") !== (now.unit || "")) out.push("unit");
  if (saved.step != null && !same(saved.step, now.step)) out.push("step");
  for (const k of ["cutoff", "minLength", "maxInternalDilution"]) if (saved.rules && saved.rules[k] != null && !same(saved.rules[k], now.rules?.[k])) out.push(k);
  if (saved.method != null && now.method != null && saved.method !== now.method) out.push("method");
  return out;
}
