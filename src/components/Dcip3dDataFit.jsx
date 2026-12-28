// TASKS.csv #5984 — how well a 3D DC / IP model gives its readings back: a map with the poorly fitted ones counted where they were taken, the worst first in a list, and the one picked with its
// electrodes, what was measured, what the model gives and the error it was allowed. One electrode behind most of them is named: a poor contact there spoils every reading that uses it.
import React, { useMemo, useState } from "react";
import { fitDots, flagOf, labelOf, poorOf, readingsCsv, rolesOf, sharedElectrode } from "../lib/dcip3dReadings.js";
import { saveFile, safeFileName } from "../lib/desktop.js";
import { stampEpsg, stampLines, withStamp } from "../lib/provenance.js";
import { version as APP_VERSION } from "../../package.json";
import { t as tr } from "../lib/i18n.js";
import { Segmented } from "./toolParts.jsx";
import { splitUnit } from "./tileParts.jsx";
import { frameOf, km, Mark, MarkKey, MARKS, OffPicture, ScaleBar, useWidth } from "./Dcip3dDraw.jsx";

const MOST = 300; // rows in the list; the spreadsheet has them all
const whole = (v) => Math.round(v).toLocaleString(), minus = (s) => s.replace("-", "−");
const fig = (v) => { const a = Math.abs(v); return minus(a >= 100 ? whole(v) : a >= 10 ? v.toFixed(1) : v.toFixed(2)); };
const errorsOff = (v) => `${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}`;
const place = ([x, y]) => `\u2066${whole(x)} E, ${whole(y)} N\u2069`; // isolated: a pair in an Arabic sentence stays in its order

