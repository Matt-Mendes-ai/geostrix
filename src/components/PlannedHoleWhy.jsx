// TASKS.csv #6001 (Matt, 2026-12-29: "as drawn") — why a planned hole is there: where it came from (hole.origin, lib/plannedOrigin.js), what happened since to the model it came from, and the
// geologist's own reason (hole.reason). In the new-hole form, on the hole's card, in the project report and on its Layout page: one source for the words.
import React from "react";
import { useStore } from "../lib/store.jsx";
import { t as tr, fmtNum } from "../lib/i18n.js";
import { ltr, own, pieces } from "../lib/bidiText.js";
import { gradeUnitLabel } from "../lib/geochemColumns.js";
import { CheckingAssays, useAssayStamp } from "./useAssayStamp.jsx"; // TASKS.csv #6087
import { originOfHole, originStates, isShellOrigin, stampMatters } from "../lib/plannedOrigin.js";
import { TextField } from "./plannedHoleFields.jsx";

const ICONS = {
  gap: <><circle cx="12" cy="12" r="9.5" /><circle cx="12" cy="12" r="3.5" strokeDasharray="2.6 2.6" /></>, prog: <><path d="M4 20 12 4l8 16" /><path d="M12 4v16" /></>,
  hand: <path d="m4 20 1-4L16 5l3 3L8 19z" />, me: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></>,
};
const Icon = ({ id }) => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--color-tile-icon)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }}>{ICONS[id]}</svg>;
const small = { fontSize: "var(--font-size-sm)", lineHeight: 1.4 };

const num = (v) => fmtNum(v, { maximumSignificantDigits: 6 }), whole = (v) => fmtNum(Math.round(v)), cutText = (o) => (o.cutoff == null ? "" : `${num(o.cutoff)} ${gradeUnitLabel(o.element, o.unit)}`);
// "Kick-off 120 m on DH-01", as the holes list says it
export const kickOffText = (hole, parent) => tr("Kick-off {md} m on {parent}", { md: Math.round(hole.kickoffMd * 10) / 10, parent: parent?.name || "?" });

// ctx: { programs, models, stamp, holes } (originContext). -> { icon, line, name: the model's, in quotes, sub: [text], states: [text] }: the origin in words, the page's language
export function originText(hole, ctx = {}) {
  const o = originOfHole(hole, ctx.programs), name = o?.name ? `“${own(o.name)}”` : "", p = hole.prediction, states = originStates(hole, o, ctx.models, ctx.stamp), shell = isShellOrigin(o);
  const say = { gone: () => (shell ? tr("That shell is no longer in the project.") : tr("That model is no longer in the project.")), rerun: () => (shell ? tr("That shell was run again since: check the hole.") : tr("That model was run again since: check the hole.")), assays: () => tr("Assays changed since."), moved: () => tr("Hole moved since.") };
  const out = (icon, line, ...sub) => ({ icon, line, name, sub: sub.filter(Boolean), states: states.map((s) => say[s]()) });
  switch (o?.kind) {
    case "undrilled": return out("gap", tr("Gap {n} of {of} in {name}", { n: o.number, of: o.count, name }), o.distance != null && tr("Over {m} m from any hole", { m: num(o.distance) }));
    case "overlay": return out("gap", tr("Evidence overlay, place {n} of {of}", { n: o.number, of: o.count }), name);
    case "endInOre": return out("gap", tr("{name} stopped in ore", { name: o.name }), o.cutoff != null && `${o.element} ≥ ${cutText(o)}`);
    case "program": {
      const cut = o.cutoff == null ? "" : cutText(o), min = p?.rules?.minLength, runs = p?.realizations;
      return out("prog", o.count > 0 ? tr("Drill program, hole {n} of {of}", { n: o.number, of: o.count }) : tr("Drill program"), name,
        cut && (min > 0 && runs > 0 && p.rules.cutoff === o.cutoff ? tr("≥ {cut} over {m} m in {n} of {of} simulations", { cut: ltr(cut), m: num(min), n: Math.round(p.pHit * runs), of: runs }) : `≥ ${cut}`));
    }
    case "deciding": return out("prog", tr("Deciding hole"), name);
    case "branch": return out("prog", kickOffText(hole, (ctx.holes || []).find((h) => h.id === hole.parentId)));
    case "file": return out("hand", tr("From {name}", { name: o.name }));
    case "hand": return out("hand", tr("Placed by hand"));
    default: return name ? out("gap", name, cutText(o) && `≥ ${cutText(o)}`) : out("hand", tr("Origin not kept"));
  }
}
export const aimText = (target) => (target && [target.x, target.y, target.z].every(Number.isFinite) ? tr("aims at {x} E, {y} N, {z} m", { x: whole(target.x), y: whole(target.y), z: whole(target.z) }) : "");
// stamp: useAssayStamp's (null: not known yet)
export const originContext = ({ project, generatedSurfaces, voxelModels, plannedHoles }, stamp) => ({ programs: project?.drillPrograms || [], models: [...(generatedSurfaces || []), ...(voxelModels || [])], stamp, holes: plannedHoles || [] });

// the origin with its icon: the line, what it adds and, in amber, what happened since. aim: with the target's place (the report; the form and the card show it in their own boxes)
export function OriginLine({ hole, ctx, aim = false }) {
  const t = originText(hole, ctx), unsure = ctx.stamp == null && stampMatters(hole, originOfHole(hole, ctx.programs), ctx.models), sub = [...t.sub, aim && aimText(hole.target)].filter(Boolean).map((s, i) => (i ? s : s.replace(/^\p{Ll}/u, (c) => c.toLocaleUpperCase())));
  return (
    <div data-hole-origin="" style={{ display: "flex", gap: 7, ...small }}><Icon id={t.icon} />
      <div style={{ minWidth: 0, overflowWrap: "anywhere" }}><div>{t.line}</div>
        {sub.length > 0 && <div style={{ color: "var(--color-text-secondary)" }}>{pieces(sub, " · ")}</div>}
        {t.states.map((s) => <div key={s} style={{ color: "var(--color-warn-text)" }}>{s}</div>)}
        {unsure && <CheckingAssays />}</div></div>
  );
}
export const ReasonLine = ({ text }) => <div style={{ display: "flex", gap: 7, ...small }}><Icon id="me" /><div dir="auto" style={{ minWidth: 0, overflowWrap: "anywhere", whiteSpace: "pre-line" }}>{text}</div></div>;

// the block of the form and of the hole's card: the origin (hole null: none yet) and the one box
export default function PlannedHoleWhy({ hole = null, reason, onReason }) {
  const store = useStore(), stamp = useAssayStamp(store.assays);
  return (<>
    {hole && <OriginLine hole={hole} ctx={originContext(store, stamp)} />}
    <TextField label={tr("Your reason")} rows={2} placeholder={tr("Why drill here?")} data-hole-reason="" value={reason || ""} onChange={(e) => onReason(e.target.value)} />
  </>);
}
