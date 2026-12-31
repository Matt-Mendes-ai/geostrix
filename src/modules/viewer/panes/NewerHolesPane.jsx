// TASKS.csv #6117 (Matt's yes, 2026-12-31: the side panel beside the 3D view) — a grade block model against newer drillholes, bench by bench: a table and a small
// plot here, the chosen bench's blocks and the holes' grades in the 3D view (benchView.js). The figures are lib/newerHoles.js's; it changes nothing in the project.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import AdvancedFold, { changedOf } from "../../../components/AdvancedFold.jsx";
import { ChevronDown, ChevronUp, Download, FileBarChart2, Rows3 } from "../../../components/icons.js";
import { PickBox, Squares, StepBox, UnitBox } from "../../../components/tileParts.jsx";
import { version as APP_VERSION } from "../../../../package.json";
import { onAsked, takeAsked } from "../../../lib/blockModelLinks.js";
import { budgetPause } from "../../../lib/compactTable.js";
import { safeFileName, saveFile } from "../../../lib/desktop.js";
import { gradeUnitLabel } from "../../../lib/geochemColumns.js";
import { offersGradeTonnage } from "../../../lib/gradeTonnage.js";
import { collarAttrChoices } from "../../../lib/holeFilter.js";
import { collarsWithPick } from "../../../lib/holePick.js";
import { t as tr } from "../../../lib/i18n.js";
import { scopeOf, useKeptPane } from "../../../lib/keptState.js";
import { requestModuleAction } from "../../../lib/menuRequests.js";
import { metresBlock } from "../../../lib/metresBlock.js";
import { benchHeightOf, compareNewerHoles, modelBasis } from "../../../lib/newerHoles.js";
import { stampEpsg, stampLines, withStamp } from "../../../lib/provenance.js";
import { useStore } from "../../../lib/store.jsx";
import { viewCentre } from "../../../lib/viewCentreShare.js";
import { makeSplit, setPicking } from "../compareView.js";
import { benchGroup, dropGroup } from "../benchView.js";

