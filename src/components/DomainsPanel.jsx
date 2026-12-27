// TASKS.csv #852 — geochemical domains: clr PCA with the loadings shown, k-means, and the domain written to the samples as
// a column ("Geochemical domain") that the Thresholds populations (#841) and the anomaly maps (#843) group by. Maths and
// the cautions (Templ, Filzmoser & Reimann 2008) in lib/geochemDomains.js.
// TASKS.csv #4070, #5779 — one screen on the shared shell (StepDialog). Why log-ratios and what the clusters mean are in the Help card.
import React, { useMemo, useRef, useState } from "react";
import { useStore } from "../lib/store.jsx";
import { elementCoverage, defaultDomainElements /* #4193 */, writeDomainsTo, sameInputs /* #4623 */, biplotExtent, biplotDots /* #4624 */, DOMAIN_ATTR } from "../lib/geochemDomains.js"; // elementCoverage: #1522
import { geochemDomainsAsync } from "../lib/geochemDomainsClient.js"; // TASKS.csv #1797 — in a worker
import { domainsShort, MIN_SAMPLES } from "../lib/domainsShort.js"; // TASKS.csv #5388
import { backdropProps, sel } from "../lib/modalStyles.js";
import { fontSizes } from "../lib/theme.js";
import { t as tr } from "../lib/i18n.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell (Escape and the focus trap)
import MoreFold from "./MoreFold.jsx";
import { Field, Segmented } from "./toolParts.jsx"; // TASKS.csv #5779

const COLOURS = ["#0072B2", "#E69F00", "#009E73", "#CC79A7", "#56B4E9", "#D55E00", "#F0E442", "#999999"];

