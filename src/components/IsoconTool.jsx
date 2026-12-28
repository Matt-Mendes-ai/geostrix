import React, { useMemo, useState } from "react";
import { isBelowDetection } from "../lib/assayFlags.js"; // TASKS.csv #2505
import { useVirtualRows } from "../lib/useVirtualRows.js"; // TASKS.csv #1186, #1278
import StepDialog from "./StepDialog.jsx";
import { Field, Figures } from "./toolParts.jsx"; // TASKS.csv #5949
import { Head, amber, amberBox, box, muted } from "../modules/viewer/panes/paneParts.jsx";
import MoreFold from "./MoreFold.jsx";
import { RightMark } from "./foldMarks.jsx";
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx"; // TASKS.csv #5286
import DialogHelpCard from "./DialogHelpCard.jsx";
import { valueIn, elementOptionLabel, isLoiHeader } from "../lib/geochem.js"; // elementOptionLabel: #2914; isLoiHeader: #2924
import { saveFile } from "../lib/desktop.js";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { toExportCsv } from "../lib/tabular.js"; // TASKS.csv #1022 — every exported CSV: all columns, formula cells escaped
import { useStore } from "../lib/store.jsx"; // TASKS.csv #1521 — the logs, for "add by filter"
import { labAssays } from "../lib/qaqc.js"; // TASKS.csv #2348 — lab grades only (#1673)
import { sharedImmobile, groupMeans, MIN_GROUP_N, codeGroups, switchCode, isoconBalance } from "../lib/isoconGroups.js"; // TASKS.csv #2348
import { domainLayerChoices, foldDomainRows } from "../lib/domainLayers.js"; // #1521; foldDomainRows: #2787
import { codeIndex, codeAt } from "../lib/sampleLithology.js"; // TASKS.csv #2766 — the shared rule for a sample's code
import { holesMatching } from "../lib/holeFilter.js"; // #1521
import { LAYER_META } from "../lib/layers.js"; // #1521
import { isoconRows } from "../lib/analysisExports.js"; // TASKS.csv #1083
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926

// TASKS.csv #23 — Isocon / mass-balance calculator (Grant 1986; MacLean & Barrett 1993).
//
// Method: pick a group of intervals to average as the "precursor" (least-altered equivalent) and
// a group to average as the "altered" rock. For elements the user marks immobile, conservation of
// absolute mass means C_altered,i / C_precursor,i should equal a single constant Mo/M (the ratio of
// precursor mass to altered mass for the same reference volume) — that's the isocon slope. Once the
// slope is pinned down from the immobile elements, every other element's mass change follows:
//   %Δmass(i) = 100 * ( (C_altered,i / C_precursor,i) / slope  -  1 )
// This is the standard closed-form equivalent of fitting a graphical isocon line through the origin;
// see Grant (1986) "The isocon diagram — a simple solution to Gresens' equation" and MacLean &
// Barrett (1993) for the VMS-alteration application this is aimed at.
const DEFAULT_IMMOBILE = ["Al", "Ti", "Zr"];
const USUAL_IMMOBILE = ["Al", "Ti", "Zr", "Nb", "Y", "Hf", "Th"]; // #2197 — the elements usually taken as immobile

