// TASKS.csv #5779, group 10 (Matt, 2026-12-26: "as drawn") — what Probable grade and its drill program share on screen: the caution, the bar of low / middle / high grade × metres on one
// scale, a row per planned hole, a row per suggested hole, and the pictures of the four rules. The sums are lib/targetingRows.js's; loaded with ProbableGradePanel.jsx.
import React, { useState } from "react";
import { t as tr } from "../lib/i18n.js";
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #5860
import { coverageNote } from "../lib/drillPlanner/coverageNote.js"; // TASKS.csv #4270
import { activeActual, fmt, predictionState } from "../lib/drillPlanner/predictionInputs.js";
import { gtBar, gtScale } from "../lib/targetingRows.js";
import { shownDay } from "../lib/localDate.js"; // TASKS.csv #2702
import { metresBlock } from "../lib/metresBlock.js";
import { MetresNote } from "./MetresOnly.jsx";

// always in view (design.md 5); the whole sentences are in Help
export const Caution = () => <div role="note" className="tl-caution">{tr("Predicted from nearby holes, not measured. The range covers hole spacing and variogram only, not wrong geology.")}</div>;

const pct = (v) => `${Math.round(100 * v)}%`, chance = (p) => `${Math.round((p.pHit || 0) * 100)} %`, minus = (v) => String(v).replace("-", "−");
const lowMidHigh = (p) => p.gt.map((v) => fmt(v)).join(" / ");
const amber = { color: "var(--color-warn-text)" };
function GtBar({ p, end }) {
  const b = gtBar(p, end);
  return <div className="tl-gt" dir="ltr" aria-hidden="true">{b && <><i style={{ left: pct(b.from), width: `max(6px, ${pct(b.to - b.from)})` }} /><b style={{ left: pct(b.mid) }} /></>}</div>;
}
const kindOf = (p) => `${p.element}|${p.unit}`;

// the planned holes' own frozen predictions, side by side: chance, bar, a typical hit, low / middle / high. One scale per element and unit
export function HoleChances({ holes }) {
  const preds = holes.map((h) => h.prediction).filter(Boolean), ends = {}, ruleOf = (p) => `${kindOf(p)}|${p.rules?.cutoff}|${p.rules?.minLength}`, mixed = new Set(preds.map(ruleOf)).size > 1;
  for (const k of new Set(preds.map(kindOf))) ends[k] = gtScale(preds.filter((p) => kindOf(p) === k));
  return (<>
    <div className="tl-line"><small>{tr("Hole")}</small><small>{tr("Chance of an intercept")}</small></div>
    <div role="list" className="tl-grades">
      {holes.map((h) => {
        const p = h.prediction, state = predictionState(h), ok = p && !p.beyond, some = ok && Math.round((p.pHit || 0) * 100) > 0, unit = p?.unit ? gradeUnitLabel(p.element, p.unit) : "";
        const tip = ok ? tr("At {c} {unit}: a {p} % chance of an intercept.", { c: fmt(p.rules.cutoff), unit, p: Math.round((p.pHit || 0) * 100) }) : undefined;
        return (
          <div key={h.id} role="listitem" data-hole-chance="" title={[tip, state === "kept" && tr("Drilled: kept as made ({date}).", { date: shownDay(p.date) })].filter(Boolean).join("\n") || undefined}>
            <div className="tl-line"><b><bdi>{h.name}</bdi></b><b><bdi>{ok ? chance(p) : "—"}</bdi></b></div>
            {ok && <GtBar p={p} end={ends[kindOf(p)]} />}
            {some && <div className="tl-line"><small><bdi>{p.hitLength ? tr("{m} m at {g} {unit}", { m: fmt(p.hitLength[1]), g: fmt(p.hitGrade[1]), unit }) : ""}</bdi></small><small dir="ltr">{lowMidHigh(p)}</small></div>}
            {ok && mixed && <small><bdi>{p.element} ≥ {fmt(p.rules.cutoff)} {unit}</bdi></small>}
            {p?.beyond && <small>{tr("Beyond the drilling: no prediction.")}</small>}
            {state === "moved" && <small style={amber}>{tr("Moved since: predict again.")}</small>}
            {ok && coverageNote(p) && <small style={amber}>{coverageNote(p)}</small>}
          </div>
        );
      })}
    </div>
    <small>{tr("Bars: grade × metres, low / middle / high")}</small>
  </>);
}

