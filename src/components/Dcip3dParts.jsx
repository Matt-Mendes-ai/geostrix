// TASKS.csv #5779 (group 8) — what the two 3D DC / IP tools (several lines, an electrode array) share: the size-and-memory card, the uncertainty boxes, the gold action (an
// estimate first, then the inversion) and what stands under it. The panels keep their own requests and results.
import React, { useState } from "react";
import { Play, Box as Cube } from "./icons.js";
import { Chip } from "./CardPane.jsx";
import { UnitBox } from "./tileParts.jsx";
import NumberInput from "./NumberInput.jsx";
import MoreFold from "./MoreFold.jsx";
import { cancelInversionJob } from "../lib/inversionJobs.js";
import { planReasons } from "../lib/memoryRefusal.js"; // TASKS.csv #5862
import { t as tr } from "../lib/i18n.js";

export const minutes = (s) => (s < 90 ? tr("{s} s", { s: Math.round(s) }) : s < 5400 ? tr("{m} min", { m: Math.round(s / 60) }) : tr("{h} h", { h: (s / 3600).toFixed(1) }));
export const text = (v) => (v == null ? "" : String(v));
// over a result, in its card; notes: what in the model needs a look, a line each, and more: the rest of it, behind Details (Dcip3dSaid.js, #5980)
export const outcome = (msg) => msg?.ok && msg.text && <><div className="cp-note" role="status">{msg.text}</div>{msg.notes?.map((n) => <div key={n} className="cp-warn" role="alert">{n}</div>)}{msg.more && <MoreFold summary={tr("Details")} style={{ marginBottom: 0 }}><div className="cp-note">{msg.more}</div></MoreFold>}</>;
// TASKS.csv #5973 — the job runner's word on a run of this tool ("lines", "array") that failed after it had started; msg.run: "Inverting…", over by then
export const jobFailed = (job, tool) => job?.error && job.meta?.dcip3d === tool && { at: job.id, text: job.error };
export const said = (msg) => (msg ? { text: msg.text, level: msg.ok ? "info" : "error" } : null);

// "±5 % + 1 ohm·m": an uncertainty on a folded card's line
export const trust = (pct, floor, unit) => [Number(pct) > 0 && `±${pct} %`, Number(floor) > 0 && `${Number(pct) > 0 ? "+ " : "±"}${floor} ${unit}`].filter(Boolean).join(" ");

const figures = (plan) => [tr("{n} readings", { n: plan.readings.toLocaleString() }), tr("{n} electrodes", { n: plan.electrodes }), tr("{n} cells", { n: plan.active.toLocaleString() }), `${(plan.peakRamBytes / 1e9).toFixed(1)} GB`, `≈ ${minutes(plan.seconds)}`];

// plan: the engine's estimate; note: the cell it fell back to. A chip opens the whole sentence; a refusal is always in view.
function Size({ plan, note, estimate, running, titled }) {
  const [open, setOpen] = useState(false);
  const again = <button data-btn-own="" className="sp-link" type="button" onClick={estimate} disabled={running}>{tr("Estimate again")}</button>;
  return (<>
    <div className="tl-line">{titled && <b style={{ maxWidth: "none", textAlign: "start" }}>{tr("Size and memory")}</b>}{again}</div>
    <div className="cp-chips" aria-live="polite">
      {figures(plan).map((f) => <Chip key={f} open={open} onClick={() => setOpen(!open)}>{f}</Chip>)}{plan.ok && <Chip>{tr("OK to run")}</Chip>}
    </div>
    {open && <div className="cp-note" role="status">{tr("{readings} readings, {electrodes} electrodes; mesh {cells} cells ({active} below ground). Memory about {ram} GB; time about {t} on a typical laptop.", {
      readings: plan.readings.toLocaleString(), electrodes: plan.electrodes, cells: plan.cells.toLocaleString(), active: plan.active.toLocaleString(), ram: (plan.peakRamBytes / 1e9).toFixed(1), t: minutes(plan.seconds) })}</div>}
    {!plan.ok && <div className="cp-note" role="alert" style={{ color: "var(--color-danger-fg)" }}>{planReasons(plan, { fewer: plan.fewer })}</div>}
    {note && <div className="cp-note">{note}</div>}
  </>);
}
export const sizeStep = ({ plan, ready, ...rest }) => plan && { key: "size", label: tr("Size and memory"), head: false, open: plan.ok ? undefined : "always", sum: figures(plan).join(" · "), body: <Size plan={plan} titled={!ready && plan.ok} {...rest} /> };

export const runAction = ({ plan, estimate, run, running }) => (plan
  ? { label: running ? tr("Inverting…") : tr("Invert in 3D"), onClick: run, disabled: running || !plan.ok, icon: <Play size={14} /> }
  : { label: running ? tr("Inverting…") : tr("Estimate"), onClick: estimate, disabled: running, title: tr("Estimate first"), icon: <Cube size={14} /> });
export const stopButton = (running, job) => running && job?.meta?.dcip3d && <button type="button" className="gs-btn gs-btn--block" onClick={() => cancelInversionJob()}>{tr("Cancel")}</button>;

const Unit = ({ unit, children }) => <div className="tl-box" dir="ltr">{children}<i>{unit}</i></div>;
// what one kind of reading is trusted to: a percentage and a floor. pct, floor: [value, what a screen reader calls it, the hint in an empty box]
export const Trust = ({ name, unit, pct, floor, onPct, onFloor, need }) => (
  <div className="cp-err" data-need={need}><span>{name}</span>
    <Unit unit="%"><NumberInput allowEmpty min={0} value={pct[0]} placeholder={pct[2]} onChange={(v) => onPct(text(v))} aria-label={pct[1]} /></Unit>
    <Unit unit={unit}><NumberInput allowEmpty min={0} value={floor[0]} placeholder={floor[2] || tr("floor")} onChange={(v) => onFloor(text(v))} aria-label={floor[1]} /></Unit>
  </div>);
export const SupportBox = ({ value, onChange }) => <UnitBox label={tr("Support cut-off")} title={tr("0.5 = support at the depth the deepest readings sense. Each column ends at its deepest cell reaching this; below is extrapolated, not data.")} min={0} max={1} step={0.05} value={value} onChange={(v) => onChange(text(v))} />;
