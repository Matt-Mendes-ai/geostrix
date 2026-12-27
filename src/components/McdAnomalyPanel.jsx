// TASKS.csv #1999 — the robust multivariate anomaly score (MCD Mahalanobis distance on log ratios, lib/mcd.js) as a calculated element: of
// the drill assays (lab rows: no QC inserts, no pXRF) or of the surface samples (one medium, or all), on elements read from the data
// (defaultMcdElements) that the user can change. Written like a Calc. element, so the plan map, the 3D View, thresholds and grade stats
// take it. The panel says what the score is: a ranking of how unusual each sample's whole composition is, not a probability.
// TASKS.csv #4070, #5779 — one screen on the shared shell (StepDialog). What the score is and how the defaults are read are in the Help card.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t as tr } from "../lib/i18n.js";
import { backdropProps, sel } from "../lib/modalStyles.js";
import { defaultMcdElements } from "../lib/mcd.js";
import { floorElements } from "../lib/floorShare.js"; // TASKS.csv #3748
import { runMcdScores } from "../lib/mcdClient.js"; // TASKS.csv #3030 — in a worker for a large table
import { classifyQAQCRow, isPxrfRow } from "../lib/qaqc.js";
import { notice } from "../lib/notices.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell (Escape and the focus trap)
import { Field } from "./toolParts.jsx"; // TASKS.csv #5779
import { useMcpAnomaly } from "./useMcpAnomaly.js"; // TASKS.csv #4093 (batch 5): anomaly_score

