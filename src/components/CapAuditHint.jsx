// TASKS.csv #533 — under a high-grade cap box: one-click P97.5 / P99 caps (length-weighted, on the same raw samples the
// cap is applied to — QC inserts already excluded by the caller) and the audit a reviewer needs to judge the cap:
// how many samples it cuts and what share of the metal it removes.
import React, { useMemo, useState } from "react";
import { mineralisedPercentiles } from "../lib/mineralisedPercentiles.js"; // TASKS.csv #3758
import { capAudit, capAuditText, lengthWeightedPercentile, overlapSegments, resolvedSegments, valueLengthArrays } from "../lib/geochem.js";
import MetalAtRiskTable from "./MetalAtRiskTable.jsx"; // TASKS.csv #3746
import { capAboveZone, capWarningText, CAP_WARN_PCT } from "../lib/capWarning.js"; // TASKS.csv #1676
import { t as tr, fmtNum } from "../lib/i18n.js"; // TASKS.csv #786

const fmt = (v) => (v == null ? "—" : Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toPrecision(3));

// TASKS.csv #5779 — the parts, for a window that puts them in different places (Compositing): buttons beside the cap, line under it, percentiles and risk in its fold; null
// with no grade to read. The default export below is all of them together (Estimation).
export function useCapAudit({ assays, symbol, unit, elementUnits, capValue, onSetCap, unitLabel, toShown = (v) => v }) { // toShown: the stored -> display-unit conversion (#3475); capValue and the work stay stored
  const allPcts = useMemo(() => (symbol ? { p975: lengthWeightedPercentile(assays, symbol, unit, elementUnits, 97.5), p99: lengthWeightedPercentile(assays, symbol, unit, elementUnits, 99) } : null), [assays, symbol, unit, elementUnits]);
  const audit = useMemo(() => (symbol && capValue != null && capValue > 0 ? capAudit(assays, symbol, unit, elementUnits, capValue) : null), [assays, symbol, unit, elementUnits, capValue]);
  const zone = useMemo(() => (audit && audit.pctMetalRemoved > CAP_WARN_PCT ? capAboveZone(resolvedSegments(assays, symbol, unit, elementUnits), audit.capValue) : null), [audit, assays, symbol, unit, elementUnits]); // #1676
  // TASKS.csv #3746 — the metal each one-click cap would remove, said on the button before it is clicked, and the metal-at-risk table of the top samples
  const arr = useMemo(() => (symbol ? valueLengthArrays(assays, symbol, unit, elementUnits) : null), [assays, symbol, unit, elementUnits]);
  const overlaps = useMemo(() => (symbol ? overlapSegments(assays, symbol, unit, elementUnits) : undefined), [assays, symbol, unit, elementUnits]); // #5316
  // TASKS.csv #3758 — the percentiles over the mineralized samples (at or above where the grades split, read from the data), or over all samples
  const minPcts = useMemo(() => (arr ? mineralisedPercentiles(arr.values, arr.lengths) : null), [arr]);
  const [over, setOver] = useState("mineralised");
  const pcts = over === "mineralised" && minPcts ? minPcts : allPcts;
  const removes = (c) => (c != null && symbol ? capAudit(assays, symbol, unit, elementUnits, c).pctMetalRemoved : null);
  const r975 = useMemo(() => removes(pcts?.p975), [pcts, assays]); // the metal removed: over all the samples either way
  const r99 = useMemo(() => removes(pcts?.p99), [pcts, assays]);
  if (!pcts) return null;
  const auditText = audit ? capAuditText({ ...audit, capValue: +toShown(audit.capValue).toPrecision(6) }, unitLabel || unit) : "";
  // the choice of what the percentiles are of: named by `label`, its two answers first and second
  const choose = (label, first, second, style) => (
    <select value={over} onChange={(e) => setOver(e.target.value)} aria-label={label} style={{ fontSize: "var(--font-size-sm)", ...style }}
      title={tr("Mineralized samples are those at or above {cut} {unit}, where these grades split into a background and a higher group. Over all samples, a mostly barren column's percentiles can fall inside the ore.", { cut: fmt(toShown(minPcts.cut)), unit: unitLabel || unit })}>
      <option value="mineralised">{first}</option>
      <option value="all">{second}</option>
    </select>
  );
  const risk = arr && arr.values.length > 1 ? <MetalAtRiskTable values={arr.values} weights={arr.lengths} overlaps={overlaps} unitLabel={unitLabel || unit} toShown={toShown} onSetCap={onSetCap} /> : null;
  // long: the Estimation's wording; else the short one of Compositing
  const capButton = (name, v, r, long) => (
    <button type="button" className="gs-btn gs-btn--sm" disabled={v == null} onClick={() => onSetCap(v)}
      title={r != null ? `${long ? "" : `${tr("Length-weighted: a 10 m sample counts ten times a 1 m sample")}. `}${tr("This cap removes {pct} % of the metal (grade × length).", { pct: r.toFixed(1) })}` : undefined}>
      <bdi dir="ltr">{name} = {fmt(toShown(v))}</bdi>{r != null && (long ? ` (${tr("removes {pct} % of the metal", { pct: r.toFixed(1) })})` : <span style={{ color: "var(--color-text-muted)" }}> {tr("(−{pct} % metal)", { pct: r.toFixed(1) })}</span>)}
    </button>
  );
  const warn = audit ? capWarningText(audit.pctMetalRemoved, zone) : "";
  return {
    oreFrom: minPcts?.cut ?? null, // #5990 — where the mineralized samples start
    pcts, minPcts, over, choose, r975, r99, audit, auditText, risk, warn, capButton, arr, overlaps, // arr, overlaps: Estimation draws its own table (#5779)
    buttons: <>{capButton("P97.5", pcts.p975, r975)}{capButton("P99", pcts.p99, r99)}</>,
    line: audit ? <div role="status" title={auditText} style={{ color: warn ? "var(--color-warn-text)" : "var(--color-text-secondary)" }}>{tr("Cap {v} {unit}: {k} of {n} samples capped, {pct} % of the metal removed.", { v: +toShown(audit.capValue).toPrecision(6), unit: unitLabel || unit, k: fmtNum(audit.nCapped), n: fmtNum(audit.nSamples), pct: audit.pctMetalRemoved.toFixed(1) })}{warn ? " " + capWarningText(audit.pctMetalRemoved, zone, { short: true }) : ""}</div> : null,
    percentiles: minPcts ? (
      choose(tr("Cap percentiles of"), tr("the {n} mineralized samples (≥ {cut})", { n: fmtNum(minPcts.n), cut: fmt(toShown(minPcts.cut)) }), tr("all samples"), { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, height: 28, boxSizing: "border-box", padding: "2px 6px", color: "var(--color-text)", fontFamily: "inherit" })
    ) : null,
  };
}

export default function CapAuditHint(props) {
  const { unit, unitLabel, toShown = (v) => v } = props, c = useCapAudit(props);
  if (!c) return null;
  const { pcts, minPcts, choose, r975, r99, audit, auditText, risk, warn, capButton } = c;
  return (
    <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.5, display: "flex", flexDirection: "column", gap: 3 }}>
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        <span title={tr("Length-weighted: a 10 m sample counts ten times a 1 m sample")}>{tr("Cap at the length-weighted")}</span>
        {minPcts && choose(tr("Percentiles of"), tr("of the {n} mineralized samples (≥ {cut})", { n: minPcts.n, cut: fmt(toShown(minPcts.cut)) }), tr("of all samples"))}
        {capButton("P97.5", pcts.p975, r975, true)}
        {capButton("P99", pcts.p99, r99, true)}
        <span style={{ color: "var(--color-text-muted)" }}>{unitLabel || unit}</span>
      </div>
      {risk}
      {audit && (
        <div role="status" style={{ color: warn ? "var(--color-warn-text-strong)" : "var(--color-text-secondary)" }}>
          {auditText}.{warn ? " " + warn : ""}{/* #1676 — the same warning as Grade stats, from 10 % */}
        </div>
      )}
    </div>
  );
}
