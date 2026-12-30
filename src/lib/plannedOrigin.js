// TASKS.csv #6001 (Matt, 2026-12-29: "as drawn") — where a planned hole came from, kept on the hole as `origin`, and what happened since to the model it came from. All fields are optional:
// { kind, modelId, name, element, cutoff, unit, number, count, distance, modelDate, date, score, backed }
//   kind: "undrilled" (gap `number` of `count` in the shell `name`, over `distance` m from any hole), "overlay" (a place on the Evidence overlay, lib/evidenceDepth.js originOf), "endInOre" (the hole
//   `name` whose last sample is at or above the cut-off), "program" (hole `number` of `count` of a drill program on the model `name`), "deciding" (made on the model `name`), "shell", "file" (`name`),
//   "hand" (typed or picked). Dates are ISO text. A hole planned before this has no origin: said, never guessed. No person's name is written. Pure, no React.
import { predictionState } from "./drillPlanner/predictionInputs.js";
import { isStaleStamp } from "./layerStamp.js";

const now = () => new Date().toISOString();
const kept = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ""));
export const handOrigin = (date = now()) => ({ kind: "hand", date });
export const fileOrigin = (name, date = now()) => kept({ kind: "file", name, date });
// surface: the generated surface the gaps were looked for in; number: the zone's place in the list
export function undrilledOrigin(surface, { number, count, distance, name = null, date = now() } = {}) {
  const p = surface?.params || {};
  return kept({ kind: "undrilled", modelId: surface?.id, name: surface?.name || name, element: p.element, cutoff: p.cutoff, unit: p.unit, number, count, distance, modelDate: p.generatedAt, date });
}
export const endInOreOrigin = ({ hole, element, cutoff, unit }, date = now()) => kept({ kind: "endInOre", name: hole, element, cutoff, unit, date });
export const programOrigin = ({ model = null, name = null, element, cutoff, unit, number, count }, date = now()) => kept({ kind: "program", modelId: model?.id, name: model?.name || name, element, cutoff, unit, number, count, modelDate: model?.params?.generatedAt, date });
export const decidingOrigin = ({ model = null, name = null }, date = now()) => kept({ kind: "deciding", modelId: model?.id, name: model?.name || name, modelDate: model?.params?.generatedAt, date });

// a target handed over to the form keeps its origin while the target is that one. handed: { x, y, z } as handed over ("": no elevation, typed there)
export const sameTarget = (target, handed) => !!handed && ["x", "y"].every((k) => String(target[k]) === String(handed[k])) && (handed.z === "" || String(target.z) === String(handed.z));

// what a hole says of itself: its origin, its parent, or, for a program's hole planned before origins were kept, its place in the program the project holds -> an origin | { kind: "branch" } | null
export function originOfHole(hole, programs = []) {
  if (hole?.parentId) return { kind: "branch" };
  if (hole?.origin?.kind) return hole.origin;
  if (!hole?.programId) return null;
  for (const v of [...(programs || []).find((p) => p.id === hole.programId)?.versions || []].reverse()) {
    const i = v.holes.findIndex((h) => h.plannedId === hole.id);
    if (i >= 0) return programOrigin({ name: hole.prediction?.source, element: hole.prediction?.element, unit: hole.prediction?.unit, cutoff: hole.prediction?.rules?.cutoff, number: v.holes[i].order ?? i + 1, count: v.holes.reduce((n, h) => Math.max(n, h.order || 0), v.holes.length) /* the program may have been added in part */ }, hole.prediction?.date);
  }
  return kept({ kind: "program", name: hole.prediction?.source });
}

const later = (a, b) => !!a && !!b && Date.parse(a) > Date.parse(b);
// what happened since -> ["gone" | "rerun" | "assays", "moved"] (none: []). models: the generated surfaces and block models; stamp: assayStamp of the assays now.
//   gone: its model's id is not in the project; rerun: a later run supersedes it, it was run again in place, or it was edited by hand after the hole's date; assays: its model carries another stamp;
//   moved: the hole is not where its forecast was made. An Evidence overlay's place may take its elevation from drill data (its modelId is then the evidence's key, "grade:Au"): that is no model, so it is never "gone"
const DATA_KEY = /^(grade|pxrf|num)(:|@|cw:)/; // the evidence list's keys: grade:Au, num:custom:…, and num@{…} / numcw:{…} for coded columns (evidenceSources.js codedRef, siblingRef)
export function originStates(hole, origin, models = [], stamp = null) {
  const out = [], byName = origin?.kind === "program" && !origin.modelId && origin.name ? models.filter((m) => m.name === origin.name) : [];
  const m = origin?.modelId ? models.find((x) => (x.id ?? x.name) === origin.modelId) : byName.length === 1 ? byName[0] : null;
  if (origin?.modelId && !m && !(origin.kind === "overlay" && DATA_KEY.test(origin.modelId))) out.push("gone");
  else if (m) {
    const p = m.params || {};
    if (models.some((x) => x.supersedes === m.id) || later(p.lastManualEditAt, origin.date) || later(p.generatedAt, origin.modelDate)) out.push("rerun");
    else if (isStaleStamp(p.assayStamp, stamp)) out.push("assays");
  }
  if (predictionState(hole) === "moved") out.push("moved");
  return out;
}
// TASKS.csv #6087 — whether the assays' stamp decides anything for this hole: asked while it is not known yet
export const stampMatters = (hole, origin, models) => originStates(hole, origin, models, "?").includes("assays");
// "that shell" or "that model": a cut-off belongs to a grade shell, except where the cut-off is a program's own
export const isShellOrigin = (o) => (o?.kind === "undrilled" || o?.kind === "shell") && o.cutoff != null;
