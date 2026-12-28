// TASKS.csv #4252 (Kendal review, Geophysics) — line data had no profile: a flight line could not be plotted as value against distance anywhere. The first look of a geophysicist at readings
// 1.1 m apart on 62 lines is a profile of one line (noise, spikes, a levelling step to its neighbour) and the tie lines. Opened by the survey card's 'Profile…': pick a line, see its values
// along it with the neighbouring lines faint behind, positioned by where they lie along the chosen one (so a line flown the other way still lines up). The maths is in lib/lineProfile.js.
import React, { useMemo, useState } from "react";
import { surveyKey } from "../lib/geophysSurveys.js";
import { surveyLines, lineProfile } from "../lib/lineProfile.js";
import { t as tr } from "../lib/i18n.js";
import { across, acrossFilled } from "../lib/metreUnits.js"; // a project in feet: the distances are in feet
import { PickBox } from "./tileParts.jsx"; // TASKS.csv #5947

const W = 300, H = 150, PAD = { l: 44, r: 8, t: 8, b: 24 };
const fmt = (v) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : Math.abs(v) >= 10 ? v.toFixed(1) : v.toPrecision(3));

export default function LineProfileBox({ survey, rows, units = "" }) {
  const pts = useMemo(() => rows.filter((r) => surveyKey(r) === survey && Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.value)), [rows, survey]);
  const lines = useMemo(() => surveyLines(pts), [pts]);
  const [pick, setPick] = useState("");
  const [near, setNear] = useState(true);
  const chosen = lines.find((l) => l.key === pick) || lines[0] || null;
  const prof = useMemo(() => (chosen ? lineProfile(lines, chosen.key, { neighbours: near ? 2 : 0, maxPoints: 700 }) : null), [lines, chosen, near]);
  if (!lines.length) return <div className="cp-note">{tr("No line column.")}</div>;
  const x = (d) => PAD.l + ((d - prof.d0) / Math.max(1e-9, prof.d1 - prof.d0)) * (W - PAD.l - PAD.r);
  const y = (v) => PAD.t + (1 - (v - prof.v0) / Math.max(1e-9, prof.v1 - prof.v0)) * (H - PAD.t - PAD.b);
  const path = (s) => s.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
  return (
    <div className="gs-survey-tool" data-line-profile="">
      <PickBox label={tr("Line")} value={chosen.key} onChange={setPick} options={lines.map((l) => [l.key, `${l.key}${l.tie ? ` (${tr("tie")})` : ""} · ${l.n.toLocaleString()}`])} />
      <label className="cp-tick"><input type="checkbox" checked={near} onChange={(e) => setNear(e.target.checked)} />{tr("Neighbours")}</label>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={tr("Profile")} style={{ display: "block", direction: "ltr" }}>
        <rect x={PAD.l} y={PAD.t} width={W - PAD.l - PAD.r} height={H - PAD.t - PAD.b} fill="none" stroke="var(--color-border)" />
        {prof.neighbours.map((s, i) => <path key={i} d={path(s.series)} fill="none" stroke="var(--color-text-faint)" strokeWidth="0.8" opacity="0.55" />)}
        <path d={path(prof.series)} fill="none" stroke="var(--color-primary)" strokeWidth="1.2" />
        {[prof.v1, prof.v0].map((v, i) => /* #5951: the highest at the top, as the curve; they were the other way round */ <text key={i} x={PAD.l - 4} y={i ? H - PAD.b : PAD.t + 8} textAnchor="end" fontSize="10" fill="var(--color-text-muted)">{fmt(v)}</text>)}
        <text x={PAD.l} y={H - 8} fontSize="10" fill="var(--color-text-muted)">{across(fmt(prof.d0))}</text>
        <text x={W - PAD.r} y={H - 8} textAnchor="end" fontSize="10" fill="var(--color-text-muted)">{across(fmt(prof.d1))}</text>
      </svg>
      <div className="cp-note">{acrossFilled(tr("{n} readings, {len} m long{units}."), { n: chosen.n.toLocaleString(), len: Math.round(prof.length).toLocaleString(), units: units ? `, ${units}` : "" })}</div>
    </div>
  );
}