export function saveReadings({ model, data, project, name }) {
  const unit = splitUnit(model.property || "")[1] || "value", what = /^dc/.test(model.method) ? "resistivity" : "ip";
  const stamp = stampLines({ tool: "3D DC / IP data fit", version: APP_VERSION, epsg: stampEpsg(project), params: [`Model: ${model.name}`, "ERRORS_OFF = (observed - predicted) / error; + : measured higher than the model gives"] });
  saveFile({ suggestedName: `${safeFileName(`${name.replace(/\.[^.]+$/, "")} ${what} data fit`, "data_fit").slice(0, 80)}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: withStamp(readingsCsv(data, unit), stamp), encoding: "text" });
}

export default function Dcip3dDataFit({ data: d, picked, onPick }) {
  const [side, setSide] = useState("r"), [ref, w] = useWidth(), roles = rolesOf(d), poor = useMemo(() => poorOf(d), [d]), shared = useMemo(() => sharedElectrode(d, poor), [d, poor]);
  const at = picked != null && picked < d.n ? picked : poor[0] ?? null, el = (e) => d.electrodes[e];
  const f = frameOf(roles.area, w, 390), many = roles.receivers.length > 250, size = roles.shared || many ? 0.85 : 1;
  const { dots, poor: counts } = useMemo(() => fitDots(d, poor, side, (19 * size) / f.s), [d, poor, side, f.s, size]);
  const next = (list) => { const k = list.indexOf(at); onPick(list[(k + 1) % list.length]); }; // a count is pressed again: its next reading
  return (
    <div className="d3-fit">
      <div className="tl-card d3-map">
        <div className="d3-map-head"><b>{tr("{n} of {m} readings over 3 errors", { n: poor.length.toLocaleString(), m: d.n.toLocaleString() })}</b>
          <Segmented label={null} name={tr("Electrodes")} options={[["r", tr("Receivers")], ["c", tr("Currents")]]} value={side} onChange={setSide} /></div>
        <div ref={ref}><svg className="d3-ground" width={f.w} height={f.h} viewBox={`0 0 ${f.w} ${f.h}`} dir="ltr" role="group" aria-label={tr("Data fit")}>
          {!roles.shared && roles[side === "r" ? "currents" : "receivers"].map((i) => MARKS[side === "r" ? "c" : "r"](f.x(el(i)[0]), f.y(el(i)[1]), 0.62, i))}
          {at != null && <Array4 d={d} at={at} f={f} far={roles.far} under />}
          {dots.map(([x, y], i) => <circle key={i} cx={f.x(x)} cy={f.y(y)} r={many ? 2.4 : 3.6 * size} fill="#9aa5b1" />)}
          {counts.map((q) => { const on = q.readings.includes(at), list = q.readings, r = (list.length > 99 ? 12 : 9) * size; return (
            <g key={list[0]} role="button" tabIndex={0} aria-pressed={on} aria-label={tr("{n} readings", { n: list.length })} className="d3-count" onClick={() => next(list)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); next(list); } }}>
              <circle cx={f.x(q.x)} cy={f.y(q.y)} r={r} /><text x={f.x(q.x)} y={f.y(q.y) + 4}>{list.length}</text></g>); })}
          {at != null && <Array4 d={d} at={at} f={f} far={roles.far} />}
          <OffPicture roles={roles} electrodes={d.electrodes} f={f} box={roles.area} />
        </svg></div>
        <div className="d3-keys"><ScaleBar s={f.s} />{poor.length > 0 && <span><svg width="18" height="18" aria-hidden="true" className="d3-count"><circle cx="9" cy="9" r="8" /><text x="9" y="13">2</text></svg>{tr("Readings off")}</span>}
          <span><svg width="9" height="9" aria-hidden="true"><circle cx="4.5" cy="4.5" r="3.6" fill="#9aa5b1" /></svg>{tr("All fit")}</span>
          {!roles.shared && <MarkKey of={side === "r" ? "c" : "r"} />}</div>
        {shared && <div className="cp-warn">{tr("{a} of {n} use the electrode at {p}.", { a: shared.n, n: poor.length, p: place(el(shared.i)) })}</div>}
      </div>
      {poor.length > 0 && <div className="d3-side">
        <div className="tl-card"><div className="d3-list"><table><thead><tr>{[tr("Reading"), tr("Observed"), tr("Predicted"), tr("Errors off")].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{poor.slice(0, MOST).map((i) => <tr key={i} aria-selected={i === at} onClick={() => onPick(i)}><td><button type="button" data-btn-own="" dir="ltr">{labelOf(d, i)}</button></td>{[fig(d.observed[i]), fig(d.predicted[i]), errorsOff(d.off[i])].map((v, k) => <td key={k}><span dir="ltr">{v}</span></td>)}</tr>)}</tbody></table></div>
          {poor.length > MOST && <small>{tr("+ {n} more", { n: (poor.length - MOST).toLocaleString() })}</small>}</div>
        {at != null && <Reading d={d} i={at} roles={roles} />}
      </div>}
    </div>
  );
}

function Reading({ d, i, roles }) {
  const flag = flagOf(d, i), deleted = /_deleted$/.test(d.flag?.column || "");
  const ends = [["C1", "c"], ["C2", "c"], ["P1", "r"], ["P2", "r"]].map(([name, mark], k) => ({ name, mark, e: d.ends[4 * i + k] })).filter((q) => q.e >= 0);
  return (
    <div className="tl-card" data-reading={i}><b>{tr("Reading {n}", { n: labelOf(d, i) })}</b>
      <div className="d3-four">{[[tr("Observed"), fig(d.observed[i])], [tr("Predicted"), fig(d.predicted[i])], [tr("Allowed error"), `±${fig(d.error[i])}`]].map(([k, v]) => <div key={k}><small>{k}</small><b dir="ltr">{v}</b></div>)}
        {flag != null && <div title={d.flag.column}><small>{tr("Contractor's flag")}</small><b>{deleted ? (flag === "1" ? tr("Deleted") : tr("Not deleted")) : <bdi>{flag}</bdi>}</b></div>}</div>
      <div className="d3-ends">{ends.map(({ name, mark, e }) => { const far = roles.remotes.find((q) => q.i === e), [x, y] = d.electrodes[e]; return <React.Fragment key={name}><b><Mark of={far ? "m" : mark} />{name}</b><span dir="ltr">{whole(x)} E</span><span dir="ltr">{whole(y)} N{far ? ` (${km(far.m)})` : ""}</span></React.Fragment>; })}</div>
    </div>
  );
}

// the four electrodes of the reading picked, joined: under the dots the lines, over them the marks and names
function Array4({ d, at, f, far, under = false }) {
  const p = [0, 1, 2, 3].map((k) => d.ends[4 * at + k]).map((e) => (e >= 0 && !far.has(e) ? [f.x(d.electrodes[e][0]), f.y(d.electrodes[e][1])] : null)), [c1, c2, p1, p2] = p, tx = [c1, c2].filter(Boolean), rx = [p1, p2].filter(Boolean);
  const mid = (l) => [l.reduce((a, q) => a + q[0], 0) / l.length, l.reduce((a, q) => a + q[1], 0) / l.length], join = (l, colour, width) => l.length > 1 && <path d={`M${l[0]}L${l[1]}`} stroke={colour} strokeWidth={width} />;
  if (under) {
    const a = tx.length && rx.length ? mid(tx) : null, b = a && mid(rx), bow = a ? 0.2 * Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
    return <g aria-hidden="true">{join(rx, "#2a65cc", 5)}{join(tx, "#1a2028", 3)}{a && <path fill="none" d={`M${a}Q${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2 - bow} ${b}`} stroke="#2a65cc" strokeWidth="1.4" strokeDasharray="4 4" />}</g>;
  }
  // names: a pair side by side, and inside the picture
  const names = (list, dy) => { const on = list.filter(([, q]) => q), gap = on.length > 1 ? Math.max(0, 13 - Math.abs(on[0][1][0] - on[1][1][0]) / 2) : 0, first = on.length > 1 && on[0][1][0] <= on[1][1][0] ? -1 : 1;
    return on.map(([name, q], i) => <g key={name} className="d3-name" transform={`translate(${Math.min(f.w - 13, Math.max(13, q[0] + gap * (i ? -first : first)))} ${Math.min(f.h - 6, Math.max(13, q[1] + dy))})`}><rect x="-12" y="-11" width="24" height="15" rx="3" /><text y="1">{name}</text></g>); };
  return <g aria-hidden="true">{tx.map((q, i) => MARKS.c(q[0], q[1], 1.4, i))}{rx.map((q, i) => MARKS.r(q[0], q[1], 1.3, i))}{names([["C1", c1], ["C2", c2]], -14)}{names([["P1", p1], ["P2", p2]], 25)}</g>;
}
