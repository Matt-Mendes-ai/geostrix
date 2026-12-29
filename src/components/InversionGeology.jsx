// TASKS.csv #760, #5516 — the Forward model tab's Geology card (InversionPanel.jsx): a block model, GeoStrix's own units or a file's (its column chosen here), a density
// or susceptibility for each unit, and what stands in the way of a run. What is typed is kept in the project, a record a model, column and method (lib/geologyForward.js).
import React, { useMemo } from "react";
import NumberInput from "./NumberInput.jsx";
import { Chip } from "./CardPane.jsx";
import { DownMark } from "./foldMarks.jsx";
import { PickBox } from "./tileParts.jsx";
import { MAX_SENT, categoricalModels, forwardModels, unitChoices, unitModel, unitShares, modelUnits, modelBody, saysAir, typedValues, typedColumn, typedElsewhere, withTyped } from "../lib/geologyForward.js";
import { terrainElevationAt } from "../lib/inversion.js";
import { isTurned } from "../lib/turnedBlocks.js";
import { t as tr } from "../lib/i18n.js";

const text = (v) => (v == null ? "" : String(v)), num = (v) => (v === "" || v == null ? NaN : Number(v));
const percent = (s) => `\u2066${s > 0 && s < 0.001 ? "< 0.1" : +(100 * s).toFixed(s < 0.1 ? 1 : 0)} %\u2069`; // a number and its unit, left to right in every language

export function useGeology({ voxelModels, project, setForwardValues, method, modelId, terrain }) {
  const models = useMemo(() => forwardModels(voxelModels), [voxelModels]);
  const model = useMemo(() => { const own = categoricalModels(models); return models.find((m) => m.id === modelId) || (models.length === 1 ? models[0] : own.length === 1 ? own[0] : null); }, [models, modelId]);
  const list = project?.forwardValues, choices = useMemo(() => unitChoices(model), [model]), rotated = !!model?.rockUnits?.rotated || isTurned(model); // turned onto a mine grid (#5304): its blocks leave gaps and overlaps
  const column = choices ? typedColumn(list, model) : null, picked = choices?.find((c) => c.name === column);
  const view = useMemo(() => (rotated ? null : unitModel(model, column)), [model, column, rotated]);
  const units = useMemo(() => (view ? modelUnits(view) : []), [view]), shares = useMemo(() => unitShares(view), [view]);
  const typed = typedValues(list, model, column, method) || { background: "", units: {} };
  const save = (patch, col = column) => setForwardValues((l) => withTyped(l, model, col, method, patch));
  const isAir = (u) => typed.units[u.label] === "air", missing = units.filter((u) => !isAir(u) && !Number.isFinite(num(typed.units[u.label])));
  const body = () => {
    const props = Object.fromEntries(units.map((u) => [u.value, num(typed.units[u.label])]));
    const made = modelBody(view, props, num(typed.background), { air: new Set(units.filter(isAir).map((u) => u.value)), groundAt: terrain ? (x, y) => terrainElevationAt(terrain, x, y) : null, none: num(typed.none) });
    if (made.cells?.length > MAX_SENT) return { problem: tr("Over {max} blocks: import with a lower cell budget.", { max: MAX_SENT.toLocaleString() }) };
    return { ...made, typed: [num(typed.background), ...units.filter((u) => !isAir(u)).map((u) => props[u.value]), ...(Number.isFinite(num(typed.none)) ? [num(typed.none)] : [])] };
  };
  return { models, model, choices, rotated, column, picked, view, units, shares, typed, save, isAir, missing, body, list, ready: !!view && !missing.length, ground: !!terrain, name: model && (column ? `${model.name} · ${column}` : model.name) };
}

// a unit's name with a grey line under it, and its value in a box
const Line = ({ name, under, warn, children }) => (
  <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 112px", gap: 8, alignItems: "center" }}>
    <div style={{ minWidth: 0, fontSize: "var(--font-size-sm)", fontWeight: 600, overflowWrap: "anywhere", ...(warn ? { color: "var(--color-warn-text)" } : {}) }}><bdi>{name}</bdi>
      <div className="cp-note" style={{ fontWeight: 400 }}>{under}</div></div>
    {children}
  </div>);