export default function DomainsPanel({ onClose }) {
  const { surfaceSamples, surfaceElements, setSurfaceSamples } = useStore();
  const units = useMemo(() => Object.fromEntries(surfaceElements.map((e) => [e.symbol, e.unit])), [surfaceElements]);
  const media = useMemo(() => [...new Set(surfaceSamples.map((s) => s.medium))], [surfaceSamples]);
  // TASKS.csv #1797 — the largest medium first, not all media together (soils and rock chips are different populations, #1382)
  const [medium, setMedium] = useState(() => { const n = new Map(); surfaceSamples.forEach((s) => n.set(s.medium, (n.get(s.medium) || 0) + 1)); return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "all"; });
  const [busy, setBusy] = useState(false);
  const subset = useMemo(() => (medium === "all" ? surfaceSamples : surfaceSamples.filter((s) => s.medium === medium)), [surfaceSamples, medium]);
  const coverage = useMemo(() => elementCoverage(subset, surfaceElements, units), [subset, surfaceElements, units]); // #1522
  const usable = useMemo(() => defaultDomainElements(subset, surfaceElements, units, coverage.symbols), [subset, surfaceElements, units, coverage]); // TASKS.csv #4193 — assayed and not mostly on the floor
  const [chosen, setChosen] = useState(null);
  const symbols = chosen || usable;
  const [k, setK] = useState(3);
  const [result, setResult] = useState(null);
  const [msg, setMsg] = useState(null);
  const [written, setWritten] = useState(false);
  const [runs, setRuns] = useState(0); // a finished run closes the elements' fold
  // TASKS.csv #4623 — a run's answer is used only while what it was asked about stands: the inputs are off while it runs, a change
  // of them drops it (runNo), and the samples and elements must be the ones it started from when it arrives and when it is written
  const runNo = useRef(0), drop = () => { runNo.current++; setWritten(false); setMsg(null); };
  const latest = useRef(null); latest.current = { samples: surfaceSamples, elements: surfaceElements };
  const stale = () => tr("Samples changed. Run again.");
  // TASKS.csv #5779 — fresh: the result shown answers the choices on screen; only then is it written
  const choices = JSON.stringify([medium, k, symbols]);
  const fresh = !!result && !busy && !written && result.of === choices && sameInputs(result.asked, surfaceSamples, surfaceElements), dim = fresh || written ? 1 : 0.45;
  const run = async () => {
    const token = ++runNo.current, asked = { samples: surfaceSamples, elements: surfaceElements, analysed: subset };
    const asking = choices;
    setBusy(true); setMsg(null); setWritten(false);
    try {
      const r = await geochemDomainsAsync(subset, symbols, units, { k });
      if (token !== runNo.current) return;
      if (!sameInputs(asked, latest.current.samples, latest.current.elements)) { setMsg(stale()); return; }
      if (r.error) { setMsg(tr("Too few samples with all chosen elements ({n}); drop an element or a cluster.", { n: r.n })); return; }
      setResult({ ...r, asked, of: asking }); setRuns((n) => n + 1);
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  const write = () => {
    if (!fresh) return;
    if (!sameInputs(result.asked, latest.current.samples, latest.current.elements)) { setMsg(stale()); return; }
    const { samples, analysed } = result.asked;
    setSurfaceSamples((prev) => (prev === samples ? writeDomainsTo(prev, analysed, result) : prev)); // the latest state, not the drawn one
    setWritten(true);
    setMsg(tr("\"{attr}\" written to {n} samples: a population choice in Thresholds and StrixViewer's anomaly maps.", { attr: DOMAIN_ATTR, n: result.index.length }));
  };
  const toggle = (sym) => { drop(); setChosen((c) => { const base = c || usable; return base.includes(sym) ? base.filter((x) => x !== sym) : [...base, sym].sort((a, b) => surfaceElements.findIndex((e) => e.symbol === a) - surfaceElements.findIndex((e) => e.symbol === b)); }); };
  const pc = (i) => (result.pca.explained[i] || 0).toFixed(0);
  const pcs = result?.pca ? Math.min(3, result.pca.loadings.length) : 0;
  const tooFew = domainsShort(symbols.length, subset.length);

  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{tr("Geochemical domains")}</summary>
      <div style={note}>{tr("Samples are compared on centred log-ratios (Aitchison 1986), since concentrations are parts of a whole. Choose the number of clusters; the k = 2–8 scatter is only a guide. Clusters mostly reproduce lithology or regolith: populations to threshold within, not a mineral map.")}</div>
      <div style={{ ...note, marginTop: 6 }}>{tr("Ticked first: the elements with a value in 90 % of the samples.")}</div>
    </details>
  );
  // TASKS.csv #5779 (group 15, Matt's yes) — one screen: the samples, k and the elements (a fold, open until the first run) over the plot, the domains and the loadings. Before a run the
  // gold button is Find domains; after it, Write, with a plain Find domains beside it. A choice changed after a run leaves the result dimmed and unwritable until it is run again.
  const chip = (label, value, title) => <span className="ge-stat" title={title}>{label} <b><bdi dir="ltr">{value}</bdi></b></span>;
  const small = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" };
  const thS = { padding: "5px 9px", fontWeight: 600, color: "var(--color-text-secondary)", textAlign: "end", borderBottom: "1px solid var(--color-border)", background: "var(--color-bg)", position: "sticky", top: 0, whiteSpace: "nowrap" };
  const tdS = { padding: "4px 9px", textAlign: "end", borderBottom: "1px solid var(--color-border-subtle)" }, start = { textAlign: "start" };
  const short = tooFew === "samples" ? tr("Needs {n} samples.", { n: MIN_SAMPLES }) : tooFew ? tr("Choose at least two elements.") : "";
  const why = !result || busy || fresh || written ? "" : short || msg || (sameInputs(result.asked, surfaceSamples, surfaceElements) ? tr("Choices changed. Run again.") : stale());
  const line = why || (result && !busy ? msg : "");
  const screen = () => (
    <div data-domains="" style={{ flex: 1, minWidth: 0, minHeight: 0, height: "100%", display: "flex", flexDirection: "column", gap: 11 }}>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
        <Field label={tr("Samples")}><select value={medium} disabled={busy} onChange={(e) => { drop(); setMedium(e.target.value); setChosen(null); }} style={{ ...sel, width: 200 }}><option value="all">{tr("All media together")}</option>{media.map((m) => <option key={m} value={m}>{tr(m)}</option>)}</select></Field>
        <Segmented label={tr("Clusters (k)")} value={k} disabled={busy} onChange={(n) => { drop(); setK(n); }} options={[2, 3, 4, 5, 6, 7, 8].map((n) => [n, n])} />
        {result && <span style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center", minHeight: 32, fontSize: "var(--font-size-sm)", opacity: dim }}>
          {chip(tr("Samples"), result.index.length.toLocaleString())}
          {chip(tr("Left out"), result.skipped.toLocaleString(), tr("{n} samples on {e} elements ({skipped} left out for a missing element). PC1–PC3 explain {a} / {b} / {c} %.", { n: result.index.length, e: result.symbols.length, skipped: result.skipped, a: pc(0), b: pc(1), c: pc(2) }))}
          {chip("PC1–PC3", `${pc(0)} / ${pc(1)} / ${pc(2)} %`)}
        </span>}
      </div>
      <MoreFold key={`run${runs}`} data-domain-elements="" open={!result || undefined} style={{ marginBottom: 0 }} summary={tr("Elements ({n} of {m})", { n: symbols.length, m: surfaceElements.length })}>
        {coverage.setAside > 0 && coverage.base > 0 && <div style={{ ...note, marginBottom: 6 }}>{tr("{n} of {m} samples have half the elements or fewer: the 90 % rule skips them.", { n: coverage.setAside.toLocaleString(), m: subset.length.toLocaleString() })}</div>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(max(72px, 5.4em), 1fr))", gap: "6px 10px", maxHeight: result ? 150 : "max(180px, calc(92vh - 330px))", overflowY: "auto", fontSize: "var(--font-size-sm)" }}>
          {surfaceElements.map((e) => <label key={e.symbol} style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, overflow: "hidden", color: usable.includes(e.symbol) ? "var(--color-text)" : "var(--color-text-secondary)" }} title={usable.includes(e.symbol) ? undefined : tr("Missing or below zero in more than 10 % of the samples; those samples would be left out")}><input type="checkbox" style={{ flexShrink: 0 }} disabled={busy} checked={symbols.includes(e.symbol)} onChange={() => toggle(e.symbol)} /><bdi>{e.symbol}</bdi></label>)}
        </div>
      </MoreFold>
      {result && (
        <div data-domains-result="" data-out-of-date={dim < 1 ? "" : undefined} aria-busy={busy || undefined} style={{ display: "flex", gap: 18, flex: "1 1 0", minHeight: 260, opacity: dim }}>
          <div style={{ flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={small}>{tr("PC1 against PC2, coloured by cluster")}</div>
            <div style={{ flex: "1 1 0", minHeight: 0 }}><Biplot result={result} /></div>
          </div>
          <div style={{ flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", gap: 9, overflowY: "auto" }}>
            {result.clusters.length < result.k && <div role="status" style={{ ...note, color: "var(--color-warn-text)" }}>{tr("{n} of {k} domains: too few different compositions.", { n: result.clusters.length, k: result.k })}</div>}
            <table style={tbl}>
              <thead><tr><th style={{ ...thS, ...start }}>{tr("Domain")}</th><th style={thS}>n</th><th style={{ ...thS, ...start }} title={tr("Enriched (median clr above all samples)")}>{tr("Enriched")}</th><th style={{ ...thS, ...start }}>{tr("Depleted")}</th></tr></thead>
              <tbody>{result.clusters.map((c, i) => <tr key={c.id}><td style={{ ...tdS, ...start, whiteSpace: "nowrap" }}><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: "50%", background: COLOURS[i % COLOURS.length], marginInlineEnd: 5 }} />{c.id}</td><td style={tdS}>{c.n}</td><td style={{ ...tdS, ...start }}><bdi dir="ltr">{c.enriched.map((e) => `${e.sym} (+${e.d.toFixed(2)})`).join(", ") || "—"}</bdi></td><td style={{ ...tdS, ...start }}><bdi dir="ltr">{c.depleted.map((e) => `${e.sym} (${e.d.toFixed(2)})`).join(", ") || "—"}</bdi></td></tr>)}</tbody>
            </table>
            <div style={{ flex: "1 1 0", minHeight: 130, overflowY: "auto", border: "1px solid var(--color-border)", borderRadius: 6 }}>
              <table style={tbl}>
                <thead><tr><th style={{ ...thS, ...start }}>{tr("Loadings")}</th>{Array.from({ length: pcs }, (_, i) => <th key={i} style={thS}>PC{i + 1}</th>)}</tr></thead>
                <tbody>{result.symbols.map((sym, j) => <tr key={sym}><td style={{ ...tdS, ...start }}>{sym}</td>{Array.from({ length: pcs }, (_, i) => <td key={i} style={{ ...tdS, fontWeight: Math.abs(result.pca.loadings[i][j]) > 0.4 ? 600 : 400 }}><bdi dir="ltr">{result.pca.loadings[i][j].toFixed(2)}</bdi></td>)}</tr>)}</tbody>
              </table>
            </div>
            <div style={note}>{tr("Within-cluster scatter by k:")} <bdi dir="ltr">{result.elbow.map((e) => `${e.k}: ${e.withinSS.toFixed(0)}`).join(" · ")}</bdi></div>
          </div>
        </div>
      )}
      {line && <div id="step-hint-0" role="status" style={{ ...note, color: why ? "var(--color-warn-text)" : "var(--color-text)" }}>{line}</div>}
    </div>
  );
  const again = { label: busy ? tr("Running…") : tr("Find domains"), onClick: run, disabled: busy || !!tooFew };
  const steps = [{
    key: "domains", label: tr("Domains"), render: screen,
    primary: !result ? again : written ? { label: tr("Done"), onClick: onClose } : { label: tr("Write \"{attr}\" to samples", { attr: DOMAIN_ATTR }), onClick: write, disabled: !fresh },
    secondary: result ? again : undefined,
    hint: result ? why : short || msg || "", hintIn: !!result,
  }];
  const heading = tr("Geochemical domains"); // the dialog's name, seen (not a tooltip)
  return <StepDialog title={heading} onClose={onClose} steps={steps} at={0} onAt={() => {}} inlineHint cancelLabel={tr("Close")} help={help} width="min(1100px, 95vw)" panelStyle={result ? { height: "min(720px, 90vh)" } : null} overlayProps={backdropProps(onClose)} />;
}

function Biplot({ result }) {
  const w = 420, h = 320, p = 30, sc = result.pca.scores;
  const { x0, x1, y0, y1, reach } = biplotExtent(sc); // TASKS.csv #4624
  const X = (v) => p + ((v - x0) / (x1 - x0)) * (w - 2 * p), Y = (v) => h - p - ((v - y0) / (y1 - y0)) * (h - 2 * p);
  const L = result.pca.loadings, scale = reach;
  const cx = X(0), cy = Y(0); // TASKS.csv #4924 — the PCA origin (score zero), not the middle of the range
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label={tr("PC1 against PC2, coloured by cluster")} style={{ display: "block" }}>
      <line x1={p} x2={w - p} y1={cy} y2={cy} style={{ stroke: "var(--color-border)" }} /><line x1={cx} x2={cx} y1={p} y2={h - p} style={{ stroke: "var(--color-border)" }} />
      {biplotDots(sc, result.labels, X, Y).map((i) => <circle key={i} cx={X(sc[i][0])} cy={Y(sc[i][1] || 0)} r={2.6} style={{ fill: COLOURS[result.labels[i] % COLOURS.length], fillOpacity: 0.8 }} />)}
      {L[0] && reach > 1e-6 && result.symbols.map((sym, j) => { const ex = X(L[0][j] * scale), ey = Y((L[1]?.[j] || 0) * scale); return <g key={sym}><line x1={cx} y1={cy} x2={ex} y2={ey} style={{ stroke: "var(--color-text-secondary)", strokeWidth: 1 }} /><text x={ex} y={ey} dx={3} dy={3} fontSize={fontSizes.xs} style={{ fill: "var(--color-text)" }}>{sym}</text></g>; })}
      <text x={w - p} y={h - 6} textAnchor="end" fontSize={fontSizes.xs} style={{ fill: "var(--color-text-muted)" }}>PC1 ({result.pca.explained[0].toFixed(0)} %)</text>
      <text x={6} y={p - 6} fontSize={fontSizes.xs} style={{ fill: "var(--color-text-muted)" }}>PC2 ({(result.pca.explained[1] || 0).toFixed(0)} %)</text>
    </svg>
  );
}

const note = { fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.45 };
const tbl = { borderCollapse: "collapse", fontSize: "var(--font-size-sm)", width: "100%" };