// TASKS.csv #5946 — one hole's own prediction, under its row and in its card in Planned holes: the same figures and bar, with the cut-off they are for; what became of the hole since, and its
// result once drilled (#3962 P3; #5126: one with no like-for-like depths says nothing). scaleOf: one scale over all the holes, as above
export const scaleOf = (holes) => { const preds = holes.map((h) => h.prediction).filter((p) => p && !p.beyond), ends = {}; for (const k of new Set(preds.map(kindOf))) ends[k] = gtScale(preds.filter((p) => kindOf(p) === k)); return ends; };
export function HoleChance({ hole, ends, whole = false }) {
  const p = hole.prediction; if (!p) return null;
  const state = predictionState(hole), unit = p.unit ? gradeUnitLabel(p.element, p.unit) : "" /* #5860 */, a = p.beyond ? null : activeActual(hole), some = Math.round((p.pHit || 0) * 100) > 0;
  return (
    <div data-prediction="" className="tl-grades"><div>
      {p.beyond ? <small>{tr("Beyond the drilling: no prediction.")}</small> : (<>
        {metresBlock() && <MetresNote />}{/* TASKS.csv #5362: kept as made, but its depths are along a path that is wrong in feet */}
        <div className="tl-line" title={tr("At {c} {unit}: a {p} % chance of an intercept.", { c: fmt(p.rules.cutoff), unit, p: Math.round((p.pHit || 0) * 100) })}><span>{tr("Chance of an intercept")}</span><b><bdi>{chance(p)}</bdi></b></div>
        <GtBar p={p} end={ends?.[kindOf(p)] ?? gtScale([p])} />
        <div className="tl-line"><small><bdi>{some && p.hitLength ? tr("{m} m at {g} {unit}", { m: fmt(p.hitLength[1]), g: fmt(p.hitGrade[1]), unit }) : ""}</bdi></small>{some && <small dir="ltr">{lowMidHigh(p)}</small>}</div>
        <small><bdi>{p.element} ≥ {fmt(p.rules.cutoff)} {unit}</bdi></small>
        {whole && <small>{tr("Bars: grade × metres, low / middle / high")}</small>}
        {coverageNote(p) && <small data-prediction-coverage="" style={amber}>{coverageNote(p)}</small>}
      </>)}
      {state === "moved" && <small style={amber}>{tr("Moved since: predict again.")}</small>}
      {state === "kept" && <small>{tr("Drilled: kept as made ({date}).", { date: shownDay(p.date) })}</small>}
      {a && a.where !== "none" && <small data-actual="" style={a.where === "inside" ? undefined : amber}>{tr(a.where === "inside" ? "Drilled: {gt} grade × metres, inside the range." : a.where === "below" ? "Drilled: {gt} grade × metres, below the range: the model was optimistic here." : "Drilled: {gt} grade × metres, above the range.", { gt: fmt(a.gt) })}</small>}
    </div></div>
  );
}

// the suggested holes in their order: pad, design, bar, chance; a row opens on its reason and its totals. above: how many are over the line
export function ProgramRows({ rows, above, padOf, whole, why }) {
  const [open, setOpen] = useState(null), end = gtScale(rows.map((r) => r.pred));
  return (<>
    <ol className="tl-program">
      {rows.map(({ h, i, pred }) => {
        const ok = pred && !pred.beyond, on = open === h.id;
        return (<React.Fragment key={h.id}>
          {i === above && i < rows.length && <li data-program-line="">{tr("Below the line: under a quarter of the first.")}</li>}
          <li data-program-hole="" style={{ opacity: i < above ? 1 : 0.65 }}>
            <button type="button" data-btn-own="" aria-expanded={on} title={whole(h)} onClick={() => setOpen(on ? null : h.id)}>
              <i>{h.order}</i>
              <div><div className="tl-line"><b><bdi>{padOf(h)}</bdi></b><small dir="ltr">{h.azimuth}° / {minus(h.dip)}° / {h.length} m</small></div><GtBar p={pred} end={end} /></div>
              <b><bdi>{ok ? chance(pred) : "—"}</bdi></b>
            </button>
            {on && <div className="tl-why">
              <div>{whole(h)}</div>
              <div>{ok ? tr("Grade × metres, low / middle / high: {a} / {b} / {c}", { a: fmt(pred.gt[0]), b: fmt(pred.gt[1]), c: fmt(pred.gt[2]) }) : tr("Beyond the drilling: no prediction.")}</div>
              <div>{why(h)}</div>
            </div>}
            {ok && coverageNote(pred) && <small style={amber}>{coverageNote(pred)}</small>}{/* #4270 */}
          </li>
        </React.Fragment>);
      })}
    </ol>
    {end > 0 && <small>{tr("Bars: grade × metres, low / middle / high")}</small>}
  </>);
}

const Pic = ({ children }) => <svg width="46" height="26" viewBox="0 0 46 26" aria-hidden="true">{children}</svg>;
const gold = "var(--color-accent)", green = "var(--color-tile-icon)", soft = "var(--color-tile-soft)";
// the four rules, each with its picture; what each one counts is its tooltip
export const ruleOptions = () => [
  ["balanced", tr("Balanced"), tr("Balanced: the middle grade × metres plus κ × its spread, per $."), <Pic key="b"><path d="M8 20H38M23 5V20M10 9H36" stroke={green} strokeWidth="2" fill="none" /><circle cx="10" cy="12" r="4" fill={gold} /><circle cx="36" cy="12" r="4" fill={soft} /></Pic>],
  ["hit", tr("Most likely to hit"), tr("Most likely to hit: the chance of an intercept, per $; near known grade."), <Pic key="h"><circle cx="23" cy="13" r="11" fill={gold} opacity="0.35" /><circle cx="23" cy="13" r="6.5" fill={gold} /><circle cx="23" cy="13" r="2.5" fill="var(--color-warn-text)" /></Pic>],
  ["metal", tr("Most metal"), tr("Most metal found: the expected grade × metres, per $."), <Pic key="m"><path d="M8 22V15H15V22ZM19 22V9H26V22ZM30 22V3H37V22Z" fill={gold} /></Pic>],
  ["learn", tr("Learn the most"), tr("Learn the most: the ground the model knows least, per $; step-outs."), <Pic key="l"><circle cx="12" cy="15" r="5" fill={soft} /><circle cx="32" cy="12" r="8" fill="none" stroke={green} strokeWidth="1.8" strokeDasharray="3 3" /></Pic>],
];
