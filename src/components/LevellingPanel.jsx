// TASKS.csv #1001 — levelling one survey's surface samples to another, written as a new element column that Thresholds and
// the anomaly maps can use. Tie samples first; quantile matching only as a labelled fallback. Maths and sources in
// lib/levelling.js.
// TASKS.csv #4073 (side 4, Main's list) — a StepDialog with the house rules: Surveys (which two), Ties (the evidence, one gold Next), Result (the numbers and
// the one gold primary, Write). The method choices and the distance are in Fine-tune; the long explanations that sat in the window are in the "?" card.
import React, { useMemo, useState } from "react";
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #3749 — g/t for a precious metal stored in ppm, in the labels
import { preferredElement } from "../lib/preferredElement.js"; // TASKS.csv #1523
import { useLeadCommodity } from "../lib/useLeadCommodity.js"; // #1523 — Au on an Au-Ag project
import { useStore } from "../lib/store.jsx";
import { surveysOf, fitLevelling, levellingPreview, writeLevelled, levelledSymbol, MIN_TIES, MIN_STAT, tieScatter } from "../lib/levelling.js"; // tieScatter: #2981
import TieScatterPlot from "./TieScatterPlot.jsx"; // TASKS.csv #2981
import { PROJECT_SOURCE } from "../lib/thresholds.js";
import { sel } from "../lib/modalStyles.js";
import { t as tr } from "../lib/i18n.js";
import { DOMAIN_ATTR } from "../lib/geochemDomains.js"; // TASKS.csv #1390
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 G4 — '0,05' and '0.05' both read
import StepDialog from "./StepDialog.jsx";
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx";
import { Field } from "./toolParts.jsx"; // TASKS.csv #5779 — the shared parts, as Matt approved: chips, a larger plot with its key beside it, three tiles
import DialogHelpCard from "./DialogHelpCard.jsx";
import { useMcpLevelling } from "./useMcpLevelling.js"; // TASKS.csv #4093 (batch 5): level_surveys
import { acrossLabel } from "../lib/metreUnits.js"; // TASKS.csv #5340