const ALL = "\u0000all";
export default function McdAnomalyPanel({ assays, assayElements, surfaceSamples, surfaceElements, setAssays, setAssayElements, setSurfaceSamples, setSurfaceElements, onNotice, onClose }) {
  const [source, setSource] = useState(() => (assays.length ? "assays" : "surface"));
  const media = useMemo(() => [...new Set(surfaceSamples.map((s) => s.medium || ""))].filter(Boolean).sort(), [surfaceSamples]);
  const [medium, setMedium] = useState(() => (media.length > 1 ? media[0] : ALL));
  const pool = useMemo(() => (source === "assays" ? assays.filter((a) => !isPxrfRow(a) && classifyQAQCRow(a) === "regular") : surfaceSamples.filter((s) => medium === ALL || (s.medium || "") === medium)), [source, medium, assays, surfaceSamples]);
  const elements = source === "assays" ? assayElements : surfaceElements;
  // TASKS.csv #3748 — the half-limit floor is read as Grade statistics reads it: an element mostly on its floor is not a default
  const floors = useMemo(() => {
    const units = Object.fromEntries(elements.map((e) => [e.symbol, e.unit]));
    return new Map(floorElements(pool, elements.filter((e) => !e.calculated).map((e) => e.symbol), units, 0.05).map((f) => [f.symbol, f]));
  }, [pool, elements]);
  const defaults = useMemo(() => defaultMcdElements(pool, elements, { floorShare: (s) => floors.get(s)?.share || 0 }), [pool, elements, floors]);
  const leftOut = useMemo(() => [...floors.values()].filter((f) => f.share > 0.25 && !defaults.includes(f.symbol)).sort((a, b) => b.share - a.share), [floors, defaults]);
  const [picked, setPicked] = useState(null); // null: the defaults
  const chosen = picked || defaults;
  // TASKS.csv #4199 — an element ticked by hand that sits mostly on the file's detection floor (the defaults leave them out): said again on the result, where the score is read
  const floorPicked = useMemo(() => chosen.filter((s) => (floors.get(s)?.share || 0) > 0.25).map((s) => `${s} ${Math.round(floors.get(s).share * 100)} %`), [chosen, floors]);
  const [allLeft, setAllLeft] = useState(false); // the whole left-out list on demand
  const [name, setName] = useState("MCD_score");
  const [last, setLast] = useState(null), [err, setErr] = useState(null), [busy, setBusy] = useState(false);
  // TASKS.csv #3030 — the fit runs in a worker from MCD_WORKER_FROM samples (10^5 froze the window about 10 s); closing the dialog or a new
  // run drops the one in flight
  const job = useRef(null);
  useEffect(() => () => job.current?.cancel(), []);
  const reset = () => { job.current?.cancel(); job.current = null; setBusy(false); setErr(null); }; // a choice changed: a score still being made is for the old one
  const run = () => {
    reset(); setBusy(true);
    const of = { pool, symbols: chosen, floor: floorPicked };
    const j = runMcdScores(pool, chosen);
    job.current = j;
    j.promise.then((r) => { if (job.current === j) { setLast({ r, ...of }); setBusy(false); } }, (e) => { if (job.current === j) { setErr(e.message); setBusy(false); } });
  };
  // TASKS.csv #5779 — shown: the last score made; res: the same while it is the answer to the choices on screen (the same rows, the same elements), else null and nothing is written
  const shown = last, res = !busy && last && last.pool === pool && last.symbols.join("\n") === chosen.join("\n") ? last.r : null;
  const exists = elements.some((e) => e.symbol === name);
  const validName = /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !exists;
  const write = () => {
    if (!res || !validName) return;
    const byRow = new Map(pool.map((r, i) => [r, res.scores[i]]));
    const element = { symbol: name, unit: "index", calculated: { method: "MCD robust distance (ilr)", elements: [...chosen], cutoff: +res.cutoff.toFixed(4), ...(source === "surface" && medium !== ALL ? { medium } : {}) } };
    const put = (rows) => rows.map((r) => { const v = byRow.get(r); return v == null ? r : { ...r, values: { ...(r.values || {}), [name]: +v.toFixed(4) } }; });
    if (source === "assays") { setAssays(put(assays)); setAssayElements((prev) => [...prev, element]); }
    else { setSurfaceSamples(put(surfaceSamples)); setSurfaceElements((prev) => [...prev, element]); }
    onNotice?.(notice("Added {name}: the robust multivariate score of {n} sample(s) on {els}; {k} lie above the 97.5 % line ({cut}). It ranks how unusual each sample's composition is; it is not a probability of mineralization.", { name, n: res.used.toLocaleString(), els: chosen.join(", "), k: res.flagged.toLocaleString(), cut: res.cutoff.toFixed(2) }));
    onClose();
  };
  const top = useMemo(() => (shown ? shown.pool.map((r, i) => [r, shown.r.scores[i]]).filter(([, v]) => v != null).sort((a, b) => b[1] - a[1]).slice(0, 8) : []), [shown]);
  const where = (r) => (r.hole_id != null && r.from != null ? `${r.hole_id} ${r.from}–${r.to} m` : r.sample_id || r.id || "");
  // TASKS.csv #4093 (batch 5): anomaly_score runs this dialog's own Score and Write the score, with the choices the call names (components/useMcpAnomaly.js)
  useMcpAnomaly(() => ({ source, setSource, setPicked, reset, media, ALL, medium, setMedium, elements, chosen, pool, name, setName, run, write, res, err, busy, validName, top, where, hasAssays: assays.length > 0, hasSurface: surfaceSamples.length > 0 }));
  const lbl = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" };

  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{tr("Multivariate anomaly score")}</summary>
      <div style={{ ...lbl, lineHeight: 1.45 }}>{tr("Ranks how unusual each sample's composition is (robust Mahalanobis distance on log ratios): a ranking, not a probability of mineralization.")}</div>
      <div style={{ ...lbl, lineHeight: 1.45, marginTop: 6 }}>{tr("Ticked first: elements with a value on 90 % of the samples, few below detection or on the floor.")}</div>
    </details>
  );
  // TASKS.csv #5779 (group 15, Matt's yes) — one screen: the samples and the elements on the left, the most unusual samples on the right. Before a run the gold button is Score; after it,
  // Write the score, with a plain Score beside it. A choice changed after a run leaves the result dimmed and unwritable until it is scored again.
  const symbols = useMemo(() => elements.filter((e) => !e.calculated).map((e) => e.symbol), [elements]);
  const muted = { fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.45 };
  const chip = (label, value, title) => <span className="ge-stat" title={title}>{label} <b><bdi dir="ltr">{value}</bdi></b></span>;
  const chips = { display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center", fontSize: "var(--font-size-sm)" };
  const half = { flex: "1 1 320px", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 };
  const thS = { padding: "5px 9px", fontWeight: 600, color: "var(--color-text-secondary)", borderBottom: "1px solid var(--color-border)" }, tdS = { padding: "4px 9px", borderBottom: "1px solid var(--color-border-subtle)" };
  const few = chosen.length < 3 ? tr("Choose at least three elements.") : "";
  const why = !shown || busy ? "" : few || (!res ? tr("Choices changed. Run again.") : exists ? tr("\"{n}\" already exists — pick another name.", { n: name }) : ""); // over the result: the footer is full
  const screen = () => (
    <div data-mcd="" style={{ flex: 1, minWidth: 0, display: "flex", gap: 20, flexWrap: "wrap", alignItems: "stretch" }}>
      <div style={half}>
        <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 150px", minWidth: 0 }}><Field label={tr("Samples")}><select value={source} onChange={(e) => { setSource(e.target.value); setPicked(null); reset(); }} style={{ ...sel, width: "100%" }}>
            {assays.length > 0 && <option value="assays">{tr("Drill assays (lab rows)")}</option>}
            {surfaceSamples.length > 0 && <option value="surface">{tr("Surface samples")}</option>}
          </select></Field></div>
          {source === "surface" && media.length > 1 && <div style={{ flex: "1 1 130px", minWidth: 0 }}><Field label={tr("Sample type")}><select value={medium} onChange={(e) => { setMedium(e.target.value); setPicked(null); reset(); }} style={{ ...sel, width: "100%" }}>
            {media.map((m) => <option key={m} value={m}>{m}</option>)}
            <option value={ALL}>{tr("All types together")}</option>
          </select></Field></div>}
          <span style={{ ...chips, minHeight: 32 }}>{chip(tr("Samples"), pool.length.toLocaleString())}</span>
        </div>
        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Elements (at least three)")}</div>
        <div data-mcd-elements="" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, max(62px, 4.6em)), 1fr))", gap: "6px 10px", maxHeight: "max(180px, calc(92vh - 330px))", overflowY: "auto", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
          {symbols.map((s) => (
            <label key={s} title={s} style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", minWidth: 0, overflow: "hidden" }}>
              <input type="checkbox" checked={chosen.includes(s)} style={{ flexShrink: 0 }} onChange={(ev) => { setPicked(ev.target.checked ? [...chosen, s] : chosen.filter((x) => x !== s)); reset(); }} /><bdi>{s}</bdi>
            </label>
          ))}
        </div>
        {leftOut.length > 0 && <div style={muted}>{tr("Left out (mostly on the detection floor): {list}.", { list: (allLeft ? leftOut : leftOut.slice(0, 8)).map((f) => `${f.symbol} ${Math.round(f.share * 100)} %`).join(", ") + (leftOut.length > 8 && !allLeft ? ", …" : "") })}{leftOut.length > 8 && <> <button type="button" className="gs-btn gs-btn--sm" aria-expanded={allLeft} onClick={() => setAllLeft((v) => !v)}>{allLeft ? "−" : `+${leftOut.length - 8}`}</button></>}</div>}
      </div>
      <div data-mcd-result="" data-out-of-date={shown && !res ? "" : undefined} style={{ ...half, borderInlineStart: "1px solid var(--color-border-subtle)", paddingInlineStart: 20, minHeight: 330 }}>
        {!shown ? <div style={{ ...muted, margin: "auto" }}>{busy ? tr("Scoring…") : tr("Most unusual samples come here.")}</div> : (
          <>
            <div aria-busy={busy || undefined} style={{ display: "flex", flexDirection: "column", gap: 10, opacity: res ? 1 : 0.45 }}>
            {shown.floor.length > 0 && <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" }}>{tr("On the floor: {list}. Near-constant log ratios.", { list: shown.floor.join(", ") })}</div>}
            <div style={chips}>
              {chip(tr("Scored"), `${shown.r.used.toLocaleString()} / ${shown.pool.length.toLocaleString()}`)}
              {chip(tr("Above the line"), shown.r.flagged.toLocaleString())}
              {chip(tr("Line"), shown.r.cutoff.toFixed(2), tr("{used} of {n} sample(s) scored on {d} elements: {k} above the 97.5 % chi-square line ({cut}), where about 2.5 % lie with no anomalies.", { used: shown.r.used.toLocaleString(), n: shown.pool.length.toLocaleString(), d: shown.symbols.length, p: shown.r.p, k: shown.r.flagged.toLocaleString(), cut: shown.r.cutoff.toFixed(2) }))}
            </div>
            </div>
            {why ? <div id="step-hint-0" role="status" style={{ ...muted, color: "var(--color-warn-text)" }}>{why}</div> : <div style={muted}>{busy ? tr("Scoring…") : tr("With no anomalies, about 2.5 % lie above the line.")}</div>}
            {top.length > 0 && <table style={{ borderCollapse: "collapse", width: "100%", fontSize: "var(--font-size-sm)", opacity: res ? 1 : 0.45 }}>
              <thead><tr><th style={{ ...thS, textAlign: "start" }}>{tr("Most unusual")}</th><th style={{ ...thS, textAlign: "end" }}>{tr("Score")}</th></tr></thead>
              <tbody>{top.map(([r, v], i) => <tr key={i}><td style={{ ...tdS, textAlign: "start" }}><bdi>{where(r)}</bdi></td><td style={{ ...tdS, textAlign: "end", fontVariantNumeric: "tabular-nums" }}>{v.toFixed(2)}</td></tr>)}</tbody>
            </table>}
          </>
        )}
      </div>
    </div>
  );
  const again = { label: busy ? tr("Scoring…") : tr("Score"), onClick: run, disabled: busy || chosen.length < 3 };
  const steps = [{
    key: "score", label: tr("Elements"), render: screen,
    primary: shown ? { label: tr("Write the score"), onClick: write, disabled: !res || !validName } : again,
    secondary: shown ? again : undefined,
    footer: shown ? <label style={{ ...muted, display: "flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>{tr("Column name")}<input value={name} onChange={(e) => setName(e.target.value.trim())} style={{ ...sel, width: 130 }} /></label> : null,
    hint: shown ? why : few, hintIn: !!shown,
  }];
  const heading = tr("Multivariate anomaly score"); // the dialog's name, seen (not a tooltip)
  return <StepDialog title={heading} onClose={onClose} steps={steps} at={0} onAt={() => {}} inlineHint cancelLabel={tr("Close")} help={help} error={err} width="min(860px, 95vw)" overlayProps={backdropProps(onClose)} />;
}
