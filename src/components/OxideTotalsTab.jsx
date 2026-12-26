// TASKS.csv #2506 (review #2486, WA lithium) — QAQC's Totals tab: with whole-rock oxides and no QC samples the analytical total is the QC.
// Each sample's major-oxide sum, its spread, the samples outside a tolerance the user types (no default), every oxide over 100 %, and an
// exclusion written on the assay rows that every tool leaving out QC inserts honours, and the diagrams. Maths in lib/oxideTotals.js.
import React, { useMemo, useState } from "react";
import { t as tr } from "../lib/i18n.js";
import { oxideTotals, outsideTolerance, totalsHistogram, setTotalExclusion } from "../lib/oxideTotals.js";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { Field } from "./toolParts.jsx"; // TASKS.csv #5779
import { fontSizes } from "../lib/theme.js";

const fmt = (v) => (v == null || !Number.isFinite(v) ? "—" : v.toFixed(2));
const LIST_MAX = 50, NONE = [];

// TASKS.csv #5779 — a hook: the panel draws { node } as its body and puts { action }, the exclusion, beside the gold button. on: the check is in view (nothing is worked out otherwise)
export function useOxideTotals({ assays: rows, majors, setAssays, on }) {
  const assays = on ? rows : NONE;
  const [lo, setLo] = useState(""), [hi, setHi] = useState("");
  const live = useMemo(() => assays.filter((a) => a.excluded !== "total"), [assays]);
  const excludedN = assays.length - live.length;
  const res = useMemo(() => oxideTotals(live, majors), [live, majors]);
  const hist = useMemo(() => totalsHistogram(res), [res]);
  const out = useMemo(() => outsideTolerance(res, lo, hi), [res, lo, hi]);
  const over = res.over100;
  const flagged = useMemo(() => { const m = new Map(); for (const t of out) m.set(t.a, t.a); for (const o of over) m.set(o.a, o.a); return [...m.values()]; }, [out, over]);
  const [msg, setMsg] = useState("");
  const exclude = () => { const r = setTotalExclusion(assays, flagged, true); setAssays(r.assays); setMsg(tr("{n} sample(s) excluded from plots and statistics.", { n: r.changed })); };
  const restore = () => { const r = setTotalExclusion(assays, [], false); setAssays(r.assays); setMsg(tr("{n} sample(s) included again.", { n: r.changed })); };
  const where = (a) => `${a.hole_id} ${a.from}-${a.to} m${a.sample_id ? ` (${a.sample_id})` : ""}`;
  // TASKS.csv #3225 (review #3195, Galore Creek) — nine oxides without silica summed to a 'median 38.30 %' beside 'a sound sample totals about
  // 100 less its LOI': without SiO2 or Al2O3 (each usually over 5 %) the sums are partial, said so, and given no tolerance
  const missingBig = [["Si", "SiO2"], ["Al", "Al2O3"]].filter(([sym]) => !majors.some((m) => m.symbol === sym)).map(([, ox]) => ox);
  const partial = missingBig.length > 0;
  if (!on) return { node: null, action: null, out };
  const W = 1046, H = 330, x0 = 50, x1 = W - 10, y0 = H - 40, top = 10;
  const chip = (name, value) => <span key={name} className="ge-stat">{name} <b>{value}</b></span>;
  const plot = hist && (() => {
    const span = hist.bins.length * hist.w, bw = (x1 - x0) / hist.bins.length, X = (v) => x0 + ((v - hist.lo) / span) * (x1 - x0), step = [1, 2, 5, 10, 20, 50, 100].find((s) => span / s <= 7) || 200;
    const ticks = []; for (let v = Math.ceil(hist.lo / step) * step; v <= hist.lo + span; v += step) ticks.push(v);
    return (
      <svg data-oxide-totals="" viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", direction: "ltr" }} role="img" aria-label={tr("Histogram of the oxide totals")}>
        {hist.bins.map((c, i) => { const h = hist.max ? (c / hist.max) * (y0 - top) : 0, a = hist.lo + i * hist.w, off = (lo !== "" && a + hist.w <= Number(lo)) || (hi !== "" && a >= Number(hi)); return <rect key={i} x={x0 + i * bw + 0.5} y={y0 - h} width={Math.max(1, bw - 1)} height={h} fill={off ? "#D55E00" : "#0072B2"}><title>{`${a}–${a + hist.w} %: ${c}`}</title></rect>; })}
        <line x1={x0} x2={x1} y1={y0} y2={y0} stroke="#c7ccd3" />
        {[...new Set([0, Math.round(hist.max / 2), hist.max])].map((c) => <text key={c} x={x0 - 6} y={y0 + 4 - (c / (hist.max || 1)) * (y0 - top)} textAnchor="end" fontSize={fontSizes.base} fill="#65717e">{c}</text>)}
        {ticks.map((v) => <text key={v} x={X(v)} y={y0 + 17} textAnchor="middle" fontSize={fontSizes.base} fill="#65717e">{v}</text>)}
        <text x={(x0 + x1) / 2} y={H - 5} textAnchor="middle" fontSize={fontSizes.base} fill="#55606e">{tr("Sum of the major oxides (%)")}</text>
      </svg>
    );
  })();
  const node = (
    <>
      <div style={{ ...text, color: partial ? "var(--color-warn-text)" : "var(--color-text-secondary)" }}>
        {partial ? tr("{missing} not analysed: partial sums of {list}, not totals. They cannot be checked against 100 less the LOI.", { missing: missingBig.join(", "), list: majors.map((m) => m.oxide).join(", ") }) /* #3225 */ : tr("Sum of the major oxides ({list}) per sample, with the import's factors, total iron as {fe}. LOI and minor oxides are not in it: a sound sample totals about 100 less its LOI.", { list: majors.map((m) => m.oxide).join(", "), fe: majors.find((m) => m.symbol === "Fe")?.oxide || "Fe2O3" })}
      </div>
      {res.n ? (
        <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap", fontSize: "var(--font-size-sm)" }}>
          {chip(tr("Samples with every major"), res.n.toLocaleString())}{chip(tr("Median"), `${fmt(res.median)} %`)}{chip(tr("90 % between"), tr("{a} and {b} %", { a: fmt(res.p5), b: fmt(res.p95) }))}{chip(tr("Range"), <bdi dir="ltr">{fmt(res.min)}–{fmt(res.max)} %</bdi>)}
        </div>
      ) : <div style={text}>{tr("No sample holds every major oxide.")}</div>}
      {(res.incomplete > 0 || res.loi?.n > 0) && (
        <div style={text}>
          {res.incomplete ? tr("{n} sample(s) miss at least one major and have no total.", { n: res.incomplete.toLocaleString() }) + " " : ""}
          {res.loi?.n ? tr("With their LOI ({n} sample(s)): median {median} %, 90 % of them between {p5} and {p95} %.", { n: res.loi.n.toLocaleString(), median: fmt(res.loi.median), p5: fmt(res.loi.p5), p95: fmt(res.loi.p95) }) : ""}{/* TASKS.csv #2734 */}
        </div>
      )}
      {res.loi?.over60 > 0 && <div style={{ ...text, color: "var(--color-warn-text)" }}>{tr("{n} sample(s) hold an LOI over 60 %: no rock loses that much on ignition, so these are probably empty or failed samples.", { n: res.loi.over60.toLocaleString() })}</div>}{/* #2924 */}
      {!partial && <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>{/* no tolerance on a partial sum: #3225 */}
        <Field label={tr("Total below (%)")}><NumberInput allowEmpty value={lo} onChange={(v) => setLo(v == null ? "" : String(v))} placeholder={tr("none")} style={{ ...box, width: 90 }} aria-label={tr("Total below (%)")} /></Field>
        <Field label={tr("Total above (%)")}><NumberInput allowEmpty value={hi} onChange={(v) => setHi(v == null ? "" : String(v))} placeholder={tr("none")} style={{ ...box, width: 90 }} aria-label={tr("Total above (%)")} /></Field>
        <span style={{ ...text, paddingBottom: 7 }}>{lo === "" && hi === "" ? tr("Type a tolerance to list the samples outside it.") : tr("{n} sample(s) outside the tolerance.", { n: out.length.toLocaleString() })}</span>
      </div>}
      {over.length > 0 && <div role="status" style={{ ...text, color: "var(--color-warn-text)" }}>{tr("{n} oxide value(s) over 100 % (impossible as wt%): {list}.", { n: over.length, list: over.slice(0, 5).map((o) => `${where(o.a)} ${o.oxide} ${fmt(o.value)} %`).join("; ") + (over.length > 5 ? " …" : "") })}</div>}
      {plot}
      {out.length > 0 && (
        <div style={{ maxHeight: 180, flexShrink: 0, overflowY: "auto", border: "1px solid var(--color-border)", borderRadius: 6 }}>
          <table style={{ borderCollapse: "collapse", fontSize: "var(--font-size-sm)", width: "100%" }}>
            <thead><tr><th style={{ textAlign: "start", padding: "5px 9px" }}>{tr("Sample")}</th><th style={{ textAlign: "end", padding: "5px 9px" }}>{tr("Total (%)")}</th></tr></thead>
            <tbody>{out.slice(0, LIST_MAX).map((t, i) => <tr key={i}><td style={{ padding: "3px 9px" }}>{where(t.a)}</td><td style={{ padding: "3px 9px", textAlign: "end" }}>{fmt(t.total)}</td></tr>)}</tbody>
          </table>
          {out.length > LIST_MAX && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", padding: "3px 9px" }}>{tr("and {n} more", { n: (out.length - LIST_MAX).toLocaleString() })}</div>}
        </div>
      )}
      {(excludedN > 0 || msg) && <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        {excludedN > 0 && <button className="gs-btn gs-btn--sm" type="button" onClick={restore}>{tr("Include the {n} excluded sample(s) again", { n: excludedN.toLocaleString() })}</button>}
        {msg && <span role="status" style={text}>{msg}</span>}
      </div>}
    </>
  );
  return { node, res, out, lo, hi, excludedN, action: { /* res ... excludedN: the panel's export, #5846 */ label: tr(flagged.length === 1 ? "Exclude 1 sample from plots and statistics" : "Exclude {n} samples from plots and statistics", { n: flagged.length.toLocaleString() }), onClick: exclude, disabled: !flagged.length || !setAssays, title: tr("Marks each sample excluded: Grade stats, Correlation, Compositing, Best intercepts, estimation and the diagrams leave it out. Saved with the project; reversible.") } };
}

const text = { fontSize: "var(--font-size-sm)", lineHeight: 1.45, color: "var(--color-text-secondary)" };
const box = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, height: 32, boxSizing: "border-box", padding: "4px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