// TASKS.csv #3226 (6) (review #3195) — Pt, Re, Te read '0.00' on both sides of a '+182.5 %' change at two fixed decimals: three significant figures
const sig3 = (v) => (!Number.isFinite(v) ? "—" : v === 0 ? "0" : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : String(+v.toPrecision(3)));
export default function IsoconTool({ assays: assaysIn, assayElements, onClose }) {
  const assays = useMemo(() => labAssays(assaysIn), [assaysIn]), pxrfLeft = (assaysIn || []).length - assays.length; // #2348 — as Correlation / Grade stats
  const elementUnits = useMemo(() => Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])), [assayElements]);
  const symbols = assayElements.map((e) => e.symbol);
  // TASKS.csv #1521 (review #1497, Lawyers) — a calculated element (an alteration index, a metal equivalent) is not a concentration: it
  // stays out of the immobile list and the mass-balance table, and is named under the table
  const calcSymbols = useMemo(() => assayElements.filter((e) => e.calculated).map((e) => e.symbol), [assayElements]);
  // TASKS.csv #2924 (review #2876, WA iron) — loss on ignition is a property of the sample, not an element: 'LOI' and 'LOItotal' were offered as
  // immobile elements and given a mass change in ppm. They stay out, named under the table
  const concSymbols = useMemo(() => assayElements.filter((e) => !e.calculated && !isLoiHeader(e.symbol)).map((e) => e.symbol), [assayElements]);
  const loiSymbols = useMemo(() => assayElements.filter((e) => !e.calculated && isLoiHeader(e.symbol)).map((e) => e.symbol), [assayElements]);

  const [precursorIds, setPrecursorIds] = useState(new Set());
  const [alteredIds, setAlteredIds] = useState(new Set());
  const [immobile, setImmobile] = useState(new Set(concSymbols.filter((s) => DEFAULT_IMMOBILE.includes(s))));
  const [filterText, setFilterText] = useState("");

  const rowId = (a, i) => `${a.hole_id}|${a.from}|${a.to}|${i}`;
  const rows = useMemo(() => assays.map((a, i) => ({ a, id: rowId(a, i) })), [assays]);
  const filtered = filterText
    ? rows.filter(({ a }) => a.hole_id.toLowerCase().includes(filterText.toLowerCase()))
    : rows;

  const toggle = (set, setSet, id) => {
    setSet((prev) => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });
  };
  // TASKS.csv #1521 — a group built by a filter instead of one tick at a time (83,670 rows on Lawyers): a log code at the interval's
  // midpoint (lithology, alteration, a custom layer), an element or index range, holes and a depth range; the matches are added to a group
  const { layers = {}, customLayers = [] } = useStore();
  const [flt, setFlt] = useState({ layer: "", code: "", layer2: "", code2: "", sym: "", min: "", max: "", holes: "", from: "", to: "" }); // layer2 / code2: #2514
  const domainChoices = useMemo(() => domainLayerChoices(layers, customLayers, (k) => tr(LAYER_META[k]?.label || k)), [layers, customLayers]);
  // TASKS.csv #2787 — spellings that differ only by case or spaces are one code (foldDomainRows, as Estimation since #2427)
  const domainRows = useMemo(() => { const r = domainChoices.find((c) => c.key === flt.layer)?.rows; return r ? foldDomainRows(r).rows : null; }, [domainChoices, flt.layer]);
  const codes = useMemo(() => (domainRows ? [...new Set(domainRows.map((r) => String(r.value ?? "").trim()).filter(Boolean))].sort() : []), [domainRows]);
  // TASKS.csv #2514 (review #2486) — a second log condition, joined by AND: 'fresh pegmatite' (rock = P and weathering = FR) against
  // 'weathered pegmatite' (rock = P and weathering = W) could not be built with one layer
  const domainRows2 = useMemo(() => { const r = domainChoices.find((c) => c.key === flt.layer2)?.rows; return r ? foldDomainRows(r).rows : null; }, [domainChoices, flt.layer2]);
  const codes2 = useMemo(() => (domainRows2 ? [...new Set(domainRows2.map((r) => String(r.value ?? "").trim()).filter(Boolean))].sort() : []), [domainRows2]);
  const matchIds = useMemo(() => {
    const active = flt.code || flt.code2 || flt.sym || flt.holes.trim() || flt.from !== "" || flt.to !== "";
    if (!active) return [];
    // TASKS.csv #2766 — the code each interval overlaps most (#2510's codeAt), as the diagram filter, Grade stats and Thresholds
    const codeFn = (rows) => { const ix = codeIndex(rows); return (a) => codeAt(ix, a.hole_id, a.from, a.to); };
    const codeOf = flt.code && domainRows ? codeFn(domainRows) : null;
    const codeOf2 = flt.code2 && domainRows2 ? codeFn(domainRows2) : null; // #2514
    const lo = flt.min === "" ? -Infinity : Number(flt.min), hi = flt.max === "" ? Infinity : Number(flt.max);
    const d0 = flt.from === "" ? -Infinity : Number(flt.from), d1 = flt.to === "" ? Infinity : Number(flt.to);
    const holeOk = flt.holes.trim() ? new Set(holesMatching([...new Set(rows.map((r) => r.a.hole_id))], flt.holes)) : null;
    return rows.filter(({ a }) => {
      if (holeOk && !holeOk.has(a.hole_id)) return false;
      const mid = (Number(a.from) + Number(a.to)) / 2;
      if (Number.isFinite(mid) ? mid < d0 || mid > d1 : d0 !== -Infinity || d1 !== Infinity) return false;
      if (codeOf && codeOf(a) !== flt.code) return false;
      if (codeOf2 && codeOf2(a) !== flt.code2) return false; // #2514 — and the second log
      if (flt.sym) { const v = valueIn(a, flt.sym, elementUnits[flt.sym] || "ppm", elementUnits); if (v == null || !Number.isFinite(v) || v < lo || v > hi) return false; }
      return true;
    }).map((r) => r.id);
  }, [rows, flt, domainRows, domainRows2, elementUnits]);
  const addMatches = (setSet) => setSet((prev) => new Set([...prev, ...matchIds]));
  // TASKS.csv #4102 — the groups by a log code, with counts: pick a layer, then each code is one line (how many assay intervals carry it) with a Precursor and an Altered switch;
  // the interval-by-interval list and the other filters are behind a fold. A code is in one group at a time (switching it on removes it from the other).
  const [byLayer, setByLayer] = useState(() => (domainChoices.find((c) => c.key === "alt") || domainChoices.find((c) => c.key === "litho") || {}).key || "");
  const byRows = useMemo(() => { const r = domainChoices.find((c) => c.key === byLayer)?.rows; return r ? foldDomainRows(r).rows : null; }, [domainChoices, byLayer]);
  const byCodes = useMemo(() => {
    if (!byRows) return [];
    const ix = codeIndex(byRows);
    return codeGroups(rows, (a) => codeAt(ix, a.hole_id, a.from, a.to));
  }, [byRows, rows]);
  const switchP = (ids) => { const r = switchCode(ids, precursorIds, alteredIds); setPrecursorIds(r.mine); setAlteredIds(r.other); };
  const switchA = (ids) => { const r = switchCode(ids, alteredIds, precursorIds); setAlteredIds(r.mine); setPrecursorIds(r.other); };

  // Average each element (in ppm, via valueIn) across a selected group of intervals. #2348 — by default over the samples that carry every
  // immobile element both groups have (one set of samples for the whole mass balance), each mean with its n
  const valueOf = (a, sym) => valueIn(a, sym, "ppm", elementUnits);
  const [commonOnly, setCommonOnly] = useState(true);
  const commonLabel = tr("Only samples with every immobile element"); // one string: the checkbox and the Advanced fold's "changed" list (#5286)
  const groupRows = (idSet) => rows.filter((r) => idSet.has(r.id)).map((r) => r.a);
  const imm = useMemo(() => sharedImmobile(groupRows(precursorIds), groupRows(alteredIds), [...immobile], valueOf), [precursorIds, alteredIds, immobile, assays, elementUnits]);
  const means = (idSet) => {
    const chosen = groupRows(idSet);
    const strict = commonOnly && imm.shared.length ? groupMeans(chosen, symbols, valueOf, imm.shared, isBelowDetection) : null;
    return strict && strict.used > 0 ? { ...strict, restricted: true } : groupMeans(chosen, symbols, valueOf, [], isBelowDetection); // #2505
  };
  const precursor = useMemo(() => means(precursorIds), [precursorIds, assays, elementUnits, commonOnly, imm]);
  const altered = useMemo(() => means(alteredIds), [alteredIds, assays, elementUnits, commonOnly, imm]);

  const result = useMemo(() => (precursor && altered ? isoconBalance(precursor, altered, concSymbols, immobile) : null), [precursor, altered, immobile, concSymbols]); // lib/isoconGroups.js (#4108: tested against a hand-worked mass balance)

  const exportCSV = () => {
    if (!result || result.error) return;
    const csv = toExportCsv(isoconRows(result.table)); // #1083 — rows in lib, tested
    const header = `# Isocon mass-balance — precursor n=${precursor.n}, altered n=${altered.n}, slope(Mo/M)=${result.slope.toFixed(4)}, bulk mass change=${result.bulkMassChangePct.toFixed(1)}%\n`;
    saveFile({ suggestedName: "isocon_mass_balance.csv", filters: [{ name: "CSV", extensions: ["csv"] }], content: header + csv });
  };

  // TASKS.csv #2197 (review #2174, WA gold) — with gold the only element the dialog opened normally, listed every interval and offered Au as
  // 'immobile', and only said it could not run once both groups were filled. Isocon needs a suite with an immobile element: said at once.
  const immobileKnown = concSymbols.filter((s) => USUAL_IMMOBILE.includes(s));
  // TASKS.csv #5949 (style A; steps before, #4088) — one page: the two groups and the immobile elements on the left, the mass balance on the right as soon as both groups hold an interval.
  // Export is the one gold button. The method's citation and advice are in the "?" card.
  const why = !precursorIds.size || !alteredIds.size ? tr("Pick both groups.") : !immobile.size ? tr("Pick an immobile element.") : ""; // #5217
  const helpCard = <DialogHelpCard lines={[tr("Precursor: the least-altered rock. Each group is averaged in ppm."), tr("Grant (1986), closed form via immobile-element ratios (MacLean & Barrett 1993)."), tr("Al, Ti and Zr are common first choices: check with an immobile-element plot, e.g. Zr/TiO₂ vs Nb/Y.")]} />;
  if (concSymbols.length < 2) {
    return <StepDialog title={tr("Isocon / mass-change calculator")} onClose={onClose} width="min(460px, 94vw)" at={0} onAt={() => {}} cancelLabel={tr("Close")}
      steps={[{ key: "none", label: tr("Groups"), render: () => <div role="note" style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", lineHeight: 1.5 }}>{tr("Isocon needs an immobile element (Al, Ti, Zr, Nb or Y). This project's assays have {list} only.", { list: concSymbols.join(", ") || "—" })}</div>, primary: { label: tr("Close"), onClick: onClose } }]} />;
  }
  const groups = (
    <>
      {domainChoices.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{/* TASKS.csv #4102 */}
          <Field label={tr("Groups")}><select value={byLayer} onChange={(e) => setByLayer(e.target.value)} style={box} aria-label={tr("Layer")}>
            <option value="">{tr("— pick a layer —")}</option>{domainChoices.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select></Field>
          {byLayer && (byCodes.length === 0
            ? <div style={muted}>{tr("No intervals match.")}</div>
            : <div data-isocon-codes="" style={{ maxHeight: 200, overflowY: "auto", border: "1px solid var(--color-border)", borderRadius: 8 }}>
              <table style={table}>
                <thead><tr><th style={th}>{tr("Code")}</th><th style={{ ...th, ...end }}>{tr("Intervals")}</th><th style={th} /></tr></thead>
                <tbody>{byCodes.map(({ code, ids }) => {
                  const inP = ids.every((id) => precursorIds.has(id)), inA = ids.every((id) => alteredIds.has(id));
                  return (
                    <tr key={code}>
                      <td style={td}><bdi>{code}</bdi></td><td style={{ ...td, ...end }}>{ids.length.toLocaleString()}</td>
                      <td style={{ ...td, ...end, whiteSpace: "nowrap" }}><span style={{ display: "inline-flex", gap: 5 }}>
                        <button type="button" className="gs-btn gs-btn--sm" aria-pressed={inP} onClick={() => switchP(ids)} style={inP ? inGroup("success") : undefined}>{tr("Precursor")}</button>
                        <button type="button" className="gs-btn gs-btn--sm" aria-pressed={inA} onClick={() => switchA(ids)} style={inA ? inGroup("danger") : undefined}>{tr("Altered")}</button>
                      </span></td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>)}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: "var(--font-size-sm)" }}>
        <span style={{ color: "var(--color-success-fg)" }}>{tr("Precursor")} <b>{precursorIds.size.toLocaleString()}</b></span>
        <span style={{ color: "var(--color-danger-fg)" }}>{tr("Altered")} <b>{alteredIds.size.toLocaleString()}</b></span>
        <button disabled={!precursorIds.size} onClick={() => setPrecursorIds(new Set())} className="gs-btn gs-btn--sm" style={{ cursor: "pointer" }}>{tr("Clear precursor")}</button>
        <button disabled={!alteredIds.size} onClick={() => setAlteredIds(new Set())} className="gs-btn gs-btn--sm" style={{ cursor: "pointer" }}>{tr("Clear altered")}</button>
      </div>
      <MoreFold className="tl-more" summary={<><RightMark /><span>{tr("By interval…")}</span></>} data-fine-tune="isocon-intervals">{/* TASKS.csv #4102 — the filter, the second condition and the interval-by-interval lists */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <input placeholder={tr("Filter by hole ID…")} value={filterText} onChange={(e) => setFilterText(e.target.value)} style={box} />
          <div style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: "8px 10px", display: "flex", flexDirection: "column", gap: 7 }}>{/* TASKS.csv #1521 */}
            <Head>{tr("Add intervals by filter")}</Head>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", fontSize: "var(--font-size-sm)" }}>
              <select value={flt.layer} onChange={(e) => setFlt((f) => ({ ...f, layer: e.target.value, code: "" }))} style={sel} aria-label={tr("Layer")} title={tr("The log whose code the interval overlaps most must match")}>
                <option value="">{tr("— any layer —")}</option>{domainChoices.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
              {flt.layer && <select value={flt.code} onChange={(e) => setFlt((f) => ({ ...f, code: e.target.value }))} style={sel} aria-label={tr("Code")}><option value="">{tr("— any code —")}</option>{codes.map((v) => <option key={v} value={v}>{v}</option>)}</select>}
              {flt.code && <>{/* #2514 — and a second log */}<span style={{ color: "var(--color-text-muted)" }}>{tr("and")}</span>
                <select value={flt.layer2} onChange={(e) => setFlt((f) => ({ ...f, layer2: e.target.value, code2: "" }))} style={sel} aria-label={tr("Second layer")} title={tr("A second log whose code must match too, e.g. the weathering of the same rock")}>
                  <option value="">{tr("— any layer —")}</option>{domainChoices.filter((c) => c.key !== flt.layer).map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                </select>
                {flt.layer2 && <select value={flt.code2} onChange={(e) => setFlt((f) => ({ ...f, code2: e.target.value }))} style={sel} aria-label={tr("Second code")}><option value="">{tr("— any code —")}</option>{codes2.map((v) => <option key={v} value={v}>{v}</option>)}</select>}</>}
              <select value={flt.sym} onChange={(e) => setFlt((f) => ({ ...f, sym: e.target.value }))} style={sel} aria-label={tr("Element")} title={tr("An element or index whose value must lie in the range")}>
                <option value="">{tr("— any element —")}</option>{symbols.map((s) => <option key={s} value={s}>{elementOptionLabel(s, elementUnits[s]) /* #2914 */}</option>)}
              </select>
              {flt.sym && <><NumberInput allowEmpty placeholder={tr("min")} value={flt.min} onChange={(v) => setFlt((f) => ({ ...f, min: v == null ? "" : String(v) }))} style={{ ...sel, width: 80 }} aria-label={tr("Minimum")} /><NumberInput allowEmpty placeholder={tr("max")} value={flt.max} onChange={(v) => setFlt((f) => ({ ...f, max: v == null ? "" : String(v) }))} style={{ ...sel, width: 80 }} aria-label={tr("Maximum")} /><span style={{ color: "var(--color-text-muted)" }}>{elementUnits[flt.sym] || "ppm"}</span></>}
              <input placeholder={tr("Holes (PS-26, GS-21)")} value={flt.holes} onChange={(e) => setFlt((f) => ({ ...f, holes: e.target.value }))} style={{ ...sel, width: 140 }} aria-label={tr("Holes")} />
              <NumberInput allowEmpty placeholder={tr("from m")} value={flt.from} onChange={(v) => setFlt((f) => ({ ...f, from: v == null ? "" : String(v) }))} style={{ ...sel, width: 80 }} aria-label={tr("Depth from (m)")} />
              <NumberInput allowEmpty placeholder={tr("to m")} value={flt.to} onChange={(v) => setFlt((f) => ({ ...f, to: v == null ? "" : String(v) }))} style={{ ...sel, width: 80 }} aria-label={tr("Depth to (m)")} />
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
              <span>{tr("{n} intervals match", { n: matchIds.length.toLocaleString() })}</span>
              <button disabled={!matchIds.length} onClick={() => addMatches(setPrecursorIds)} className="gs-btn gs-btn--sm" style={{ cursor: "pointer" }}>{tr("Add to precursor")}</button>
              <button disabled={!matchIds.length} onClick={() => addMatches(setAlteredIds)} className="gs-btn gs-btn--sm" style={{ cursor: "pointer" }}>{tr("Add to altered")}</button>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
            <IntervalList title={tr("Precursor")} color="var(--color-success-fg)" rows={filtered} idSet={precursorIds} onToggle={(id) => toggle(precursorIds, setPrecursorIds, id)} n={precursor?.n} />
            <IntervalList title={tr("Altered")} color="var(--color-danger-fg)" rows={filtered} idSet={alteredIds} onToggle={(id) => toggle(alteredIds, setAlteredIds, id)} n={altered?.n} />
          </div>
      </div>
      </MoreFold>
    </>
  );
  const immobileSet = (
    <>
          {!immobileKnown.length && <div role="note" style={amberBox}>{tr("None of Al, Ti, Zr, Nb or Y is in the assays: pick an element you know was immobile.")}</div>}{/* #2197 */}
      <Head>{tr("Immobile elements ({size} selected)", { size: immobile.size })}</Head>
      <div data-isocon-immobile="" style={{ display: "flex", flexWrap: "wrap", gap: 5, maxHeight: 154, overflowY: "auto", flexShrink: 0 }}>
        {concSymbols.map((s) => (
          <button key={s} type="button" className="gs-btn gs-btn--sm" aria-pressed={immobile.has(s)} onClick={() => toggle(immobile, setImmobile, s)} style={{ minWidth: 38, justifyContent: "center", ...(immobile.has(s) ? inGroup("success") : null) }}><bdi>{s}</bdi></button>
        ))}
      </div>
      <AdvancedFold data-fine-tune="isocon" style={{ marginBottom: 0 }} changes={changedOf([[commonLabel, commonOnly, true]])}>
        <label style={{ display: "flex", gap: 5, alignItems: "center", fontSize: "var(--font-size-sm)", paddingTop: 6 }}><input type="checkbox" checked={commonOnly} onChange={(e) => setCommonOnly(e.target.checked)} />{commonLabel}</label>
      </AdvancedFold>
    </>
  );
  const warn = result && !result.error ? [
    result.spread >= 0.1 && tr("Caution: the immobile elements disagree (spread ≥10%): one may not be immobile, or the groups are not a true pair."),
    commonOnly && imm.shared.length > 0 && !precursor.restricted && tr("No sample carries every immobile element: each is averaged over its own samples."),
    ...imm.missing.map((m) => (m.group === "both" ? tr("{s}: no value in either group, left out of the immobile set.", { s: m.symbol }) : m.group === "precursor" ? tr("{s}: no value in the precursor group, left out of the immobile set.", { s: m.symbol }) : tr("{s}: no value in the altered group, left out of the immobile set.", { s: m.symbol }))),
  ].filter(Boolean) : [];
  const balance = why || !result ? <div id="step-hint-0" role="status" style={{ ...muted, fontSize: "var(--font-size-sm)", margin: "auto" }}>{why || "—"}</div> : result.error ? <div role="alert" style={amberBox}>{result.error}</div> : (
    <>
      <Figures tight across={3} tiles={[
        [tr("Isocon slope (Mo/M)"), <bdi dir="ltr">{result.slope.toFixed(3)}</bdi>],
        [tr("Bulk mass change"), <bdi dir="ltr">{`${result.bulkMassChangePct >= 0 ? "+" : ""}${result.bulkMassChangePct.toFixed(1)}%`}</bdi>, null, "main"],
        [tr("Immobile-set agreement"), <bdi dir="ltr">{tr("±{v}% CV", { v: (result.spread * 100).toFixed(0) })}</bdi>, null, result.spread >= 0.1 ? "some" : null],
      ]} />
      {warn.length > 0 && <div data-isocon-warn="" style={{ ...amberBox, display: "flex", flexDirection: "column", gap: 3 }}>{warn.map((t) => <div key={t}>{t}</div>)}</div>}
      {precursor.restricted && <div style={muted}>{tr("Means over samples with {list}: {a} of {b} precursor, {c} of {d} altered. Under n = {m}: greyed.", { list: imm.shared.join(", "), a: precursor.used.toLocaleString(), b: precursor.n.toLocaleString(), c: altered.used.toLocaleString(), d: altered.n.toLocaleString(), m: MIN_GROUP_N })}</div>}
      <div style={{ flex: "1 1 0", minHeight: 160, overflow: "auto", border: "1px solid var(--color-border)", borderRadius: 8 }}>
              <table data-isocon-table="" style={table}>
                <thead>
                  <tr>
                    <th style={th}>{tr("Element")}</th><th style={{ ...th, ...end }}>{tr("Precursor (ppm)")}</th><th style={{ ...th, ...end }}>{tr("Altered (ppm)")}</th><th style={{ ...th, ...end }}>{tr("Ratio")}</th><th style={{ ...th, ...end }}>{tr("Mass change")}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.table.map((r) => (
                    <tr key={r.symbol}>
                      <td style={td}><bdi>{r.symbol}</bdi> {r.isImmobile && <span style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)" }}>{tr("(immobile)")}</span>}</td>
                      <td style={{ ...td, ...end, ...(r.precursorN < MIN_GROUP_N ? { color: "var(--color-text-muted)" } : {}) }}>{sig3(r.precursor)} <span dir="ltr" style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)" }}>n {r.precursorN}{r.precursorLt ? `, ${tr("{n} <DL", { n: r.precursorLt })}` : ""}</span></td>
                      <td style={{ ...td, ...end, ...(r.alteredN < MIN_GROUP_N ? { color: "var(--color-text-muted)" } : {}) }}>{sig3(r.altered)} <span dir="ltr" style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)" }}>n {r.alteredN}{r.alteredLt ? `, ${tr("{n} <DL", { n: r.alteredLt })}` : ""}</span></td>
                      <td style={{ ...td, ...end }}>{r.ratio.toFixed(3)}</td>
                      <td style={{ ...td, ...end, fontWeight: 600, color: r.pct >= 0 ? "var(--color-success-fg)" : "var(--color-danger-fg)" }}><bdi dir="ltr">{r.pct >= 0 ? "+" : ""}{r.pct.toFixed(1)}%</bdi></td>
                    </tr>
                  ))}
                </tbody>
              </table>
      </div>
      {pxrfLeft > 0 && <div style={amber}>{tr("{n} pXRF reading(s) left out: the grades here come from lab assays only.", { n: pxrfLeft.toLocaleString() })}</div>}
      {loiSymbols.length > 0 && <div style={muted}>{tr("Left out: {list} (loss on ignition).", { list: loiSymbols.join(", ") })}</div>}{/* #2924 */}
      {calcSymbols.length > 0 && <div style={muted}>{tr("Left out: {list} (calculated, not concentrations).", { list: calcSymbols.join(", ") })}</div>}{/* #1521 */}
    </>
  );
  const steps = [{
    key: "isocon", label: tr("Groups"), hint: why, hintIn: true,
    render: () => (
      <div data-isocon="" style={{ flex: 1, minWidth: 0, minHeight: 0, height: "100%", display: "flex", gap: 20 }}>
        <div style={{ flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", gap: 11, overflowY: "auto", paddingInlineEnd: 4 }}>{groups}{immobileSet}</div>
        <div style={{ flex: "1.35 1 0", minWidth: 0, display: "flex", flexDirection: "column", gap: 9, overflowY: "auto", borderInlineStart: "1px solid var(--color-border-subtle)", paddingInlineStart: 20 }}>{balance}</div>
      </div>
    ),
    primary: { label: tr("Export mass-balance table (CSV)"), onClick: exportCSV, disabled: !!why || !result || !!result.error },
  }];
  return <StepDialog title={tr("Isocon / mass-change calculator")} onClose={onClose} steps={steps} at={0} onAt={() => {}} inlineHint cancelLabel={tr("Close")} width="min(1120px, 95vw)" panelStyle={{ height: "min(90vh, 900px)" }} help={helpCard} />;
}

// TASKS.csv #1186, #1278 — every interval twice as a real checkbox was 7,582 of them on Woodjam: 554 ms to open, 100 ms per tick
const INTERVAL_ROW_H = 24;
function IntervalList({ title, color, rows, idSet, onToggle, n }) {
  const { scrollRef, onScroll, startIndex, endIndex, topPad, bottomPad } = useVirtualRows(rows.length, INTERVAL_ROW_H, { containerHeight: 180 });
  return (
    <div>
      <div style={{ fontSize: "var(--font-size-xs)", fontWeight: 600, color, marginBottom: 4 }}>{title} {n ? tr("({n} intervals, avg)", { n }) : ""}</div>
      <div ref={scrollRef} onScroll={onScroll} style={{ height: rows.length ? Math.min(180, rows.length * INTERVAL_ROW_H + 8) : undefined, overflowY: "auto", border: "1px solid var(--color-border)", borderRadius: 6, padding: 4, boxSizing: "border-box" }}>
        {topPad > 0 && <div style={{ height: topPad }} />}
        {rows.slice(startIndex, endIndex).map(({ a, id }) => (
          <label key={id} style={{ display: "flex", alignItems: "center", gap: 6, height: INTERVAL_ROW_H, boxSizing: "border-box", padding: "0 6px", fontSize: "var(--font-size-sm)", color: idSet.has(id) ? "var(--color-text)" : "var(--color-text-secondary)", cursor: "pointer" }}>
            <input type="checkbox" checked={idSet.has(id)} onChange={() => onToggle(id)} />
            {a.hole_id} {a.from}–{a.to}m
          </label>
        ))}
        {bottomPad > 0 && <div style={{ height: bottomPad }} />}
        {rows.length === 0 && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", padding: 4 }}>{tr("No intervals match.")}</div>}
      </div>
    </div>
  );
}

const inGroup = (c) => ({ borderColor: `var(--color-${c}-fg)`, color: `var(--color-${c}-fg)`, fontWeight: 600 }); // in the precursor (success) or the altered (danger) group
const table = { width: "100%", borderCollapse: "collapse", fontSize: "var(--font-size-sm)" }, end = { textAlign: "end" };
const sel = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 8, padding: "6px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit", maxWidth: "100%" };
const th = { padding: "5px 9px", fontWeight: 600, textAlign: "start", color: "var(--color-text-secondary)", borderBottom: "1px solid var(--color-border)", background: "var(--color-bg)", position: "sticky", top: 0 };
const td = { padding: "4px 9px", borderBottom: "1px solid var(--color-border-subtle)" };