const note = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 };
const warn = { ...note, color: "var(--color-danger-fg)" };
const num = (v) => (Number.isFinite(v) ? (Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en-US") : String(+v.toPrecision(3)).replace("-", "−")) : "—");

export default function LevellingPanel({ onClose }) {
  const { surfaceSamples, surfaceElements, setSurfaceSamples, setSurfaceElements } = useStore();
  const elements = useMemo(() => surfaceElements.filter((e) => !e.symbol.endsWith("_lev")), [surfaceElements]);
  const media = useMemo(() => [...new Set(surfaceSamples.map((s) => s.medium))], [surfaceSamples]);
  // TASKS.csv #1390 (review #1352, Silvertip) — the Domains tool's column is a population of the samples, not a survey: it is not offered here, one
  // k-means cluster of a soil program was 'levelled' against another (neighbouring samples taken as shared sites). Columns GeoStrix
  // writes itself are left out.
  const columns = useMemo(() => { const c = new Set(["source"]); surfaceSamples.forEach((s) => Object.keys(s.attrs || {}).forEach((k) => { if (!k.endsWith("_lev_basis") && k !== DOMAIN_ATTR) c.add(k); })); return [...c]; }, [surfaceSamples]);
  const hasDomains = useMemo(() => surfaceSamples.some((s) => s.attrs && DOMAIN_ATTR in s.attrs), [surfaceSamples]);
  const [at, setAt] = useState(0);
  const [column, setColumn] = useState("source");
  const [medium, setMedium] = useState(media[0] || "");
  const lead = useLeadCommodity();
  const [symbol, setSymbol] = useState(() => preferredElement(elements.map((e) => e.symbol), null, lead)); // #1523 — the project's lead commodity, not the first stored (S)
  const inMedium = useMemo(() => surfaceSamples.filter((s) => s.medium === medium), [surfaceSamples, medium]);
  const surveys = useMemo(() => surveysOf(inMedium, column), [inMedium, column]);
  const [refPick, setRefPick] = useState("");
  const [surPick, setSurPick] = useState("");
  const reference = surveys.some((s) => s.key === refPick) ? refPick : surveys.find((s) => s.key === PROJECT_SOURCE)?.key || surveys[0]?.key || ""; // public data levels to the project's own samples
  const survey = surveys.some((s) => s.key === surPick) && surPick !== reference ? surPick : surveys.find((s) => s.key !== reference)?.key || "";
  const [radiusM, setRadiusM] = useState(25);
  const [methodPick, setMethodPick] = useState(null);
  const [msg, setMsg] = useState(null);
  const opts = { symbol, medium, column, reference, survey, radiusM };
  const fit = useMemo(() => (reference && survey && symbol ? fitLevelling(surfaceSamples, opts) : null), [surfaceSamples, symbol, medium, column, reference, survey, radiusM]);
  const canTies = !!fit?.ties?.ok, canStat = !!fit?.stats.ok;
  const canHuber = !!fit?.ties?.huber; // #2000
  const method = methodPick === "quantile" && canStat ? "quantile" : methodPick === "huber" && canHuber ? "huber" : canTies ? "ties" : null;
  const preview = useMemo(() => (fit && method ? levellingPreview(surfaceSamples, fit, method, opts) : null), [fit, method, surfaceSamples]);
  const unit = surfaceElements.find((e) => e.symbol === symbol)?.unit || "ppm";
  const two = surveys.length >= 2;

  const write = () => {
    const r = writeLevelled(surfaceSamples, surfaceElements, fit, method, opts);
    setSurfaceSamples(r.samples);
    setSurfaceElements(r.elements);
    setMsg(tr("\"{col}\" written: {levelled} levelled and {reference} reference samples in {medium}.", { col: levelledSymbol(symbol), levelled: r.written.levelled, reference: r.written.reference, medium }));
  };
  // TASKS.csv #4093 (batch 5): level_surveys runs this dialog's own method rules and Write, with the choices the call names (components/useMcpLevelling.js)
  useMcpLevelling(() => ({ surfaceSamples, surfaceElements, elements, media, medium, setMedium, symbol, setSymbol, columns, column, setColumn, surveys, reference, survey, setRefPick, setSurPick, setRadiusM, fit, method, setMethodPick, canTies, canStat, canHuber, preview, write, setMsg, onClose, levelledSymbol, MIN_TIES, MIN_STAT }));
  const pick = (set) => (e) => { set(e.target.value); setMsg(null); };
  const unitL = gradeUnitLabel(symbol, unit); // #3749 / #5779 — g/t for gold on the axes and the tiles too, as in the lists
  const surveyOption = (s) => <option key={s.key} value={s.key}>{s.key} ({s.count})</option>;

  const surveysStep = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
        <Field label={tr("Sample type")}><select value={medium} onChange={pick(setMedium)} style={{ ...sel, minWidth: 130 }}>{media.map((m) => <option key={m} value={m}>{m}</option>)}</select></Field>
        <Field label={tr("Element")}><select value={symbol} onChange={pick(setSymbol)} style={{ ...sel, minWidth: 120 }}>{elements.map((e) => <option key={e.symbol} value={e.symbol}>{e.symbol} ({gradeUnitLabel(e.symbol, e.unit)})</option>)}</select></Field>
        <Field label={tr("Told apart by")} title={hasDomains ? tr("\"{col}\" is not offered: it groups the samples by their chemistry, it does not tell surveys apart.", { col: DOMAIN_ATTR }) : undefined}><select value={column} onChange={pick(setColumn)} style={{ ...sel, minWidth: 130 }}>{columns.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
      </div>
      {two ? (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
          <Field label={tr("Reference")}><select value={reference} onChange={pick(setRefPick)} style={{ ...sel, minWidth: 210, maxWidth: 320 }}>{surveys.map(surveyOption)}</select></Field>
          <Field label={tr("Adjust")}><select value={survey} onChange={pick(setSurPick)} style={{ ...sel, minWidth: 210, maxWidth: 320 }}>{surveys.filter((s) => s.key !== reference).map(surveyOption)}</select></Field>
        </div>
      ) : <div style={note}>{tr("One survey under this column: choose another, such as year or lab.")}</div>}
    </div>
  );

  const chip = (name, value) => <span className="ge-stat">{name}{value != null && <> <b><bdi dir="ltr">{value}</bdi></b></>}</span>;
  const chips = { display: "flex", gap: 7, flexWrap: "wrap", fontSize: "var(--font-size-sm)" };
  const tick = { ...note, display: "flex", gap: 6, alignItems: "flex-start" };
  const changed = changedOf([["Same site (m)", radiusM, 25], ["Fit a line (Huber)", method === "huber", false], ["Quantile matching", method === "quantile", false]]);

  const tiesStep = () => fit && (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: "1 1 100%", minWidth: 0 }}>
      {fit.ties?.ok
        ? <div style={chips}>{chip(tr("Shared sites"), fit.ties.n)}{chip(tr("Median"), `× ${num(fit.ties.factor)}`)}<span className="ge-stat">{tr("Most between")} <b>{tr("{lo} and {hi}", { lo: `× ${num(fit.ties.low)}`, hi: `× ${num(fit.ties.high)}` })}</b></span></div>
        : <div style={note}>{tr("{n} shared sites; {min} needed. A larger distance finds more.", { n: fit.ties?.n || 0, min: MIN_TIES })}</div>}
      {fit.ties?.ok && <TieScatterPlot data={tieScatter(fit, symbol)} reference={reference} survey={survey} unit={unitL} />}{/* TASKS.csv #2981 */}
      <AdvancedFold summary={tr("Fine-tune…")} changes={changed} data-fine-tune="levelling">
        <div style={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
          <Field label={acrossLabel(tr("Same site (m)"))}><NumberInput min={1} step={5} value={radiusM} onChange={(v) => setRadiusM(v)} style={{ ...sel, width: 80 }} wrapStyle={{ display: "flex" }} /></Field>
          <div style={{ display: "flex", flexDirection: "column", gap: 5, flex: "1 1 340px", paddingTop: 10 }}>
            {canHuber && ( /* TASKS.csv #2000 — regression levelling on the same ties */
              <label style={{ ...tick, cursor: "pointer" }}>
                <input type="checkbox" checked={method === "huber"} onChange={(e) => setMethodPick(e.target.checked ? "huber" : null)} />
                <span>{tr("Fit a line (Huber)")} <span style={{ color: "var(--color-text-muted)" }}>{tr("log ref = {a} + {b} × log value; {d} of {n} down-weighted", { a: fit.ties.huber.a.toFixed(2).replace("-", "−"), b: fit.ties.huber.b.toFixed(2).replace("-", "−"), d: fit.ties.huber.downweighted, n: fit.ties.huber.n })}</span></span>
              </label>
            )}
            <label style={{ ...tick, cursor: canStat ? "pointer" : "default", opacity: canStat ? 1 : 0.6 }}>
              <input type="checkbox" disabled={!canStat} checked={method === "quantile"} onChange={(e) => setMethodPick(e.target.checked ? "quantile" : null)} />
              <span>{tr("Quantile matching")}{!canStat && <span style={{ color: "var(--color-text-muted)" }}> {tr("(needs {min} samples in each: {a} and {b} here)", { min: MIN_STAT, a: fit.nReference, b: fit.nSurvey })}</span>}</span>
            </label>
          </div>
        </div>
      </AdvancedFold>
    </div>
  );

  const tile = (name, v) => (
    <div key={name} style={{ flex: "1 1 170px", minWidth: 0, border: "1px solid var(--color-border)", borderRadius: 8, padding: "8px 12px", overflowWrap: "anywhere" }}>
      <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{name}</div>
      <div style={{ fontSize: "var(--font-size-lg)", fontWeight: 700, color: "var(--color-text)" }}><bdi dir="ltr">{num(v.median)} {unitL}</bdi></div>
      <div style={note}>{tr("Maximum")} {num(v.max)}</div>
    </div>
  );
  const resultStep = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: "1 1 100%", minWidth: 0 }}>
      {preview && <>
        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Median {el}", { el: symbol })}</div>
        <div data-level-tiles="" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {tile(tr("Reference: {s}", { s: reference }), preview.reference)}
          {tile(tr("{s} before", { s: survey }), preview.before)}
          {tile(tr("{s} after", { s: survey }), preview.after)}
        </div>
        <div style={chips}>
          {method === "ties" ? chip(tr("Level"), `× ${num(fit.ties.factor)}`) : chip(method === "huber" ? tr("Fit a line (Huber)") : tr("Quantile matching"))}
          {method !== "quantile" && chip(tr("Shared sites"), fit.ties.n)}
        </div>
      </>}
      {method === "quantile" && <div style={warn}>{tr("Estimated, not tied: each sample records it in its basis column.")}</div>}
      {msg && <div role="status" style={note}>{msg}</div>}
    </div>
  );

  const steps = [
    { key: "surveys", label: tr("Surveys"), render: surveysStep, primary: { label: tr("Next"), disabled: !two || !fit } },
    { key: "ties", label: tr("Ties"), render: tiesStep, primary: { label: tr("Next"), disabled: !method } },
    { key: "result", label: tr("Result"), render: resultStep, primary: { label: tr("Write {col}", { col: levelledSymbol(symbol) }), onClick: write, disabled: !method } },
  ];
  return (
    <StepDialog title={tr("Level surveys")} onClose={onClose} steps={steps} at={at} onAt={setAt} inlineHint width="min(720px, 96vw)"
      help={<DialogHelpCard page="level-surveys" lines={[tr("Writes a new column; the source values stay as they are."), tr("Quantile matching assumes one population: it can erase real differences. Use it only without ties.")]} />} />
  );
}
