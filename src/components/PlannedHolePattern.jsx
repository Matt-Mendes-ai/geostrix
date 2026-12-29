// TASKS.csv #2449 (review #2325, WA uranium) — "Line / grid of holes…" in the planned-hole form: from the form's E / N, a bearing, a spacing
// and a count (and lines to the right of it), every hole with the form's azimuth, dip and length, its Elev from the ground under it (the
// terrain, else the surface between the collars) or the form's typed Elev. Pattern maths in lib/plannedPattern.js.
import React, { useMemo, useState } from "react";
import { t as tr } from "../lib/i18n.js";
import { useStore } from "../lib/store.jsx";
import { holeSeries, namedHoles } from "../lib/holeSeries.js"; // TASKS.csv #3433
import { holePattern, nextPatternNumber, MAX_PATTERN_HOLES } from "../lib/plannedPattern.js";
import { NumField, Note, TextField, BackLine } from "./plannedHoleFields.jsx"; // TASKS.csv #5946
import { handOrigin } from "../lib/plannedOrigin.js"; // TASKS.csv #6001
import { acrossLabel } from "../lib/metreUnits.js"; // TASKS.csv #5592

const Field = ({ value, onChange, ...box }) => <NumField value={value} onChange={(v) => onChange(v === "" ? "" : String(v)) /* the state is text: empty is 'not set' (#3926) */} {...box} />;

// start: { x, y, z } as typed in the form (strings or numbers); orient: { azimuth (grid), dip, length } or null when not valid;
// ground(x, y) -> z | NaN or null; groundLabel: the z_source words for it; startSource: those for the start Elev (#4311: a typed one or a collar's); onAdd(hole) as the form's
export default function PlannedHolePattern({ start, startSource = "typed (the pattern's start Elev)", orient, ground, groundLabel, onAdd, onClose }) {
  const { plannedHoles = [], collars = [] } = useStore();
  // TASKS.csv #3433 — the project's own hole series (GC23-0956 ... GC23-0988 -> GC23-, 989, 4 digits) offered as the prefix and the first number, as the single-hole form does (#3347)
  const series = useMemo(() => holeSeries(namedHoles(collars, plannedHoles), start) /* #6000 */, [collars, plannedHoles, start.x, start.y]);
  const [p, setP] = useState({ bearing: "", spacing: "", count: "", lines: "", lineSpacing: "", prefix: null /* null: not typed, the series (#3433) or PLAN- */, type: "" /* #2978 (3) */ });
  const [done, setDone] = useState(null);
  const set = (k) => (v) => { setP((q) => ({ ...q, [k]: v })); setDone(null); };
  const num = (v) => (v === "" || v == null ? NaN : Number(v));
  const offered = series?.prefix || "PLAN-";
  const prefix = (p.prefix == null ? offered : p.prefix.trim()) || "PLAN-";
  const inSeries = !!series && prefix === series.prefix;
  const first = useMemo(() => (inSeries ? series.next : nextPatternNumber(plannedHoles, prefix)), [inSeries, series, plannedHoles, prefix]);
  const pat = useMemo(() => holePattern({ x: num(start.x), y: num(start.y), bearingDeg: num(p.bearing), spacing: num(p.spacing), count: num(p.count), lineCount: p.lines === "" ? 1 : num(p.lines), lineSpacing: num(p.lineSpacing), prefix, firstNumber: first, minWidth: inSeries ? Math.max(2, series.width) : 2 }), [start.x, start.y, p, prefix, first]);
  const typedZ = num(start.z);
  // each hole's Elev: the ground under it, else the typed Elev; a hole with neither is not added
  const placed = useMemo(() => pat.holes.map((h) => { const g = ground ? ground(h.x, h.y) : NaN; return Number.isFinite(g) ? { ...h, z: Math.round(g * 10) / 10, zSource: typeof groundLabel === "function" ? groundLabel(h.x, h.y) : groundLabel /* #3335 — each hole's own words */ } : Number.isFinite(typedZ) ? { ...h, z: typedZ, zSource: startSource } : { ...h, z: null }; }), [pat, ground, groundLabel, typedZ, startSource]);
  const noZ = placed.filter((h) => h.z == null).length;
  const ready = !pat.error && placed.length > 0 && !noZ && !!orient;
  const add = () => {
    if (!ready) return;
    placed.forEach((h) => onAdd({ name: h.name, x: h.x, y: h.y, z: h.z, azimuth: orient.azimuth, dip: orient.dip, length: orient.length, zSource: h.zSource, notes: `pattern: line ${h.line}, hole ${h.station}`, origin: handOrigin() /* #6001 */, ...(p.type.trim() ? { type: p.type.trim() } : {}) /* #2978 (3) */ }));
    setDone(tr("{n} planned hole(s) added: {first} to {last}.", { n: placed.length, first: placed[0].name, last: placed[placed.length - 1].name }));
  };
  return (
    <div className="tl-card">
      <BackLine back={tr("Close")} onBack={onClose}>{tr("Line / grid of holes")}</BackLine>
      <Note>{tr("From the E / N above, every hole with the Az / Dip / Length above. Lines step to the right of the bearing.")}</Note>
      <div className="tl-pair">
        <Field label={tr("Bearing° (grid)")} value={p.bearing} onChange={set("bearing")} />
        <Field label={acrossLabel(tr("Spacing m"))} value={p.spacing} onChange={set("spacing")} />
        <Field label={tr("Holes")} value={p.count} onChange={set("count")} />
        <Field label={tr("Lines")} value={p.lines} onChange={set("lines")} placeholder="1" />
        <Field label={acrossLabel(tr("Line spacing m"))} value={p.lineSpacing} onChange={set("lineSpacing")} />
        <TextField label={tr("Hole type")} value={p.type} onChange={(e) => set("type")(e.target.value)} placeholder={tr("e.g. RC")} />{/* #2978 (3) — every hole of the pattern */}
      </div>
      <TextField label={tr("Name prefix")} value={p.prefix == null ? offered : p.prefix} onChange={(e) => set("prefix")(e.target.value)} />
      {pat.error === "too-many" && <Note warn>{tr("At most {n} holes in one pattern.", { n: MAX_PATTERN_HOLES })}</Note>}
      {!pat.error && placed.length > 0 && <Note>{tr("{n} hole(s), {first} to {last}; Elev from {src}.", { n: placed.length, first: placed[0].name, last: placed[placed.length - 1].name, src: ground ? (noZ || (typeof groundLabel !== "function" && placed.some((h) => h.zSource !== groundLabel)) /* #4287 (4): a function label was compared with strings, so the wording never named the interpolated ground */ ? tr("the ground where it is known, else the Elev above") : groundLabel === "the terrain under the hole" ? tr("the terrain") : tr("the ground interpolated between the nearest collars")) : tr("the Elev above") })}</Note>}
      {noZ > 0 && <Note warn>{tr("{n} hole(s) have no Elev: type one above.", { n: noZ })}</Note>}
      {!orient && <Note warn>{tr("Enter the Az, Dip and Length above (a length above 0).")}</Note>}
      {pat.error === "inputs" && <Note>{tr("Enter the E / N above, a bearing, a spacing and a number of holes; for more than one line, a line spacing.")}</Note>}
      <button type="button" onClick={add} disabled={!ready} className="gs-btn gs-btn--block" style={{ margin: 0, justifyContent: "center" }}>{ready ? tr("+ Add {n} hole(s)", { n: placed.length }) : tr("+ Add the holes")}</button>
      {done && <Note role="status">{done}</Note>}
    </div>
  );
}
