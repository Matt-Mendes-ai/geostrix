// TASKS.csv #842 — QA/QC for surface-sample programs (soil, stream sediment, moss mat, rock chip), from the program's own
// inserts and the lab's checks. Matt: inserts are "variable, numerous, let user decide": batches, insertion targets,
// the blank limit and the duplicate limits are the user's settings, saved with the project (surfaceQc.settings).
// Lab certificates (ALS-style "Finalized" and "QC" CSVs) are read here; QC rows of a sample file arrive at import.
// Maths in lib/surfaceQaqc.js; certified values are shared with the drillhole QA/QC (store.crmCertificates).
import React, { useMemo, useRef, useState } from "react";
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #3586 — g/t for Au / Ag / Pt / Pd stored in ppm
import { preferredElement } from "../lib/preferredElement.js"; // TASKS.csv #1523
import { useLeadCommodity } from "../lib/useLeadCommodity.js"; // #1523 — Au on an Au-Ag project
import StepDialog from "./StepDialog.jsx";
import { Field, MoreMenu } from "./toolParts.jsx"; // TASKS.csv #5779
import ControlChart from "./QAQCControlChart.jsx";
import DialogHelpCard from "./DialogHelpCard.jsx";
import { useStore } from "../lib/store.jsx";
import { parseLabCertificate, isLabCertificateText, shortNote } from "../lib/labCertificate.js";
import { pairSide, pairRpd } from "../lib/qaqc.js"; // TASKS.csv #6020
import { emptySurfaceQc, qcSettings, qcFromCertificates, addCertificateRecords, batchSummary, standardsByCode, blankResults, duplicatePairsSurface, duplicateStats, detectionLimitOf, censoredShares, methodsByElement } from "../lib/surfaceQaqc.js";
import { saveFile } from "../lib/desktop.js";
import { sel } from "../lib/modalStyles.js";
import { fontSizes } from "../lib/theme.js";
import { t as tr } from "../lib/i18n.js";
import { toExportCsv } from "../lib/tabular.js"; // TASKS.csv #1022 — every exported CSV: all columns, formula cells escaped
import { surfaceQaqcRows } from "../lib/tableExports.js"; // TASKS.csv #1083
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { askConfirm } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import { flagsToOffer, applyFlags, offerCount, idsText } from "../lib/certificateFlags.js"; // TASKS.csv #4195
import { arrMin, arrMax } from "../lib/arrayStats.js"; // TASKS.csv #4624 — no Math.min / Math.max spread over a growing array

const unsaid = () => tr("can't be judged"), unsaidOf = (n) => tr("{n} can't be judged", { n }); // standards, blanks and pairs (#4718, #6020)
const fmt = (v) => (v == null || !Number.isFinite(v) ? "—" : Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : Math.abs(v) >= 10 ? v.toFixed(1) : v.toPrecision(3));
const oneIn = (r) => (r == null ? "—" : `1:${Math.round(r)}`);

