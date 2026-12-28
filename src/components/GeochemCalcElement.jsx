// TASKS.csv #401, #5949 — the calculated element card of the Geochem side panel, opened from the ribbon (style A: docs/design/tool-design.md). It was inline in GeochemModule.jsx;
// loaded with its first opening. `calc`: { source, name, expr, unit, preset, eq, eqMeta, readPpm, msg }, kept by the module.
import React from "react";
import { t as tr } from "../lib/i18n.js";
import { notice } from "../lib/notices.js";
import { addCalculatedElement, CALC_PRESETS, presetUnitsFor, oxideTotalPreset, treoPreset, mixedUnitReads, freeCalcName } from "../lib/calcElement.js";
import { majorOxides, MIN_MAJORS } from "../lib/oxideTotals.js";
import { equivalentFromInputs, suggestedBase } from "../lib/equivalentElement.js";
import { gradeUnitLabel } from "../lib/geochemColumns.js";
import { unitBasis, oxideAliases } from "../lib/geochem.js";
import { leadFor } from "../lib/useLeadCommodity.js"; // TASKS.csv #2032
import { symbolPresent } from "../lib/calcUndo.js"; // TASKS.csv #3110
import { floorInputs } from "../lib/floorShare.js"; // TASKS.csv #3748
import EquivalentBuilder from "./EquivalentBuilder.jsx";
import SideCard, { CardHead } from "./GeochemSideCard.jsx";
import MoreFold from "./MoreFold.jsx";
import { RightMark } from "./foldMarks.jsx";
import { Field, Segmented } from "./toolParts.jsx";
import { Pair, amberBox, box, muted } from "../modules/viewer/panes/paneParts.jsx";

const sigFig = (v) => (!Number.isFinite(v) ? "—" : v === 0 ? "0" : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : String(+v.toPrecision(3)));