const grade = (v) => (v == null ? "—" : Number(v.toPrecision(v < 0.1 ? 2 : 3)).toString());
const floorText = (v) => v.toLocaleString("en-CA", { maximumFractionDigits: 1 });
const signed = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}`;
const HOLES = "#4a5563", MODEL = "#c0392b"; // the plot's two, as the drawing Matt chose
const cell = { paddingBlock: 3, paddingInlineStart: 4, paddingInlineEnd: 1, textAlign: "end", whiteSpace: "nowrap" };

// the models this can compare: a grade with a name
export const comparable = (m) => !!m?.params?.element && !m.valueLabels && !m.params.source && offersGradeTonnage(m);

function Plot({ benches, at, onPick }) {
  const row = Math.max(8, Math.min(14, 260 / benches.length)), H = benches.length * row, W = 236, L = 42, top = benches.reduce((m, b) => Math.max(m, b.model, b.holes + (b.enough ? 2 * (b.se || 0) : 0)), 0) * 1.05 || 1;
  const x = (v) => L + (Math.max(0, Math.min(v, top)) / top) * (W - L - 6), y = (i) => (i + 0.5) * row, line = (f) => benches.map((b, i) => (b.enough ? `${x(f(b)).toFixed(1)},${y(i).toFixed(1)}` : null)).filter(Boolean).join(" ");
  const step = Math.ceil(13 / row);
  return (
    <svg viewBox={`0 0 ${W} ${H + 15}`} role="img" aria-label={tr("Holes and model by bench")} style={{ width: "100%", display: "block" }}>
      {benches.map((b, i) => <g key={b.k} onClick={() => onPick(b.k)} style={{ cursor: "pointer" }}>
        <rect x={0} y={i * row} width={W} height={row} fill={b.k === at ? "#fdf4e6" : "transparent"} />
        {i % step === 0 && <text x={L - 5} y={y(i) + 3.5} textAnchor="end" fontSize="10" fill="#55606e">{floorText(b.floor)}</text>}
        {b.enough && b.se != null && <rect x={x(b.holes - 2 * b.se)} y={y(i) - row * 0.3} width={Math.max(1, x(b.holes + 2 * b.se) - x(b.holes - 2 * b.se))} height={row * 0.6} fill="#d3d7dd" />}
      </g>)}
      {[0, 0.5, 1].map((f) => <g key={f} pointerEvents="none"><line x1={x(top * f)} x2={x(top * f)} y1={0} y2={H} stroke="#e6e8eb" /><text x={x(top * f)} y={H + 11} textAnchor={f === 1 ? "end" : "middle"} fontSize="10" fill="#55606e">{Number((top * f).toPrecision(2))}</text></g>)}
      <g pointerEvents="none">
        <polyline points={line((b) => b.holes)} fill="none" stroke={HOLES} strokeWidth="1.5" /><polyline points={line((b) => b.model)} fill="none" stroke={MODEL} strokeWidth="1.5" />
        {benches.map((b, i) => <g key={b.k} opacity={b.enough ? 1 : 0.4}><circle cx={x(b.holes)} cy={y(i)} r="3" fill={b.enough ? HOLES : "#fff"} stroke={HOLES} /><rect x={x(b.model) - 2.7} y={y(i) - 2.7} width="5.4" height="5.4" fill={b.enough ? MODEL : "#fff"} stroke={MODEL} /></g>)}
      </g>
    </svg>
  );
}

const Difference = ({ b }) => (b.pct == null ? <span title={tr("Too few samples")}>—</span> : <span dir="ltr">{signed(Math.round(b.pct))}</span>);
const inkOf = (b) => (!b.enough ? "var(--color-text-muted)" : b.clear ? (b.pct > 0 ? "var(--color-danger-fg)" : "var(--color-link)") : "inherit");

export default function NewerHolesPane({ header, visibleHoles }) {
  const { voxelModels, assays, assayElements, collars, survey, desurveyMethod, project, getProjectToken } = useStore();
  const elementUnits = useMemo(() => Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])), [assayElements]);
  const scope = scopeOf(getProjectToken()), models = useMemo(() => voxelModels.filter(comparable), [voxelModels]);
  const [kept, keep] = useKeptPane(scope, "newer-holes", {}), set = (patch) => keep({ ...kept, ...patch });
  const setRef = useRef(set); setRef.current = set;
  useEffect(() => onAsked(() => { const id = takeAsked("newer"); if (id != null) setRef.current({ id, bench: null, datum: 0, which: null, leastM: null, at: null }); }), []);
  const model = models.find((m) => m.id === kept.id) || models[models.length - 1] || null, basis = useMemo(() => modelBasis(model), [model]);
  const benchH = kept.bench ?? benchHeightOf(model), datum = kept.datum ?? 0, cut = kept.cut !== false, leastM = kept.leastM || null;
  const choices = useMemo(() => collarAttrChoices(collars), [collars]), assayed = useMemo(() => new Set(assays.map((a) => a.hole_id)), [assays]);
  const which = kept.which ?? (basis.used ? "unused" : "");
  const newer = useMemo(() => {
    const list = !which ? [] : which === "unused" ? collars.filter((c) => !basis.used?.has(c.hole_id) && assayed.has(c.hole_id)) : which === "checked" ? collars.filter((c) => visibleHoles?.[c.hole_id] !== false) : collarsWithPick(collars, which);
    return new Set(list.map((c) => c.hole_id));
  }, [which, collars, basis, assayed, visibleHoles]);
  const blocked = metresBlock(project);

  const [run, setRun] = useState(null); // { of: what it was made from, r | error }
  const of = useMemo(() => ({}), [model, newer, assays, survey, desurveyMethod, elementUnits, benchH, datum, cut, leastM]); // a new one for new inputs
  useEffect(() => {
    if (!model || !newer.size || blocked) { setRun(null); return undefined; }
    const ac = new AbortController(), t = setTimeout(() => {
      compareNewerHoles({ model, assays, collars, survey, desurveyMethod, newer, used: basis.used }, { ...basis, elementUnits, benchH, datum, cap: cut ? basis.cap : null, leastM }, { pause: budgetPause(), signal: ac.signal })
        .then((r) => setRun({ of, r }), (e) => { if (!e.cancelled) setRun({ of, error: e.message }); });
    }, 200);
    return () => { clearTimeout(t); ac.abort(); };
  }, [of, blocked]);
  const r = run?.r?.benches.length ? run.r : null, busy = !!model && newer.size > 0 && !blocked && run?.of !== of;
  const most = r ? r.benches.reduce((m, b) => (b.samples > m.samples ? b : m)).k : null, i = r ? Math.max(0, r.benches.findIndex((b) => b.k === (r.benches.some((b2) => b2.k === kept.at) ? kept.at : most))) : 0, bench = r?.benches[i] || null;

  // the 3D view: this bench's blocks in place of the models
  const refs = viewCentre.refs, wake = () => { if (refs?.lastActivityRef) refs.lastActivityRef.current = Date.now(); };
  const ids = voxelModels.map((m) => m.id).join("|"), inView = !!bench && !!model;
  useEffect(() => {
    if (!inView || !refs) return undefined;
    const sides = [new Map(voxelModels.map((m) => [m.id, false]))], split = makeSplit(refs, sides);
    viewCentre.split = split; setPicking(refs, sides); wake();
    return () => { if (viewCentre.split === split) { viewCentre.split = null; setPicking(null); } wake(); };
  }, [inView, ids]);
  useEffect(() => {
    const root = refs?.sceneRef.current?.getObjectByName("root") || refs?.sceneRef.current;
    if (!bench || !root) return undefined;
    const g = benchGroup(model, r.points.filter((p) => p.k === bench.k), { lo: bench.floor, hi: bench.floor + r.benchH, origin: refs.originRef.current, ratio: refs.rendererRef.current?.getPixelRatio?.() || 1 });
    root.add(g); wake();
    return () => { dropGroup(g); wake(); };
  }, [r, bench?.k, model, collars]);

  const host = refs?.mountRef.current?.parentElement, unit = basis.symbol ? gradeUnitLabel(basis.symbol, basis.unit) : "", go = (n) => { const b = r?.benches[i + n]; if (b) set({ at: b.k }); };
  const benchName = bench && tr("Bench {a} to {b} m", { a: floorText(bench.floor), b: floorText(bench.floor + r.benchH) });
  const title = !r ? null : r.all.pct == null ? tr("Too few samples") : Math.round(r.all.pct) === 0 ? tr("Model and holes agree") : r.all.pct > 0 ? tr("Model {n} % high", { n: Math.round(r.all.pct) }) : tr("Model {n} % low", { n: Math.round(-r.all.pct) });
  const got = run?.r, notes = !got ? [] : [
    got.all.pct != null && Math.round(got.all.pct) !== 0 && !(got.all.se != null && Math.abs(got.all.model - got.all.holes) > 2 * got.all.se) && tr("May be chance"),
    got.left.outside > 0 && tr("{n} outside the model", { n: got.left.outside }), got.left.noGrade > 0 && tr("{n} without enough {el} assays", { n: got.left.noGrade, el: basis.symbol }),
    got.left.used > 0 && tr("{n} used by the model", { n: got.left.used }), got.left.tooNear > 0 && tr("{n} too near older holes", { n: got.left.tooNear }), got.beside > 0 && tr("{n} beside older holes", { n: got.beside }),
  ].filter(Boolean);

  const csv = () => {
    const whichText = which === "unused" ? "assayed holes the model did not use" : which === "checked" ? "holes checked in the Holes list" : `holes with ${which}`, num = (v) => (v == null ? "" : Number(v.toPrecision(6)));
    const stamp = stampLines({ tool: "Block model against newer holes", version: APP_VERSION, epsg: stampEpsg(project), params: [
      `model: ${model.name}`, `element: ${basis.symbol}`, `grades in: ${basis.unit || "unit not stated"}`, `newer holes: ${whichText}; ${r.compared} of ${r.asked} compared`, `benches: ${r.benchH} m from datum ${datum} m`,
      `top cut: ${cut && basis.cap ? `${basis.cap} ${basis.unit}` : "none"}`, `unsampled metres: ${basis.fill != null ? `${basis.fill} ${basis.unit}, as the model` : "left out"}`, `least distance from older holes: ${leastM ? `${leastM} m` : "none"}`,
      basis.used ? "holes the model used are left out" : "the model does not say which holes it used: not checked", "a sample is one hole through one bench (at least half of it); holes in one block are averaged; the difference is (model - holes) / holes",
    ] });
    const rows = [["bench_floor_m", "bench_top_m", "samples", "holes_mean", "model_mean", "difference_pct", "standard_error", "larger_than_chance_and_10pct"], ...r.benches.map((b) => [b.floor, +(b.floor + r.benchH).toFixed(6), b.samples, num(b.holes), num(b.model), num(b.pct), num(b.se), b.pct == null ? "" : b.clear ? "yes" : "no"]), ["all", "", r.all.samples, num(r.all.holes), num(r.all.model), num(r.all.pct), num(r.all.se), r.all.pct == null ? "" : r.all.clear ? "yes" : "no"]];
    saveFile({ suggestedName: `${safeFileName(model.name || "block_model", "block_model").slice(0, 60)}_newer_holes.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: withStamp(rows.map((x) => x.join(",")).join("\n") + "\n", stamp), encoding: "text" });
  };

  return (<>
    {header("Newer holes", FileBarChart2, "model", true)}
    <div className="gs-steps cp" data-tiles="" data-step-pane="newer-holes">
      {blocked || !model ? <div className="tl-card">{blocked || tr("No grade block model yet")}</div> : <>
        <div className="tl-card">
          <PickBox label={tr("Block model")} value={model.id} onChange={(id) => set({ id: models.find((m) => String(m.id) === id)?.id, bench: null, which: null, leastM: null, at: null })} options={models.map((m) => [m.id, m.name])} unit={`${unit} ${basis.symbol}`} />
          <PickBox label={tr("Newer holes")} value={which} unit={which ? String(newer.size) : ""} onChange={(v) => set({ which: v, at: null })} short={which === "unused" ? tr("Not used by this model") : which === "checked" ? tr("Checked in Holes") : which.replace("=", " = ") || tr("Choose…")}>
            {basis.used ? <option value="unused">{tr("Not used by this model")}</option> : <option value="" disabled>{tr("Choose…")}</option>}
            <option value="checked">{tr("Checked in Holes")}</option>
            {choices.map((ch) => <optgroup key={ch.key} label={ch.key}>{ch.values.map((v) => <option key={v} value={`${ch.key}=${v}`}>{`${ch.key} = ${v}`}</option>)}</optgroup>)}
          </PickBox>
          {!basis.used && <small data-not-known="" style={{ color: "var(--color-warn-text)" }}>{tr("The holes it used are not recorded.")}</small>}
          <div className="tl-pair"><StepBox label={tr("Bench (m)")} min={0.5} value={benchH} onChange={(v) => v > 0 && set({ bench: v, at: null })} /><UnitBox label={tr("Datum (m)")} allowEmpty={false} value={datum} onChange={(v) => set({ datum: Number(v) || 0, at: null })} /></div>
        </div>
        {newer.size > 0 && <div className="tl-card" aria-busy={busy} data-newer-result="">
          {run?.error ? <span role="alert">{run.error}</span> : !run ? <span role="status">{tr("Comparing…")}</span> : <>
            <b style={{ fontSize: "var(--font-size-lg)" }}>{title || tr("Nothing to compare")}</b>
            <small>{[tr("{a} of {b} holes, {m} m", { a: got.compared.toLocaleString(), b: got.asked.toLocaleString(), m: Math.round(got.metres).toLocaleString() }), ...notes].join("; ")}</small>
            {r && <div style={{ maxHeight: 330, overflow: "auto", scrollbarWidth: "thin", marginInline: -7 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--font-size-sm)", fontVariantNumeric: "tabular-nums" }}>
                <thead style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}><tr>{[tr("Bench floor"), "n", tr("Holes"), tr("Model"), "%"].map((t, n) => <th key={n} scope="col" {...(n === 1 || n === 4 ? { title: n === 1 ? tr("Samples") : tr("Difference"), "aria-label": n === 1 ? tr("Samples") : tr("Difference") } : {})} style={{ ...cell, whiteSpace: "normal", fontWeight: 400, verticalAlign: "bottom", ...(n ? {} : { paddingInlineStart: 2, textAlign: "start" }) }}>{t}</th>)}</tr></thead>
                <tbody>{r.benches.map((b) => <tr key={b.k} data-bench={b.floor} aria-selected={b.k === bench.k} onClick={() => set({ at: b.k })} style={{ cursor: "pointer", borderTop: "1px solid var(--color-border-subtle)", background: b.k === bench.k ? "var(--color-warn-bg)" : undefined, color: b.enough ? undefined : "var(--color-text-muted)" }}>
                  <th scope="row" style={{ ...cell, paddingInlineStart: 2, textAlign: "start", fontWeight: b.k === bench.k ? 700 : 400 }}>{floorText(b.floor)}</th><td style={cell}>{b.samples}</td><td style={cell}>{grade(b.holes)}</td><td style={cell}>{grade(b.model)}</td><td style={{ ...cell, color: inkOf(b), fontWeight: b.clear ? 700 : 400 }}><Difference b={b} /></td></tr>)}</tbody>
                <tfoot><tr style={{ borderTop: "1px solid var(--color-border)", fontWeight: 700 }}><th scope="row" style={{ ...cell, paddingInlineStart: 2, textAlign: "start" }}>{tr("All")}</th><td style={cell}>{r.all.samples}</td><td style={cell}>{grade(r.all.holes)}</td><td style={cell}>{grade(r.all.model)}</td><td style={{ ...cell, color: inkOf(r.all) }}><Difference b={r.all} /></td></tr></tfoot>
              </table>
            </div>}
          </>}
        </div>}
        {r && <div className="tl-card">
          <div dir="ltr"><Plot benches={r.benches} at={bench.k} onPick={(k) => set({ at: k })} /></div>
          <small><span style={{ color: HOLES }}>●</span> {tr("Newer holes")} &nbsp; <span style={{ color: MODEL }}>■</span> {tr("Model")} &nbsp; <span style={{ color: "#b9bfc8" }}>▬</span> {tr("May be chance")}</small>
        </div>}
        {r && <Squares items={[
          { id: "csv", Icon: Download, label: "CSV", onClick: csv },
          { id: "plan", Icon: Rows3, label: tr("Level plan"), onClick: () => requestModuleAction("level-plan-at", { rl: bench.floor + r.benchH / 2, half: r.benchH / 2 }) },
        ]} />}
        {(basis.cap || basis.used) && <AdvancedFold data-fine-tune="newer-holes" summary={tr("Fine-tune…")} changes={changedOf([["Top cut", cut, true], ["Least distance (m)", leastM, null]])}>
          <div className="cp-body">
            {basis.cap && <label className="tl-switch"><input type="checkbox" checked={cut} onChange={(e) => set({ cut: e.target.checked })} /><span>{tr("Top cut {v}", { v: `${basis.cap} ${unit}` })}</span></label>}
            {basis.used && <UnitBox label={tr("Least distance (m)")} title={tr("Leaves out samples this close to older holes")} min={0} placeholder={tr("none")} value={leastM} onChange={(v) => set({ leastM: v > 0 ? v : null })} />}
          </div>
        </AdvancedFold>}
      </>}
    </div>
    {host && bench && createPortal(<div data-bench-step="" style={{ position: "absolute", top: 8, left: "50%", transform: "translateX(-50%)", whiteSpace: "nowrap", zIndex: 4, display: "flex", alignItems: "center", gap: 6, padding: "4px 6px", borderRadius: 8, background: "var(--color-bg)", boxShadow: "0 1px 4px rgba(26, 32, 40, 0.25)", fontWeight: 600 }}>
      <button type="button" className="gs-btn gs-btn--sm" aria-label={tr("Bench above")} disabled={i === 0} onClick={() => go(-1)}><ChevronUp size={14} /></button><span aria-live="polite">{benchName}</span><button type="button" className="gs-btn gs-btn--sm" aria-label={tr("Bench below")} disabled={i === r.benches.length - 1} onClick={() => go(1)}><ChevronDown size={14} /></button>
    </div>, host)}
  </>);
}