export default function SurfaceQaqcPanel({ onClose }) {
  const { surfaceSamples, setSurfaceSamples, surfaceElements, surfaceQc, setSurfaceQc, crmCertificates = {}, setCrmCertificate } = useStore();
  const qc = surfaceQc || emptySurfaceQc();
  const settings = qcSettings(qc);
  const records = qc.records || [];
  const units = useMemo(() => Object.fromEntries(surfaceElements.map((e) => [e.symbol, e.unit])), [surfaceElements]);
  const elementList = useMemo(() => {
    const seen = new Set(surfaceElements.map((e) => e.symbol));
    const extra = [...new Set(records.flatMap((r) => Object.keys(r.values || {})))].filter((s) => !seen.has(s)).sort();
    return [...surfaceElements.map((e) => e.symbol), ...extra];
  }, [surfaceElements, records]);
  const lead = useLeadCommodity();
  const [symbol, setSymbol] = useState(() => preferredElement(elementList, null, lead)); // #1523 — the project's lead commodity, not the first stored (S)
  const [check, setCheck] = useState("standards");
  const [stdCode, setStdCode] = useState(null);
  const [msg, setMsg] = useState(null);
  const [flagOffer, setFlagOffer] = useState(null); // #4195 — the certificates' '<' results the matched samples do not carry yet
  const fileRef = useRef(null);
  const setSettings = (patch) => setSurfaceQc((prev) => { const q = prev || emptySurfaceQc(); return { ...q, settings: { ...qcSettings(q), ...patch } }; });

  // ---- lab certificates ----
  const addCertificates = async (files) => {
    const parsed = [], skipped = [];
    for (const f of files) {
      const text = await f.text();
      if (!isLabCertificateText(text)) { skipped.push(f.name); continue; }
      parsed.push(parseLabCertificate(text, f.name));
    }
    if (!parsed.length) { setMsg({ warn: true, text: tr("None of these files is a lab certificate ({files}).", { files: skipped.join(", ") }) }); return; }
    const r = qcFromCertificates(parsed, surfaceSamples, units);
    const { fresh } = addCertificateRecords(records, r.records); // re-adding a certificate adds nothing twice
    setSurfaceQc((prev) => {
      const q = prev || emptySurfaceQc();
      const certs = [...(q.certificates || []).filter((c) => !r.certificates.some((n) => n.id === c.id)), ...r.certificates];
      return { ...q, records: addCertificateRecords(q.records || [], r.records).records, certificates: certs };
    });
    const joinedN = Object.keys(r.joined).length;
    if (joinedN) setSurfaceSamples((prev) => prev.map((s) => (r.joined[String(s.sample_id || "").trim()] ? { ...s, cert: r.joined[String(s.sample_id || "").trim()] } : s)));
    setMsg({ warn: r.unclassified.length > 0 && !joinedN, text: tr("Read {n} certificate file(s): {std} standard, {blk} blank, {dup} duplicate results ({fresh} new); {joined} samples matched; {other} left out.", { n: parsed.length, std: r.counts.standard, blk: r.counts.blank, dup: r.counts.duplicate, fresh, joined: joinedN, other: r.unclassified.length }) + (r.loose ? " " + tr("{n} matched with spaces and hyphens in the id ignored.", { n: r.loose }) /* #4181 */ : "") + (skipped.length ? " " + tr("Not certificates: {files}.", { files: skipped.join(", ") }) : "") + (r.unclassified.length ? " " + tr("Not matched: {ids}.", { ids: idsText(r.unclassified) }) /* #4195 */ : "") });
    const short = shortNote(parsed); // #4721
    if (short) setMsg((m) => ({ warn: true, text: `${short} ${m.text}` }));
    const offer = flagsToOffer(surfaceSamples, r.flagged); setFlagOffer(offer.length ? offer : null);
  };

  // ---- checks ----
  const batches = useMemo(() => batchSummary(surfaceSamples, records, settings, qc.certificates || []), [surfaceSamples, records, settings, qc.certificates]);
  const dl = useMemo(() => detectionLimitOf([...surfaceSamples, ...records], symbol), [surfaceSamples, records, symbol]);
  const blankLimit = dl.limit ? settings.blankMultiple * dl.limit : null;
  const stds = useMemo(() => standardsByCode(records, symbol, units, crmCertificates), [records, symbol, units, crmCertificates]);
  const std = stds.find((g) => g.code === stdCode) || stds[0] || null;
  const blanks = useMemo(() => blankResults(records, symbol, units, blankLimit), [records, symbol, units, blankLimit]);
  const pairs = useMemo(() => duplicatePairsSurface(records, surfaceSamples, symbol, units, { rpd: settings.rpd, floor: dl.limit && dl.basis === "lt" ? settings.pairFloorMultiple * dl.limit : 0 /* #1793 — only a known limit ('<' results) sets the floor */ }), [records, surfaceSamples, symbol, units, settings, dl]);
  const dupStats = useMemo(() => duplicateStats(pairs), [pairs]);
  const censored = useMemo(() => censoredShares(surfaceSamples, surfaceElements), [surfaceSamples, surfaceElements]);
  const methods = useMemo(() => methodsByElement(qc.certificates), [qc.certificates]);
  const attrCols = useMemo(() => [...new Set(surfaceSamples.flatMap((s) => Object.keys(s.attrs || {})))].sort(), [surfaceSamples]);
  const unit = units[symbol] || "ppm";
  const cert = std ? crmCertificates[std.code]?.[symbol] : null;

  const exportReport = () => {
    const rows = surfaceQaqcRows({ batches, stds, blanks, pairs, symbol, unit, blankLimit }); // #1083 — rows in lib, tested
    saveFile({ suggestedName: `surface_qaqc_${symbol}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: toExportCsv(rows) });
  };

  const counts = { standard: 0, blank: 0, duplicate: 0 };
  records.forEach((r) => counts[r.kind]++);

  // TASKS.csv #5779 (group 6, approved as drawn) — one window, as the drillhole QAQC: a button per check with its count, each rule beside the check it controls, the key numbers as chips,
  // the result fills the height, and the report's gold button on every check. "Remove QC results" is in the ⋯ menu.
  const unitL = gradeUnitLabel(symbol, unit), certs = qc.certificates || [];
  const CHECKS = [["standards", tr("Standards"), counts.standard], ["blanks", tr("Blanks"), counts.blank], ["duplicates", tr("Duplicates"), counts.duplicate], ["batches", tr("Batches")], ["limits", tr("Detection limits")]];
  const TYPE = { field: tr("field"), lab: tr("lab"), check: tr("check assay") }, typeOf = (k) => TYPE[k] || tr("type not stated");
  const chip = (name, value, colour, title) => <span key={name} className="ge-stat" title={title} style={{ color: colour || "var(--color-text)" }}>{name} <b><bdi dir="ltr">{value}</bdi></b></span>;
  const RED = "var(--color-danger-fg)", AMBER = "var(--color-warn-text)";
  const chips = (list) => <div data-qc-chips="" style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap", fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{list}</div>;
  const row = (list) => <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>{list}</div>;
  const table = (heads, rows) => (
    <div data-qc-table="" style={{ flex: "1 1 0", minWidth: 0, minHeight: 120, overflow: "auto", border: "1px solid var(--color-border)", borderRadius: 6 }}>
      <table style={{ borderCollapse: "separate", borderSpacing: 0, fontSize: "var(--font-size-sm)", width: "100%" }}><thead><tr>{heads}</tr></thead><tbody>{rows}</tbody></table>
    </div>
  );
  const elementPick = (
    <Field label={tr("Element")}><select value={symbol} onChange={(e) => setSymbol(e.target.value)} style={{ ...sel, width: 116 }}>
      {elementList.map((s) => <option key={s} value={s}>{s}{units[s] ? ` (${gradeUnitLabel(s, units[s])})` : ""}</option>)}
    </select></Field>
  );
  const times = (m) => dl.limit ? <bdi dir="ltr" style={{ alignSelf: "center" }}>= {fmt(m * dl.limit)} {unitL}</bdi> : null;
  const none = (text) => (records.length ? <div style={note}>{text}</div> : null);

  const standardsView = () => {
    if (!std) return <>{row(elementPick)}{none(tr("No standard results for {symbol}.", { symbol }))}</>;
    const L = std.limits, seen = std.observed, bias = std.biasPct, out2 = std.points.filter((p) => p.out2).length, unsure = std.points.filter((p) => p.unresolved).length;
    return (
      <>
        {row(<>
          {elementPick}
          <Field label={tr("Standard ({groups})", { groups: stds.length })}><select aria-label={tr("Standard")} value={std.code} onChange={(e) => setStdCode(e.target.value)} style={{ ...sel, width: 190 }}>
            {stds.map((g) => <option key={g.code} value={g.code}>{g.code} ({g.n}{g.fails ? `, ${g.fails} > 3 SD` : ""})</option>)}
          </select></Field>
          <Field label={`${tr("Certified value")} (${unitL})`}><NumberInput allowEmpty value={cert?.mean ?? null} placeholder={tr("not set")} onChange={(v) => setCrmCertificate(std.code, symbol, { ...(cert || {}), mean: v })} style={{ ...sel, width: 140 }} wrapStyle={{ display: "flex" }} /></Field>
          <Field label={tr("Certified SD")}><NumberInput allowEmpty value={cert?.sd ?? null} placeholder={tr("not set")} onChange={(v) => setCrmCertificate(std.code, symbol, { ...(cert || {}), sd: v })} style={{ ...sel, width: 110 }} wrapStyle={{ display: "flex" }} /></Field>
        </>)}
        {!L ? <div style={note}>{tr("Under two exact results: needs certificate values.")}</div> : chips(<>
          {L.certified && chip(tr("Certified"), `${fmt(L.mean)} ± ${fmt(L.sd)} ${unitL}`)}
          {chip("n", std.n)}
          {seen ? <>{chip(L.certified ? tr("Observed mean") : tr("Mean"), `${fmt(seen.mean)} ${unitL}`)}{chip("SD", fmt(seen.sd))}</> : <span>{tr("no exact result")}</span>}
          {L.certified && seen && chip(tr("Bias"), bias == null ? "—" : `${bias.toFixed(1)} %`)}
          {chip(tr("Outside 2SD"), out2, out2 ? RED : null)}{chip(tr("Outside 3SD"), std.fails, std.fails ? RED : null)}
          {unsure > 0 && <span className="ge-stat" style={{ color: AMBER }}>○ {unsaidOf(unsure)}</span>}
          <span>{L.certified ? tr("Limits from the certificate.") : tr("Limits from its own mean: no certificate.")}</span>
        </>)}
        <ControlChart limits={L} order={tr("In order received")} points={std.points.map((p) => ({ ...p, title: `${p.sample_id} · ${p.batch || ""} · ${p.q ? `${p.q}${fmt(p.bound)}` : fmt(p.value)} ${unitL}${p.z == null ? "" : ` · z ${p.z.toFixed(1)}`}` }))} />
      </>
    );
  };

  const blanksView = () => {
    const bad = blanks.filter((b) => b.fails).length, unsure = blanks.filter((b) => b.unresolved).length;
    return (
      <>
        {row(<>
          {elementPick}
          <Field label={tr("Fails above (× detection)")}><span style={{ display: "flex", gap: 8, fontSize: "var(--font-size-sm)" }}><NumberInput min="1" step="1" value={settings.blankMultiple} onChange={(v) => setSettings({ blankMultiple: Math.max(1, v ?? 5) })} style={{ ...sel, width: 70 }} wrapStyle={{ display: "flex" }} aria-label={tr("Fails above (× detection)")} />{times(settings.blankMultiple)}</span></Field>
        </>)}
        {blanks.length > 0 && chips(<>
          {chip(tr("Blanks with {symbol}", { symbol }), blanks.length)}
          {dl.limit ? <>{chip(tr("Over limit"), bad, bad ? RED : null)}{chip(tr("Detection limit"), `${fmt(dl.limit)} ${unitL}`)}<span>{dl.basis === "lt" ? tr("the most common '<' result") : tr("the lowest value reported, an upper bound")}</span></> : <span style={{ color: AMBER }}>{tr("No detection limit for {symbol}.", { symbol })}</span>}
          {unsure > 0 && <span className="ge-stat" style={{ color: AMBER }}>{unsaidOf(unsure)}</span>}
        </>)}
        {!blanks.length ? none(tr("No blank results for {symbol}.", { symbol })) : table(
          <><th style={thL}>{tr("Batch")}</th><th style={thL}>{tr("Sample")}</th><th style={thL}>{tr("Source")}</th><th style={th}>{symbol} ({gradeUnitLabel(symbol, unit)})</th><th style={{ ...thL, width: "22%" }}>{tr("Result")}</th></>,
          blanks.map((b, i) => <tr key={i} style={b.fails ? BAD : undefined}><td style={tdL}>{b.batch}</td><td style={tdL}>{b.sample_id}</td><td style={tdL}>{b.source === "lab" ? tr("lab") : tr("program")}</td><td style={td}><bdi dir="ltr">{b.bdl ? `<${fmt(b.value * 2)}` : b.above ? `>${fmt(b.value)}` : fmt(b.value)}</bdi></td><td style={{ ...tdL, color: b.fails ? RED : "var(--color-text-muted)" }}>{b.fails ? `⚠ ${tr("over limit")}` : b.unresolved ? unsaid() : tr("pass")}</td></tr>))}
      </>
    );
  };

  const duplicatesView = () => {
    const S = dupStats, types = Object.entries(S.byType), near = S.n - S.used - S.unresolved;
    return (
      <>
        {row(<>
          {elementPick}
          {[["field", tr("Field ≤ % RPD")], ["lab", tr("Lab ≤ % RPD")], ["unknown", tr("Type not stated ≤ % RPD")]].map(([k, l]) => (
            <Field key={k} label={l}><NumberInput min="1" step="1" value={settings.rpd[k]} onChange={(v) => setSettings({ rpd: { ...settings.rpd, [k]: Math.max(1, v ?? 20) } })} style={{ ...sel, width: 84 }} wrapStyle={{ display: "flex" }} /></Field>
          ))}
          <Field label={tr("Count pairs above (× detection)")}><span style={{ display: "flex", gap: 8, fontSize: "var(--font-size-sm)" }}><NumberInput min="0" step="1" value={settings.pairFloorMultiple} onChange={(v) => setSettings({ pairFloorMultiple: Math.max(0, v ?? 0) })} style={{ ...sel, width: 70 }} wrapStyle={{ display: "flex" }} aria-label={tr("Count pairs above (× detection)")} />{dl.basis === "lt" && times(settings.pairFloorMultiple)}</span></Field>
        </>)}
        {(pairs.length > 0 || pairs.ambiguous > 0 || pairs.noPair > 0) && chips(<>
          {chip(tr("Pairs"), S.n)}
          {S.n > 0 && chip(tr("Within limit"), `${S.within} / ${S.used}${S.used ? ` (${Math.round((100 * S.within) / S.used)} %)` : ""}`)}
          {(types.length > 1 || S.byType.check) && types.map(([k, v]) => <span key={k} className="ge-stat">{tr("{type}: {w}/{n} within {lim}%", { type: typeOf(k), w: v.within, n: v.n, lim: v.limit })}</span>)}
          {S.n > 0 && chip(tr("Not counted, near detection"), near)}
          {S.unresolved > 0 && <span className="ge-stat" style={{ color: AMBER }}>{unsaidOf(S.unresolved)}</span>}{/* #6020 */}
          {pairs.noPair > 0 && chip(tr("Without a pair"), pairs.noPair, AMBER)}{/* #5850 */}
          {pairs.ambiguous > 0 && <span className="ge-stat" style={{ color: AMBER }}>{tr("Not paired, more than one original: {n}.", { n: pairs.ambiguous })}</span>}
          {S.n > 0 && dl.limit && dl.basis !== "lt" && <span>{tr("No below-detection results: every pair counts.")}</span>}{/* #1793 */}
        </>)}
        {!pairs.length ? none(tr("No duplicate pairs for {symbol}.", { symbol })) : (
          <div style={{ display: "flex", gap: 16, flex: "1 1 0", minHeight: 0 }}>
            <div style={{ flex: "0 1 420px", minWidth: 0, minHeight: 0 }}><DupScatter pairs={pairs} unit={unitL} /></div>
            <div style={{ flex: "1 1 0", minWidth: 0, display: "flex" }}>{table(
              <><th style={thL}>{tr("Original")}</th><th style={thL}>{tr("Duplicate")}</th><th style={thL}>{tr("Type")}</th><th style={th}>{tr("Original ({unit})", { unit: unitL })}</th><th style={th}>{tr("Duplicate ({unit})", { unit: unitL })}</th><th style={th}>{tr("RPD (%)")}</th></>,
              pairs.slice().sort((a, b) => b.fails - a.fails || b.counted - a.counted || (b.rpd ?? b.rpdMin) - (a.rpd ?? a.rpdMin)).map((p, i) => <tr key={i} style={p.fails ? BAD : p.counted ? undefined : { opacity: 0.5 }}><td style={tdL}>{p.parent_id}</td><td style={tdL}>{p.sample_id}</td><td style={tdL}>{typeOf(p.type)}</td><td style={td}><bdi dir="ltr">{pairSide(p, 1, fmt)}</bdi></td><td style={td}><bdi dir="ltr">{pairSide(p, 2, fmt)}</bdi></td><td style={{ ...td, color: p.fails ? RED : undefined }}>{p.fails ? "⚠ " : ""}{pairRpd(p, p.limit, 1, unsaid())}</td></tr>))}</div>
          </div>
        )}
      </>
    );
  };

  const batchesView = () => {
    const under = batches.filter((b) => b.short.standard || b.short.blank || b.short.duplicate).length;
    return (
      <>
        {row(<>
          <Field label={tr("Batches by")}><select value={settings.batchBy} onChange={(e) => setSettings({ batchBy: e.target.value })} style={{ ...sel, width: 180 }}>
            <option value="certificate">{tr("Lab certificate")}</option>
            {attrCols.map((c) => <option key={c} value={`attr:${c}`}>{tr("Column: {v}", { v: c })}</option>)}
          </select></Field>
          {[["standard", tr("Standards: one in")], ["blank", tr("Blanks: one in")], ["duplicate", tr("Duplicates: one in")]].map(([k, l]) => (
            <Field key={k} label={l}><NumberInput allowEmpty min="2" step="1" value={settings.targets[k] ?? null} placeholder={tr("no target")} onChange={(v) => setSettings({ targets: { ...settings.targets, [k]: v == null ? null : Math.max(2, v) } })} style={{ ...sel, width: 118 }} wrapStyle={{ display: "flex" }} /></Field>
          ))}
        </>)}
        {chips(<>{chip(tr("Batches"), batches.length)}{chip(tr("Under target"), under, under ? RED : null)}{batches.some((b) => b.fromCertificate) && <span>{tr("* sample count from the certificate (those samples are not in the project).")}</span>}</>)}
        {table(
          <><th style={thL}>{tr("Batch")}</th><th style={th}>{tr("Samples")}</th><th style={th}>{tr("Standards")}</th><th style={th}>{tr("Blanks")}</th><th style={th}>{tr("Duplicates")}</th><th style={th}>{tr("Lab standards")}</th><th style={th}>{tr("Lab blanks")}</th><th style={th}>{tr("Lab duplicates")}</th></>,
          batches.map((b) => (
            <tr key={b.batch}>
              <td style={tdL}>{b.batch}</td><td style={td} title={b.fromCertificate ? tr("From the certificate: these samples are not in the project") : undefined}>{b.samples.toLocaleString()}{b.fromCertificate ? "*" : ""}</td>
              {["standard", "blank", "duplicate"].map((k) => <td key={k} style={{ ...td, color: b.short[k] ? RED : undefined }} title={b.short[k] ? tr("Below your target of one in {n}", { n: settings.targets[k] }) : undefined}>{b[k]} <bdi dir="ltr" style={{ color: "var(--color-text-muted)" }}>{oneIn(b.rate[k])}</bdi></td>)}
              <td style={td}>{b.lab.standard}</td><td style={td}>{b.lab.blank}</td><td style={td}>{b.lab.duplicate}</td>
            </tr>
          )))}
      </>
    );
  };

  const limitsView = () => {
    const over = censored.filter((c) => c.pct > 30).length, mixed = censored.some((c) => (methods[c.symbol] || []).length > 1);
    return (
      <>
        {chips(<>{chip(tr("Elements"), censored.length)}{chip(tr("Over 30 % below detection"), over, over ? AMBER : null)}<span>{tr("Below detection: stored at half the limit.")}</span>{mixed && <span style={{ color: AMBER }}>{tr("More than one method: not comparable.")}</span>}</>)}
        {table(
          <><th style={thL}>{tr("Element")}</th><th style={th}>n</th><th style={th}>{tr("Below detection")}</th><th style={th}>%</th><th style={th}>{tr("Detection limit")}</th><th style={thL}>{tr("Unit")}</th><th style={{ ...thL, width: "28%" }}>{tr("Methods (certificates)")}</th></>,
          censored.map((c) => { const d = detectionLimitOf(surfaceSamples, c.symbol), m = methods[c.symbol] || []; return (
            <tr key={c.symbol}><td style={tdL}>{c.symbol}</td><td style={td}>{c.n.toLocaleString()}</td><td style={td} title={c.zero ? tr("{n} reported as 0: not in n or %", { n: c.zero }) : undefined}>{c.bdl.toLocaleString()}{c.zero ? <span style={{ color: AMBER }}>{` + ${tr("{n} at 0", { n: c.zero })}`}</span> : null}</td><td style={{ ...td, ...(c.pct > 30 ? { color: AMBER, fontWeight: 600 } : null) }}>{c.pct.toFixed(0)}</td><td style={td} title={d.basis === "min" ? tr("No '<' results: the lowest value reported, an upper bound on the limit") : undefined}><bdi dir="ltr">{d.limit ? `${d.basis === "min" ? "≤ " : ""}${fmt(d.limit)}` : "—"}</bdi></td><td style={tdL}>{gradeUnitLabel(c.symbol, c.unit)}</td><td style={{ ...tdL, whiteSpace: "normal", color: m.length > 1 ? AMBER : undefined }}>{m.join(", ") || "—"}</td></tr>
          ); }))}
      </>
    );
  };

  const VIEW = { standards: standardsView, blanks: blanksView, duplicates: duplicatesView, batches: batchesView, limits: limitsView };
  const screen = () => (
    <div data-surface-qaqc="" style={{ flex: "1 1 100%", minWidth: 0, height: "100%", display: "flex", flexDirection: "column", gap: 11, color: "var(--color-text)" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <div role="group" aria-label={tr("Surface QA/QC")} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {CHECKS.map(([k, l, n]) => <button key={k} type="button" className="gs-btn" data-qc-check={k} aria-pressed={k === check} onClick={() => setCheck(k)} style={{ padding: "5px 13px", ...(k === check ? { background: "color-mix(in srgb, var(--color-accent) 10%, var(--color-bg))", borderColor: "var(--color-accent)", color: "var(--color-accent-dark)" } : { background: "var(--color-bg-subtle)", color: "var(--color-text-secondary)" }) }}>{l}{n != null && <b> {n.toLocaleString()}</b>}</button>)}
        </div>
        <span style={{ flex: 1 }} />
        <span style={{ display: "flex", gap: 7, fontSize: "var(--font-size-sm)" }}>{chip(tr("Samples"), surfaceSamples.length.toLocaleString())}{chip(tr("Certificates"), certs.length)}</span>
        <button type="button" className="gs-btn gs-btn--sm" onClick={() => fileRef.current?.click()}>{tr("Add lab certificates…")}</button>
        <input ref={fileRef} type="file" accept=".csv" multiple style={{ display: "none" }} onChange={(e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) addCertificates(f); }} />
      </div>
      {msg && <div role="status" style={{ ...note, color: msg.warn ? AMBER : "var(--color-text)" }}>{msg.text}</div>}
      {flagOffer && <div style={note}><button type="button" className="gs-btn gs-btn--sm" data-flag-offer onClick={() => { const n = offerCount(flagOffer); setSurfaceSamples((prev) => applyFlags(prev, flagOffer)); setFlagOffer(null); setMsg({ text: tr("{n} result(s) marked below detection.", { n }) }); }}>{tr("Mark {n} below detection", { n: offerCount(flagOffer) })}</button></div>}
      {!records.length && <div style={note}>{tr("No QC results yet: add lab certificates, or import samples with a sample-type column.")}</div>}
      {VIEW[check]()}
    </div>
  );
  const more = records.length > 0 ? <MoreMenu title={tr("More")} data-qc-more=""><button type="button" className="gs-btn" onClick={async () => { if (await askConfirm(tr("Remove all {n} QC results? Your samples are not changed.", { n: records.length }))) setSurfaceQc((prev) => ({ ...emptySurfaceQc(), settings: prev?.settings || emptySurfaceQc().settings })); }}>{tr("Remove QC results")}</button></MoreMenu> : null;
  const steps = [{ key: check, label: CHECKS.find(([k]) => k === check)[1], render: screen, footer: more, primary: { label: tr("QC report (CSV)"), onClick: exportReport, disabled: !records.length } }];
  return (
    <StepDialog title={tr("Surface QA/QC")} onClose={onClose} steps={steps} at={0} onAt={() => {}} inlineHint cancelLabel={tr("Close")} width="min(1080px, 95vw)" panelStyle={{ height: check === "batches" && batches.length < 8 ? "min(470px, 90vh)" : "min(90vh, 900px)" }}
      help={<DialogHelpCard page="qaqc" lines={[tr("Your inserts and the lab's checks are counted apart. Red: fewer than your target.")]} />} />
  );
}

// Original against duplicate on log axes, with the 1:1 line and the limit band of the commonest type
function DupScatter({ pairs, unit }) {
  const pos = pairs.filter((p) => p.v1 > 0 && p.v2 > 0);
  if (!pos.length) return null;
  const w = 400, h = 400, p0 = 50, all = pos.flatMap((p) => [p.v1, p.v2]).map(Math.log10), lo = arrMin(all) - 0.08, hi = arrMax(all) + 0.08;
  const S = (v) => p0 + ((Math.log10(v) - lo) / (hi - lo)) * (w - p0 - 10), T = (v) => h - p0 - ((Math.log10(v) - lo) / (hi - lo)) * (h - p0 - 10);
  const lim = pos[0].limit / 100, a = 10 ** lo, b = 10 ** hi, k = lim < 2 ? Math.min(b / a, (1 + lim / 2) / (1 - lim / 2)) : b / a; // RPD = lim  <=>  v2 / v1 = k; a limit of 200 % or more passes every pair
  const ticks = [], each = hi - lo > 3 ? [1] : hi - lo > 1.6 ? [1, 3] : [1, 2, 5];
  for (let e = Math.floor(lo); e <= hi; e++) for (const m of each) { const v = m * 10 ** e; if (v >= a && v <= b) ticks.push(v); }
  const ink = { fill: "var(--color-text-secondary)" };
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" preserveAspectRatio="xMidYMin meet" role="img" aria-label={tr("Original against duplicate")} style={{ display: "block", direction: "ltr" }} fontSize={fontSizes.base}>
      <path d={`M${S(a)} ${T(a)}L${S(a)} ${T(a * k)}L${S(b / k)} ${T(b)}L${S(b)} ${T(b)}L${S(b)} ${T(b / k)}L${S(a * k)} ${T(a)}Z`} fill="#f8ead8" opacity="0.7" />
      {ticks.map((v) => <g key={v}><path d={`M${S(v)} 10V${h - p0}M${p0} ${T(v)}H${w - 10}`} style={{ stroke: "var(--color-border-subtle)" }} /><text x={S(v)} y={h - p0 + 16} textAnchor="middle" style={ink}>{Number(v.toPrecision(1))}</text><text x={p0 - 6} y={T(v) + 4} textAnchor="end" style={ink}>{Number(v.toPrecision(1))}</text></g>)}
      <rect x={p0} y={10} width={w - p0 - 10} height={h - p0 - 10} style={{ fill: "none", stroke: "var(--color-border)" }} />
      <line x1={S(a)} y1={T(a)} x2={S(b)} y2={T(b)} style={{ stroke: "#009E73" }} />
      {pos.map((p, i) => <circle key={i} cx={S(p.v1)} cy={T(p.v2)} r={3.6} style={{ fill: !p.counted ? "var(--color-border)" : p.fails ? "#c0392b" : "#4a9be0" }}><title>{`${p.sample_id}: ${pairSide(p, 1, fmt)} / ${pairSide(p, 2, fmt)} ${unit}, ${p.unresolved ? unsaid() : `${pairRpd(p, p.limit, 0, "—")}%`}`}</title></circle>)}
      <text x={(w + p0) / 2} y={h - 14} textAnchor="middle" style={ink}>{tr("Original ({unit})", { unit })}</text>
      <text x={13} y={(h - p0) / 2} textAnchor="middle" transform={`rotate(-90 13 ${(h - p0) / 2})`} style={ink}>{tr("Duplicate ({unit})", { unit })}</text>
    </svg>
  );
}

const note = { fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.45 };
const th = { position: "sticky", top: 0, background: "var(--color-bg)", padding: "5px 9px", color: "var(--color-text-secondary)", fontWeight: 600, textAlign: "end", borderBottom: "1px solid var(--color-border)", whiteSpace: "nowrap" };
const thL = { ...th, textAlign: "start" };
const td = { padding: "4px 9px", color: "var(--color-text)", textAlign: "end", borderBottom: "1px solid var(--color-border-subtle)", whiteSpace: "nowrap" };
const tdL = { ...td, textAlign: "start" };
const BAD = { background: "var(--color-danger-bg-soft)" };
