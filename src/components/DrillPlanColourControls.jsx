// TASKS.csv #2473 (review #2325, WA uranium) — the drill plan's "Colour by" in the Layout sidebar: one colour, the series (the old
// tick), a collar field (hole type, year, program...: lib/holeFilter collarAttrChoices) or a grade per hole (the highest result, or
// grade x length over the hole), with the classes drawn from the holes' own values (lib/drillPlan drillPlanColouring).
import React, { useMemo } from "react";
import { t as tr } from "../lib/i18n.js";
import { collarAttrChoices } from "../lib/holeFilter.js";
import { drillPlanColourBy, colourByKind } from "../lib/drillPlan.js";
import { useLeadCommodity } from "../lib/useLeadCommodity.js"; // TASKS.csv #3026 — the grade colourings open on the project's commodity
import { preferredElement } from "../lib/preferredElement.js";
import { elementOptionLabel } from "../lib/geochem.js"; // TASKS.csv #3026 — 'Al as Al2O3', as the key's unit reads it (#2914)
import { NumBox, Note, Over, Row } from "./layoutPanelParts.jsx"; // TASKS.csv #3926 (number boxes), #5779
// TASKS.csv #3926 — NumberInput hands back a number (null when emptied); the handlers here read e.target.value, so it goes back to them as text
const asEvent = (fn) => (v) => fn({ target: { value: v == null ? "" : String(v) } });

export default function DrillPlanColourControls({ sel, updateSelected, collars, assayElements, colouring, children = null }) { // children: a line of the plan's own under the choices (the results it marks, #5779)
  const fields = useMemo(() => collarAttrChoices(collars), [collars]);
  const elements = (assayElements || []).map((e) => e.symbol).filter(Boolean);
  const lead = useLeadCommodity();
  const unitOf = Object.fromEntries((assayElements || []).map((e) => [e.symbol, e.unit]));
  const { kind, key } = colourByKind(drillPlanColourBy(sel));
  const set = (by) => updateSelected({ colourBy: by, bySeries: by === "series" });
  const onKind = (k) => {
    if (k === "none" || k === "series") return set(k);
    if (k === "attr") return set(`attr:${fields.some((f) => f.key === key) ? key : fields[0]?.key || ""}`);
    return set(`${k}:${elements.includes(key) ? key : preferredElement(elements, null, lead) || ""}`); // #3026 — not the first alphabetically (Al on an iron ore)
  };
  const isGrade = kind === "max" || kind === "gt" || kind === "bi"; // bi: #2685
  const blank = colouring?.key?.find((k) => k.hollow);
  return (
    <>
      <Row label={tr("Colour")} title={tr("Colour the holes by")}>
        <select className="tl-in" aria-label={tr("Colour the holes by")} value={kind} onChange={(e) => onKind(e.target.value)}>
          <option value="none">{tr("One colour")}</option>
          <option value="series">{tr("Series (the hole id without its number)")}</option>
          {fields.length > 0 && <option value="attr">{tr("A collar field (hole type, year...)")}</option>}
          {elements.length > 0 && <option value="max">{tr("Highest grade in the hole")}</option>}
          {elements.length > 0 && <option value="gt">{tr("Grade × length over the hole")}</option>}
          {elements.length > 0 && <option value="bi">{tr("Best intercept, grade × length (cut-off)")}</option>}{/* #2685 */}
        </select>
      </Row>
      {kind === "attr" && (
        <Over label={tr("Collar field")}>
          <select className="tl-in" value={key} onChange={(e) => set(`attr:${e.target.value}`)}>
            {fields.map((f) => <option key={f.key} value={f.key}>{tr("{field} ({n} values)", { field: f.key, n: f.values.length })}</option>)}
          </select>
        </Over>
      )}
      {isGrade && (
        <Row label={tr("Element")}>
          <select className="tl-in" value={key} onChange={(e) => updateSelected({ colourBy: `${kind}:${e.target.value}`, bySeries: false, ...(kind === "bi" && e.target.value !== key ? { biCutoff: undefined } : {}) /* TASKS.csv #3716 (4) — a cut-off typed in one element's unit ('5' %) is not carried to the next ('5 g/t'): the plan goes back to its own P90 */ })}>
            {elements.map((s) => <option key={s} value={s}>{elementOptionLabel(s, unitOf[s])}</option>)}
          </select>
        </Row>
      )}
      {kind === "bi" && ( /* TASKS.csv #2685 — Best intercepts' rule, set on the plan */
        <>
          {[["biCutoff", tr("Cut-off"), tr("P90")], ["biDilution", tr("Internal dilution (m)"), "2"], ["biMinLength", tr("Min. length (m)"), "0"]].map(([k, label, ph]) => (
            <Row key={k} label={label}><NumBox allowEmpty min="0" aria-label={label} value={sel[k] ?? ""} placeholder={ph} onChange={asEvent((e) => updateSelected({ [k]: e.target.value === "" ? null : Number(e.target.value) }))} /></Row>
          ))}
        </>
      )}
      {isGrade && (
        <Note>
          {kind === "bi"
            ? tr("Each hole's best intercept as grade × length, by Best intercepts' rule. No cut-off typed: the element's 90th percentile. The key's classes break at the 50th, 75th and 90th percentile of the plan's holes.")
            : kind === "gt"
            ? tr("Each hole's grade × length is summed over its assayed metres, with no cut-off. The key's classes break at the 50th, 75th and 90th percentile of the plan's holes.")
            : tr("The key's classes break at the 50th, 75th and 90th percentile of the plan's holes.")}
          {blank ? " " + (kind === "bi" ? tr("Holes never assayed for this element are crossed rings; assayed holes with no interval at the cut-off are hollow rings.") /* #3375 */ : tr("Holes with no result for this element are hollow rings.")) : ""}
        </Note>
      )}
      {fields.length > 0 && ( /* TASKS.csv #2686 — a symbol shape by a collar field, beside the colour */
        <Over label={tr("Symbol shape by")}>
          <select className="tl-in" value={sel.shapeBy || ""} onChange={(e) => updateSelected({ shapeBy: e.target.value || null })} title={tr("The field's three commonest values get a square, a triangle and a diamond; every other value keeps the circle.")}>
            <option value="">{tr("Circles only")}</option>
            {fields.map((f) => <option key={f.key} value={f.key}>{tr("{field} ({n} values)", { field: f.key, n: f.values.length })}</option>)}
          </select>
        </Over>
      )}
      {children}
    </>
  );
}