export default function GeologyCard({ g, method, medians, onPick, note, needUnits }) {
  const { model, choices, column, picked, view, units, shares, typed, save, isAir, missing } = g, unit = method === "grav" ? "g/cm³" : "SI";
  const airWord = tr("Air"), none0 = tr("none"), choose = tr("Choose…"), modelWord = tr("Model"), ground = tr("Background"), noUnit = tr("No unit"); // said more than once
  const orange = { color: "var(--color-warn-text)" };
  const box = (value, onChange, name, asks = false) => <div className="tl-box" dir="ltr" style={asks ? { borderColor: "var(--color-warn-border)", background: "var(--color-warn-bg)" } : undefined}><NumberInput allowEmpty value={value ?? ""} placeholder={asks ? none0 : undefined} onChange={(v) => onChange(text(v))} aria-label={`${name} (${unit})`} /><i aria-hidden="true">{unit}</i></div>;
  const unitsOf = (n) => tr("{n} units", { n }), kindOf = (c) => (c.kind ? `${c.kind === "text" ? tr("text") : tr("codes")} · ${unitsOf(c.n)}` : tr("{n} values", { n: c.n.toLocaleString() }));
  // the unit at the end of a box is a list: this unit is air instead of a number
  const asAir = (u) => { const air = isAir(u), set = (v) => save({ units: { [u.label]: v } }), ask = missing.includes(u);
    const list = <select aria-label={`${u.label}: ${airWord}`} value={air ? "air" : ""} onChange={(e) => set(e.target.value)}><option value="">{unit}</option><option value="air">{airWord}</option></select>;
    return air ? <div className="tl-box tl-pick"><span aria-hidden="true">{airWord}</span><DownMark />{list}</div>
      : <div className="tl-box" dir="ltr" style={ask ? { borderColor: "var(--color-warn-border)", background: "var(--color-warn-bg)" } : undefined}><NumberInput allowEmpty value={typed.units[u.label] ?? ""} placeholder={ask ? none0 : undefined} onChange={(v) => set(text(v))} aria-label={`${u.label} (${unit})`} />
        <span className="tl-pick" style={{ flex: "none", display: "flex", alignItems: "center", padding: 0 }}><i aria-hidden="true">{unit}</i><DownMark />{list}</span></div>; };
  const medianOf = (u) => medians?.[u.value], filled = Object.fromEntries(units.filter((u) => medianOf(u) && !isAir(u)).map((u) => [u.label, String(+medianOf(u).median.toPrecision(3))]));
  const other = view && typedElsewhere(g.list, model, column, method, units.map((u) => u.label), typed.units);
  // the 3D view draws the blocks with a value: a file's other blocks count here too, which looked like a fault (Matt's yes, 2026-12-28). Merged on their own (cells: 0), the two counts differ
  const r = view && view !== model && model.rockUnits, count = (view?.cells.length || 0).toLocaleString(), hidden = r && r.cells ? view.cells.length - model.cells.length : 0;
  const blocks = r && !r.cells ? tr("{n} merged blocks", { n: count }) : tr("{n} blocks", { n: count });
  const air = units.some(isAir), none = shares.none.cells, asked = typed.none !== undefined; // asked: "Give them a value" was pressed; empty, they are the background still
  return (<>
    <PickBox label={modelWord} value={model?.id || ""} onChange={onPick} options={[...(g.models.length > 1 || !model ? [["", choose]] : []), ...g.models.map((m) => [m.id, m.name])]} />
    {choices?.some((c) => c.kind) && !g.rotated && <PickBox label={tr("Rock units from")} value={column} short={column || choose} onChange={(v) => save({}, v)} options={[...(column ? [] : [["", choose]]), ...choices.map((c) => [c.name, `${c.name} · ${kindOf(c)}`])]} />}
    {choices && !choices.some((c) => c.kind) && <div className="cp-note" role="status" style={orange}>{tr("No rock units in this model. Imported before v0.2.49? Import its file again.")}</div>}
    {g.rotated && <div className="cp-note" role="status" style={orange}>{tr("A rotated block model cannot be forward-modelled.")}</div>}
    {picked && !picked.kind && <><div className="cp-chips"><Chip warn>{tr("{n} different values", { n: picked.n.toLocaleString() })}</Chip></div>
      <div className="cp-note" role="status" style={orange}>{tr("{column} looks like a measurement, not rock units.", { column })}</div></>}
    {view && (<>
      <div className="cp-chips"><Chip>{blocks}</Chip>{hidden > 0 && <Chip>{tr("{n} not drawn: no value", { n: hidden.toLocaleString() })}</Chip>}<Chip>{unitsOf(units.length)}</Chip>
        {missing.length > 0 && missing.length < units.length && <Chip warn>{tr("{n} without a value", { n: missing.length })}</Chip>}
        {none > 0 && <Chip warn>{tr("{n} blocks without a unit", { n: none.toLocaleString() })}</Chip>}</div>
      {none > 0 && !Number.isFinite(num(typed.none)) && <div className="cp-note" style={orange}>{tr("{p} of the volume, counted as background.", { p: percent(shares.none.share) })}{!asked && <>{" "}<button type="button" data-btn-own="" className="sp-link" style={{ fontSize: "inherit" }} onClick={() => save({ none: "" })}>{tr("Give them a value")}</button></>}</div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 5 }} data-forward-units="">
        {units.map((u) => <Line key={u.value} name={u.label} warn={missing.includes(u)} under={<>{percent(shares.by[u.value] || 0)}{medianOf(u) && !isAir(u) && <>{" · "}{tr("logs: {v} ({n})", { v: +medianOf(u).median.toPrecision(3), n: medianOf(u).n })}</>}
          {saysAir(u.label) && missing.includes(u) && <>{" · "}<button type="button" data-btn-own="" className="sp-link" style={{ fontSize: "inherit" }} onClick={() => save({ units: { [u.label]: "air" } })}>{tr("Air?")}</button></>}</>}>{asAir(u)}</Line>)}
        {none > 0 && asked && <Line name={noUnit} under={percent(shares.none.share)}>{box(typed.none, (v) => save({ none: v }), noUnit)}</Line>}
        <Line name={ground} under={tr("rock around the model")}>{box(typed.background, (v) => save({ background: v }), ground, typed.background === "")}</Line>
      </div>
      {air && <div className="cp-note">{g.ground ? tr("Air counts under the terrain only, as 0.") : tr("No terrain: air is left out.")}</div>}
      {needUnits && <div className="cp-note">{tr("Log medians need the logs' units (Fine-tune, Drillholes).")}</div>}
      {Object.keys(filled).length > 0 && <button type="button" data-btn-own="" className="sp-link" onClick={() => save({ units: filled })} title={tr("Each unit gets its log samples' median, weak from a few; without samples, it stays as entered.")}>{tr("Use the log medians")}</button>}
      {other && <button type="button" data-btn-own="" className="sp-link" onClick={() => save({ units: other.units, ...(typed.background === "" ? { background: other.background } : {}) })}>{tr("Use the values of {model}", { model: other.model })}</button>}
      {note}
    </>)}
  </>);
}
