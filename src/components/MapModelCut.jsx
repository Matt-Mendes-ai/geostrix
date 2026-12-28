// TASKS.csv #3936 — Model from map's offer to cut a regional map's order down to what GemPy takes (lib/mapOrderCut.js): what the cut would do and why,
// before the run. #5949 (Matt, 2026-12-28: "Shorten it") — a count per reason; the units and their figures on hover, or below it
// after a click (a long tip can be cut, and the keyboard has no hover): 31 named units filled the panel.
import React, { useState } from "react";
import { t as tr } from "../lib/i18n.js";
import { plainLith } from "../lib/lithText.js";
import { GEMPY_MAX_SURFACES } from "../lib/gempyLimits.js";

const line = { margin: "3px 0", lineHeight: 1.4 };
const names = (list) => list.map((x) => plainLith(x)).join(", ");
function Count({ why, tip, children }) {
  const [open, setOpen] = useState(false);
  return <div style={line}><button type="button" data-btn-own="" data-cut-why={why} className="sp-link" aria-expanded={open} title={tip} style={{ fontSize: "inherit" }} onClick={() => setOpen((v) => !v)}>{children}</button>{open && <div tabIndex={0} style={{ whiteSpace: "pre-line", maxHeight: 140, overflowY: "auto" }}>{tip}</div>}</div>;
}

// #5966 — what was merged and by what rule: one group or formation; one age and one rock; one age, where the names say no rock
const count = (list) => ({ n: list.reduce((n, m) => n + m.members.length, 0), k: list.length });
function tipOf(m) {
  const name = plainLith(m.name), list = names(m.members);
  if (m.why === "group") return tr("Merged into {name}, one group or formation next to each other in the order: {list}.", { name, list });
  return m.rock ? tr("Merged into {name}, the same mapped age ({age}) and rock next to each other in the order: {list}.", { name, age: m.key, list }) : tr("Merged into {name}, the same mapped age ({age}) next to each other in the order: {list}.", { name, age: m.key, list });
}
export function CutReasons({ plan }) {
  const outside = plan.leftOut.filter((x) => x.why === "outside"), ranked = plan.leftOut.filter((x) => x.why === "rank");
  const rules = [["group", plan.merged.filter((m) => m.why === "group"), (l) => tr("{n} merged into {k}: same group", count(l))], ["rock", plan.merged.filter((m) => m.why === "age" && m.rock), (l) => tr("{n} merged into {k}: same age and rock", count(l))],
    ["age", plan.merged.filter((m) => m.why === "age" && !m.rock), (l) => tr("{n} merged into {k}: same age", count(l))]];
  return (<>
      {outside.length > 0 && <Count why="outside" tip={tr("Left out, mapped only outside the drilled area (the holes and {m} m round them): {list}.", { m: plan.marginM.toLocaleString(), list: names(outside.map((x) => x.unit)) })}>{tr("{n} left out: outside the drilled area", { n: outside.length })}</Count>}
      {rules.map(([why, list, text]) => list.length > 0 && <Count key={why} why={why} tip={list.map(tipOf).join("\n")}>{text(list)}</Count>)}
      {ranked.length > 0 && <Count why="rank" tip={tr("Left out, with the least mapped area in the drilled area and the shortest contacts with other units: {list}.", { list: ranked.map((x) => tr("{unit} ({a} km², {c} km of contact)", { unit: plainLith(x.unit), a: x.areaKm2 >= 0.01 ? x.areaKm2 : "< 0.01", c: x.contactKm })).join(", ") })}>{tr("{n} left out: least area and contact", { n: ranked.length })}</Count>}
  </>);
}

export default function CutOffer({ plan, onTake, onChange }) {
  return (
    <div role="status" style={{ fontSize: "var(--font-size-xs)", border: "1px solid var(--color-warn-text)", borderRadius: 6, padding: "6px 8px", margin: "8px 0" }}>
      <div style={{ ...line, fontWeight: 600 }}>{tr("GemPy takes at most {max} units in one model, and this order has {n}. GeoStrix can cut it down to {k}:", { max: GEMPY_MAX_SURFACES, n: plan.before, k: plan.after })}</div>
      <CutReasons plan={plan} />
      {plan.leftOut.length > 0 && <div style={{ ...line, color: "var(--color-text-muted)" }}>{tr("Left-out units are kept on the map as 'other (left out)'; nothing is deleted.")}</div>}
      <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
        <button type="button" onClick={onTake} className="gs-btn gs-btn--sm">{tr("Cut the order down for me")}</button>
        <button type="button" onClick={onChange} className="gs-btn gs-btn--quiet gs-btn--sm" title={tr("Take the cut and go to the order and roles to change it")}>{tr("Change these")}</button>
      </div>
    </div>
  );
}