export default function GeochemCalcElement({ calc, setCalc, assays, setAssays, setAssaysWithInverse, assayElements, setAssayElements, surfaceSamples, setSurfaceSamples, surfaceElements, setSurfaceElements, setNotices, collars, drillName }) {
  // TASKS.csv #1799 (review #1646, Kodiak) — a soil Cu + Au index is a calculated element on the surface samples
  const onSurface = calc.source === "surface" && surfaceElements.length > 0, calcEls = onSurface ? surfaceElements : assayElements;
  // TASKS.csv #2914 — the presets, with the oxide total built from this project's majors; the oxide names a formula may use
  const oxTotal = onSurface ? null : oxideTotalPreset(assayElements, { majors: majorOxides(assayElements), minMajors: MIN_MAJORS });
  const treo = onSurface ? null : treoPreset(assayElements); // TASKS.csv #3923 — total rare earth oxides from the REEs the project holds
  const presets = [...CALC_PRESETS, ...(oxTotal ? [oxTotal] : []), ...(treo ? [treo] : [])];
  const aliasNames = onSurface ? [] : oxideAliases(assayElements).map((a) => a.name);
  const add = () => {
            try {
              if (onSurface) { // #1799 — stored on the surface samples like an imported element: plan map, thresholds, grade stats take it
                const r = addCalculatedElement(surfaceSamples, surfaceElements, calc.name, calc.expr, calc.unit || "index", { readUnits: presetUnitsFor(calc.preset, calc.expr) || (calc.readPpm ? mixedUnitReads(calc.expr, surfaceElements) : null) /* #3219 */ }); // #2500; presetUnitsFor: #2619
                setSurfaceSamples(r.assays);
                setSurfaceElements((prev) => [...prev, calc.eqMeta ? { ...r.element, calculated: { ...r.element.calculated, equivalent: calc.eqMeta } } : r.element]); // equivalent: #3923 — the typed prices and recoveries stay with the element
                setNotices((p) => [...p, notice("Added calculated element {symbol} = {expr} on {computed} surface sample(s) (range {min}–{max}){v}. The plan map, thresholds, grade stats and correlation can use it. It is not recalculated if the samples are re-imported.", { symbol: r.element.symbol, expr: r.element.calculated.expr, computed: r.computed.toLocaleString(), min: sigFig(r.min), max: sigFig(r.max) /* #3219 — 0.125, not 0.00 */, v: (r.skipped ? tr("; {skipped} sample(s) missing an element in the formula have no value", { skipped: r.skipped.toLocaleString() }) : "") + (r.leftBdl ? tr("; {n} left out: a ratio with a below-detection operand is not a value", { n: r.leftBdl.toLocaleString() }) : "") + (r.flaggedLt ? tr("; {n} flagged below detection ('<'): every element in the formula was", { n: r.flaggedLt.toLocaleString() }) : "") /* #2505 */ + (r.divZero ? tr("; {n} could not be computed from their values (a division by zero, the log or root of a negative number), so no value", { n: r.divZero.toLocaleString() }) : "") /* #3160; #3226 (2) — not only a division */ + (r.mixedUnits ? tr("; divided as stored, though {list} are in different units: tick 'Read these elements in ppm' to compare like with like", { list: r.mixedUnits.map((c) => `${c.sym} (${gradeUnitLabel(c.sym, c.unit)})`).join(", ") }) : "") /* #3219 */ })]);
                if (calc.eqMeta) setNotices((p) => [...p, notice("Metal equivalent from the prices and recoveries you typed: {text}. Nothing was filled in for you.", { text: calc.eqMeta.text })]); // #3923
                setCalc(null);
                return;
              }
              const r = addCalculatedElement(assays, assayElements, calc.name, calc.expr, calc.unit || "index", { readUnits: presetUnitsFor(calc.preset, calc.expr) || (calc.readPpm ? mixedUnitReads(calc.expr, assayElements) : null) /* #3219 */ }); // unit: #1749; readUnits: #2500, #2619 (a preset's formula as given)
              // TASKS.csv #3110 — a NEW element's Add is undone as 'remove it' (no copy of the old table in the history); a symbol some row
              // already carries (a re-run, or an imported element of that name) keeps the plain snapshot, so an undo never deletes real data
              if (setAssaysWithInverse && !symbolPresent(assays, r.element.symbol)) setAssaysWithInverse(r.assays, r.element.symbol); else setAssays(r.assays);
              setAssayElements((prev) => [...prev, calc.eqMeta ? { ...r.element, calculated: { ...r.element.calculated, equivalent: calc.eqMeta } } : r.element]); // equivalent: #3923 — the typed prices and recoveries stay with the element
              // TASKS.csv #3748 — a formula that reads an element on its half-limit floor (Ag / Au: 8,232 of 9,777 ratios had the silver floor as numerator) says how many rows do
              const fl = floorInputs(assays, r.element.calculated.expr, assayElements.filter((e) => !e.calculated).map((e) => e.symbol), Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])));
              setNotices((p) => [...p, notice(collars.length ? "Added calculated element {symbol} = {expr} on {computed} assay interval(s) (range {min}–{max}){v}. It can now be shown downhole, in 3D and on sections like any element. It is not recalculated if assays are re-imported." : "Added calculated element {symbol} = {expr} on {computed} assay interval(s) (range {min}–{max}){v}. Every Geochem tool can use it now; it is drawn downhole once collars are loaded. It is not recalculated if assays are re-imported.", /* #1800 */ { symbol: r.element.symbol, expr: r.element.calculated.expr, computed: r.computed.toLocaleString(), min: sigFig(r.min), max: sigFig(r.max) /* #3219 — 0.125, not 0.00 */, v: (r.skipped ? tr("; {skipped} interval(s) missing an element in the formula have no value", { skipped: r.skipped.toLocaleString() }) : "") + (r.leftBdl ? tr("; {n} left out: a ratio with a below-detection operand is not a value", { n: r.leftBdl.toLocaleString() }) : "") + (r.flaggedLt ? tr("; {n} flagged below detection ('<'): every element in the formula was", { n: r.flaggedLt.toLocaleString() }) : "") /* #2505 */ + (r.divZero ? tr("; {n} could not be computed from their values (a division by zero, the log or root of a negative number), so no value", { n: r.divZero.toLocaleString() }) : "") /* #3160; #3226 (2) — not only a division */ + (r.mixedUnits ? tr("; divided as stored, though {list} are in different units: tick 'Read these elements in ppm' to compare like with like", { list: r.mixedUnits.map((c) => `${c.sym} (${gradeUnitLabel(c.sym, c.unit)})`).join(", ") }) : "") /* #3219 */ + (fl ? tr("; {k} of {n} use a value on the detection floor ({list}): a ratio or product of those is about the detection limit, not the rock", { k: fl.rows.toLocaleString(), n: fl.of.toLocaleString(), list: fl.inputs.map((i) => `${i.symbol} ${i.n.toLocaleString()}`).join(", ") }) : "") /* #3748 */ })]);
              if (calc.eqMeta) setNotices((p) => [...p, notice("Metal equivalent from the prices and recoveries you typed: {text}. Nothing was filled in for you.", { text: calc.eqMeta.text })]); // #3923
              setCalc(null);
            } catch (err) { setCalc((c) => ({ ...c, msg: { ok: false, text: err.message } })); }
  };
  const both = assayElements.length > 0 && surfaceElements.length > 0, mixed = !presetUnitsFor(calc.preset, calc.expr) && mixedUnitReads(calc.expr, calcEls);
  return (
    <SideCard data-calc-form="" style={{ gap: 10 }}>
      <CardHead title={tr("Calculated element")} page="calc-element" onClose={() => setCalc(null)} />
      {both && <Segmented fill label={tr("Data source")} value={onSurface ? "surface" : "assays"} onChange={(v) => setCalc((c) => ({ ...c, source: v, msg: null }))} options={[["assays", drillName], ["surface", tr("Surface samples")]]} />}
      <Field label={tr("Preset")}><select value="" onChange={(e) => { if (e.target.value === "__equivalent") { setCalc((c) => ({ source: c?.source, name: "", expr: "", unit: "index", preset: null, eq: { base: suggestedBase(calcEls, onSurface ? leadFor(surfaceSamples, surfaceElements) : leadFor(assays, assayElements)), rows: {} }, msg: null })); return; } /* #3923 */ const p = presets.find((x) => x.name === e.target.value); if (p) setCalc((c) => ({ source: c?.source, name: freeCalcName(p.name, calcEls) /* #3923 — not the name of an imported column */, expr: p.expr, unit: p.unit || "index" /* an oxide preset: its unit, #2357 */, preset: p, msg: { ok: true, preset: true, text: `${tr(p.label)}. ${tr(p.unitNote)}.${p.units ? " " + tr("Read in {list}, converted from the stored units where they differ.", { list: Object.entries(p.units).map(([s, u]) => `${s} ${u}`).join(", ") }) : ""}` } })); }} /* preset / units: #2500 */ style={box} aria-label={tr("Preset")}>
        <option value="">{tr("Preset…")}</option>
        <option value="__equivalent">{tr("Metal equivalent…")}</option>
        {presets.map((p) => <option key={p.name} value={p.name} disabled={!p.needs.every((s) => calcEls.some((e) => e.symbol === s))}>{tr(p.label)}{p.needs.every((s) => calcEls.some((e) => e.symbol === s)) ? "" : tr(" — needs {list}", { list: p.needs.join(", ") })}</option>)}
      </select></Field>
      {calc.eq && <EquivalentBuilder elements={calcEls} eq={calc.eq} result={equivalentFromInputs(calc.eq, calcEls)} onChange={(next) => { const d = equivalentFromInputs(next, calcEls); setCalc((c) => ({ ...c, eq: next, eqMeta: d.ready ? d.meta : null, ...(d.ready ? { expr: d.expr, unit: d.unit, name: c.nameTouched ? c.name : freeCalcName(d.name, calcEls), preset: null, msg: null } : { expr: "" }) })); }} />}{/* TASKS.csv #3923 */}
      <Field label={tr("Formula")}><textarea value={calc.expr} onChange={(e) => setCalc((c) => ({ ...c, expr: e.target.value, eqMeta: null }))} rows={3} placeholder={tr("Formula, e.g. 100*Zn/(Zn+Pb)")} aria-label={tr("Calculated element formula")} style={{ ...box, fontFamily: "monospace", resize: "vertical" }} /></Field>
      {calc.msg && (calc.msg.preset && calc.preset && !presetUnitsFor(calc.preset, calc.expr) /* #2619 — the preset's promise no longer holds */
        ? <div style={{ color: "var(--color-warn-text)" }}>{tr("The formula was edited, so it is no longer the {label} preset: the elements are read in their stored units ({v}), with no conversion.", { label: tr(calc.preset.label), v: calcEls.filter((e) => new RegExp(`(^|[^A-Za-z0-9_])${e.symbol}(?![A-Za-z0-9_])`).test(calc.expr)).map((e) => `${e.symbol} ${gradeUnitLabel(e.symbol, e.unit)}`).join(", ") /* the formula's own elements */ })}</div>
        : <div style={{ color: calc.msg.ok ? "var(--color-text-secondary)" : "var(--color-danger-icon-strong)" }}>{calc.msg.text}</div>)}
      {mixed && ( /* TASKS.csv #3219 — a ratio of elements stored in different units */
        <label style={{ ...amberBox, display: "flex", alignItems: "flex-start", gap: 6 }}><input type="checkbox" checked={!!calc.readPpm} onChange={(e) => setCalc((c) => ({ ...c, readPpm: e.target.checked }))} />{tr("Read these elements in ppm: the formula divides elements stored in different units ({list})", { list: Object.keys(mixed).map((sym) => `${sym} ${(calcEls.find((e) => e.symbol === sym) || {}).unit || ""}`).join(", ") })}</label>
      )}
      <Pair>
        <Field label={tr("Name")}><input value={calc.name} onChange={(e) => setCalc((c) => ({ ...c, name: e.target.value, nameTouched: true }))} placeholder={tr("Name, e.g. AI")} aria-label={tr("Calculated element name")} style={box} /></Field>
        {/* TASKS.csv #1749 (review #1645, Copley) — a metal-equivalent (CuEq, AuEq) is a grade, not an index: with a grade unit it is a grade (the pit shell stays behind Mine Design, #4286) */}
        <Field label={tr("Unit")}><select value={calc.unit || "index"} onChange={(e) => setCalc((c) => ({ ...c, unit: e.target.value }))} style={box} aria-label={tr("Unit of the calculated element")} title={tr("An index has no unit. A metal-equivalent (CuEq, AuEq) takes % or g/t.")}>{[...new Set(["index", "%", "g/t", "ppm", "ppb", ...((calc.source === "surface" ? surfaceElements : assayElements).map((e) => e.unit).filter((u) => u && unitBasis(u).oxide)) /* #3160 — the oxide units the project stores */, ...(calc.unit ? [calc.unit] : [])])].map((u) => <option key={u} value={u}>{u === "index" ? tr("index (no unit)") : u}</option>)}</select></Field>
      </Pair>
      <MoreFold data-fine-tune="calc" className="tl-more" summary={<><RightMark /><span>{tr("Units, oxide names")}</span></>}>
        <div style={{ ...muted, display: "flex", flexDirection: "column", gap: 6 }}>
          {aliasNames.length > 0 && <div>{tr("Oxide names work too: {list}.",{ list: aliasNames.slice(0, 12).join(", ") + (aliasNames.length > 12 ? " …" : "") })}</div>}{/* #2914 */}
          <div>{tr("Read in stored units ({v}{v2}). A row missing an element gets no value.",{ v: calcEls.slice(0, 6).map((e) => `${e.symbol} ${gradeUnitLabel(e.symbol, e.unit)}`).join(", "), v2: calcEls.length > 6 ? ", …" : "" })}</div>
        </div>
      </MoreFold>
      <button type="button" className="gs-btn gs-btn--primary gs-btn--block" style={{ justifyContent: "center", marginBottom: 0 }} data-calc-add="" onClick={add}>{tr("Add")}</button>
    </SideCard>
  );
}
