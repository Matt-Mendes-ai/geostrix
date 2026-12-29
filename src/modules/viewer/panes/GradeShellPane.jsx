// TASKS.csv #4070 — the Grade shell pane of 3D Modelling, moved out of ModellingPanes.jsx VERBATIM by a script (Babel scope analysis): its props
// are exactly the identifiers of the moved JSX that ModellingPanes declares, module imports are re-imported, and what only it used moved with it.
// So the panes can be converted to steps (StepPane) in parallel without every change landing in one file. The `toolPane === "shell"` test inside
// is ModellingPanes' own, kept as it was.
import GeochemCompositingNote from "../../../components/GeochemCompositingNote.jsx";
import { Box, Gem, Shapes } from "../../../components/icons.js";
import MoreFold from "../../../components/MoreFold.jsx";
import NumberInput from "../../../components/NumberInput.jsx"; // TASKS.csv #3926
import AdvancedFold, { changedOf } from "../../../components/AdvancedFold.jsx";
import StepPane from "../../../components/StepPane.jsx";
import { Field } from "../../../components/toolParts.jsx"; // TASKS.csv #5779
import { PanelFigures, PictureChoice, StepBox } from "../../../components/tileParts.jsx"; // TASKS.csv #5853
import ResultSquares from "./ResultSquares.jsx";
import ShapePicture from "./ShapePicture.jsx";
import { Head, Pair, Tick, amber, amberBox, box, muted, num } from "./paneParts.jsx";
import GradeHistogram from "./GradeHistogram.jsx";
import UnsampledColumn from "./UnsampledColumn.jsx";
import { GradeShellUnsampled } from "../../../components/UnsampledChoice.jsx";
import { anisotropyFor, cellHeightFromRange } from "../../../lib/estimateMemory.js";
import { useStore } from "../../../lib/store.jsx";
import { BLOCK_BUDGETS, ESTIMATION_METHODS, GRADE_SHELL_PAD_DEFAULT, GRADE_SHELL_SEARCH_DEFAULT, gradeShellBudgetMB, gradeShellBudgetNote, NUMERIC_CELL_DEFAULT, shellBudgetIn } from "../../../lib/estimationMeta.js";
import { fetchBudgetMB } from "../../../lib/fetchMemory.js";
import { gradeUnitLabel, PRECIOUS_METALS } from "../../../lib/geochem.js";
import { cutoffPct } from "../../../lib/gradeTonnage.js";
import { t as tr } from "../../../lib/i18n.js";
import { findNumericSource, sourceLabel } from "../../../lib/numericSources.js";
import { shapeOf, shapeSettings, shareAbove, shellResult, shellVolumeText } from "../../../lib/paneSteps.js";
import { rememberElement } from "../../../lib/preferredElement.js";
import { belowCutoffText } from "../../../lib/belowDetectionText.js"; // TASKS.csv #4215
import { pBtn, smallSel } from "../../../lib/sidebarStyles.js";
import { drillThresholdOffers } from "../../../lib/thresholds.js";
import { describeTrend, searchEllipsoidAxes } from "../../../lib/trend.js";
import { trendCellM, trendCellText } from "../../../lib/trendCell.js";
import { ENVELOPE_RANGES } from "../../../lib/viewer/shellEnvelope.js";
import { computeMeshVolume } from "../../../lib/volumetrics.js";
import DomainUpdateSection from "../DomainUpdateSection.jsx";
import ShellCapNote from "../ShellCapNote.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { ShellCutPreview, makeDraft } from "../useShellCutPreview.js";
import { parseDecimal } from "../../../lib/parseDecimal.js"; // TASKS.csv #5290 — the cut-off's live preview
import { fig } from "../../../lib/metreUnits.js"; // TASKS.csv #5334
import { defaultCellFor } from "../../../lib/viewer/shellReach.js"; // TASKS.csv #5852
import { plannedShellCell, shellSamples, useShellCell, useShellSamples } from "../useShellCell.js"; // TASKS.csv #5932
import { AlongField, AlongReachText, useAlong } from "../../../components/AlongSurface.jsx"; // TASKS.csv #5990
import { NotForTonnes } from "../../../components/AlongRecord.jsx";
import { alongName, staleText } from "../../../lib/alongText.js";
import { alongPadM } from "../../../lib/viewer/alongReach.js";
import { alongStale } from "../../../lib/alongSurface.js";

const warnBox = { ...amberBox, lineHeight: 1.45 }, row = { display: "flex", gap: 6, flexWrap: "wrap" };

export default function GradeShellPane({ panel /* #5853: the side panel's own props */, gradeDomain = null /* #5932: the model domain */, addSurface, addVoxelModel, assayElements, assays, clipToTopo, collars, customLayersAll, desurveyMethod, geochemThresholds, implicitGroupRef, implicitMeshesRef, implicitSurfaces, layers, miniField, modelArea, numericBudgetHint, numericBusy, numericCapValue, numericCellHeight, numericCellSize, numericCloseShell, numericCompositeLength, numericCutoff, numericFlatReach, numericIncludeQAQC, numericMaxBlocks, numericMethod, numericMinCoverage, numericMinHoles, numericPadding, numericSearchRadius, numericSources, numericSymbol, numericUseComposites, numericVariogram, originRef, paneHeader, proposeShellCutoff, ramGB, runNumericModel, setClipToTopo, setImplicitSurfaces, setNotices, setNumericBudgetHint, setNumericCapValue, setNumericCellHeight, setNumericCellSize, setNumericCloseShell, setNumericCompositeLength, setNumericCutoff, setNumericFlatReach, setNumericIncludeQAQC, setNumericMaxBlocks, setNumericMethod, setNumericMinCoverage, setNumericMinHoles, setNumericPadding, setNumericSearchRadius, setNumericSymbol, setNumericUseComposites, setNumericVariogram, setShellEnvIso, setShellMode, setShellPlaneSearch, shellAreaAssays, shellBudgetOk, shellCapAuto, shellBelow, shellCutoffAuto, shellEnvIso, shellMode, shellPlaneSearch, shellSampleSpacing, shellSearchSet, shellSearchTyped, shellStep, shellSymbols, storeProject, survey, terrain, toolPane, trendFor, visibleHoles }) {
  const { getProjectToken, generatedSurfaces } = useStore(); // TASKS.csv #4659 — the anisotropy remembered for the open project
  // TASKS.csv #5290 — while the Cut-off box (or its buttons) is in use, a ghost shell at the cut-off being typed (an assay element only; a log or a numeric field has none)
  const [cutOn, setCutOn] = useState(false);
  const inUse = { "data-cut-off": "", onFocus: () => setCutOn(true), onBlur: (e) => setCutOn(!!e.relatedTarget?.closest?.("[data-cut-off]")) }; // #5779: the pane is one column, no step to open
  const draft = useRef(null); if (!draft.current) draft.current = makeDraft(); // the cut-off being typed (NumberInput onDraft): the preview's only, not pane state
  const pvSym = numericSymbol || shellSymbols[0] || "";
  const pvElementUnits = useMemo(() => Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])), [assayElements]);
  const shellPreview = {
    enabled: toolPane === "shell" && cutOn && !numericBusy && shellSymbols.includes(pvSym) && !findNumericSource(numericSymbol, { layers, customLayers: customLayersAll }),
    symbol: pvSym, unit: pvElementUnits[pvSym] || "ppm", elementUnits: pvElementUnits, assays: shellAreaAssays, includeQAQC: numericIncludeQAQC, collars, survey, desurveyMethod,
    useComposites: numericUseComposites, compositeLength: numericCompositeLength, minCoverage: numericMinCoverage, capValue: numericCapValue,
    searchRadius: numericSearchRadius, cellSize: numericCellSize || null /* none typed: the untouched one */, padding: numericPadding, method: numericMethod, minHoles: numericMinHoles, closeShell: numericCloseShell, planeSearch: shellPlaneSearch, shellMode, cutoff: numericCutoff, draft: draft.current, groupRef: implicitGroupRef, originRef,
  };
  // TASKS.csv #5932 — the box, the folded line and the note show the cell the build runs at: the typed one, or, untouched, the one the run's own rule gives (marked "suggested")
  const cellAuto = !(numericCellSize > 0), cellAsk = { symbol: numericSymbol || shellSymbols[0] || numericSources[0]?.key || "", cutoff: numericCutoff, elementUnits: pvElementUnits,
    assays, collars, survey, layers, customLayers: customLayersAll, logValidRange: storeProject?.logValidRange, visibleHoles, modelArea, domain: gradeDomain, originRef, implicitMeshesRef, desurveyMethod, includeQAQC: numericIncludeQAQC, useComposites: numericUseComposites,
    compositeLength: numericCompositeLength, minCoverage: numericMinCoverage, capValue: numericCapValue, height: numericCellHeight, flatReach: numericFlatReach, searchRadius: numericSearchRadius, padding: numericPadding, trend: trendFor("gradeShell"), shellMode,
    budget: shellBudgetIn(shellBudgetOk, numericMaxBlocks) }, samples = useShellSamples(cellAsk);
  // TASKS.csv #5990 — what Trend follows: the samples' plane, or a surface. A trend of Model settings, and a flat search typed here, come first
  const mayFollow = toolPane === "shell" && !trendFor("gradeShell") && !(Number(numericFlatReach) > 0) && shapeOf(shellMode, shellPlaneSearch) === "trend", alongUnit = PRECIOUS_METALS.has(cellAsk.symbol) && (pvElementUnits[cellAsk.symbol] || "ppm") === "ppm" ? "g/t" : pvElementUnits[cellAsk.symbol] || "";
  const along = useAlong({ tool: "shell", project: getProjectToken().key, enabled: mayFollow && !numericBusy, surfaces: generatedSurfaces, grade: numericCutoff, samples: (signal) => shellSamples({ ...cellAsk, samplesKey: samples.key }, { signal, placed: samples.placed, anyway: true }), samplesKey: samples.key,
    searchM: numericSearchRadius, el: findNumericSource(cellAsk.symbol, { layers, customLayers: customLayersAll })?.label || cellAsk.symbol, unit: alongUnit, onAdd: addSurface, ctx: { structures: layers.structure, codeClasses: storeProject?.structureCodeClasses, group: implicitGroupRef, origin: originRef } }), follow = mayFollow && along.on;
  const cellPlan = useShellCell({ enabled: toolPane === "shell" && cellAuto && !numericBusy, samples, ...cellAsk, ...(follow ? { padding: alongPadM(numericPadding, along.checks?.spacingM) } : {}) });
  const alongSearch = useRef(null); // the search suggested along a surface, set while the box holds the pane's own; back on the plane, the pane's own again
  useEffect(() => {
    const to = follow ? along.suggestedM : null, mine = alongSearch.current?.to === numericSearchRadius, own = shellSearchSet?.r === numericSearchRadius || numericSearchRadius === GRADE_SHELL_SEARCH_DEFAULT || numericSearchRadius === 50;
    if (to && to !== numericSearchRadius && !shellSearchTyped.current && (mine || own)) { alongSearch.current = { to, was: mine ? alongSearch.current.was : numericSearchRadius }; setNumericSearchRadius(to); }
    else if (!follow && mine) { setNumericSearchRadius(shellSearchSet?.r ?? alongSearch.current.was); alongSearch.current = null; }
  }, [follow, along.suggestedM, numericSearchRadius]);
  return (<>
{toolPane === "shell" && (<>
        {paneHeader("Grade shell", Gem, "model", true /* #4070 — the run's messages as one line, the whole text one click away */,
          <small role="note" title={tr("An interpolated envelope to visualize and target mineralization, with no classification, dilution or recovery. Nothing it produces is a Mineral Resource under NI 43-101 or JORC; do not report it publicly as one.")}>{tr("Not a resource estimate.").replace(/\.$/, "")}</small> /* TASKS.csv #269 — framing, not features; under the name since #5853, the rest in its tooltip and Help */)}
        {(() => {
          const symbols = shellSymbols; // #1744 — lab elements only
          const numSrc = findNumericSource(numericSymbol, { layers, customLayers: customLayersAll }); // #1741 — a downhole log or a numeric layer field
          const sym = numericSymbol || symbols[0] || numericSources[0]?.key || "";
          const unit = numSrc ? numSrc.unit : (assayElements.find((e) => e.symbol === sym)?.unit || "ppm");
          const canRun = (symbols.length > 0 || numericSources.length > 0) && collars.length > 0 && !numericBusy && Number.isFinite(numericCutoff);
          // TASKS.csv #5779 (Matt, 2026-12-26: "Build as drawn") — one column: element and cut-off with the samples' histogram, shape, cell and search, Fine-tune, Build; after a
          // run the choices fold to one line over the shell's figures. Was #4070's steps; every setting is still here. The explanations are in Help.
          // TASKS.csv #1736 (review #1645, Copley) — a cap and a cutoff belong to their element: Au's 0.078 cap and Cu's 1000 cutoff were kept
          // across a switch. The cap is cleared; the cutoff is proposed as the new element's P90 of lab assays (pXRF left out).
          const pickElement = (next) => {
            setNumericSymbol(next); setNumericCapValue(NaN); shellCapAuto.current = { symbol: null, value: null }; /* #3650 — a pick is never an emptied box */ if (!findNumericSource(next, { layers, customLayers: customLayersAll })) rememberElement("grade", next); // #2552; #4232 (1): the key the grade tools share
            proposeShellCutoff(next); // #3272 — the holes the run uses; logValidRange (#3116) is applied inside
          };
          const cutUnit = PRECIOUS_METALS.has(sym) && unit === "ppm" ? "g/t" : unit;
          const ranked = (shellStep?.counts || []).filter((c) => c.n > 0), elements = [...ranked, ...symbols.filter((x) => !ranked.some((c) => c.symbol === x)).map((x) => ({ symbol: x, n: 0 }))]; // most samples first, the lead commodity before them (#4232 (1))
          const above = shareAbove(shellStep?.vals, numericCutoff), quick = shellStep?.quick;
          const gt = trendFor("gradeShell"), flatOn = Number(numericFlatReach) > 0, shape = shapeOf(shellMode, shellPlaneSearch), own = !gt && !flatOn; // own: the pane's own shape, no trend or flat search in its place
          const setShape = (k) => { const s = shapeSettings(k); setShellMode(s.shellMode); if (s.planeSearch != null) setShellPlaneSearch(s.planeSearch); };
          const lastShell = [...implicitSurfaces].reverse().find((s) => s.params?.tool === "numeric grade shell");
          const lastMesh = lastShell ? implicitMeshesRef.current?.[lastShell.id] : null;
          const plan = cellAuto ? cellPlan : null, cellRuns = cellAuto ? plan?.cell ?? defaultCellFor(NUMERIC_CELL_DEFAULT, shellSampleSpacing?.medianM) /* until the samples are placed */ : numericCellSize; // #5852, #5932
          const heightRuns = gt ? null : plan ? plan.height : numericCellHeight > 0 ? Number(numericCellHeight) : null, cellText = heightRuns && heightRuns !== cellRuns ? `${cellRuns} × ${cellRuns} × ${heightRuns}` : `${cellRuns}`;
          const otherCell = lastShell && (plan || !cellAuto) && lastShell.params.cellSizeM !== cellRuns; // the shell below was built at another cell than the one above
          const res = lastShell ? shellResult(lastShell, (() => { try { return lastMesh?.geometry ? computeMeshVolume(lastMesh.geometry) : null; } catch { return null; } })()) : null;
          const pct = (x) => num(`${Math.round(100 * x)} %`);
          const atSurface = !!terrain || (collars || []).length >= 3, byP90 = shellCutoffAuto && shellCutoffAuto.symbol === sym && numericCutoff === shellCutoffAuto.value;
          const shapes = [["auto", tr("Auto"), tr("Per drilled area: Smooth where a third or more of the composites reach the cut-off, Tight elsewhere")],
            ["tight", tr("Tight"), tr("Follows the composites closely, in a sphere around each") /* isotropic: #3593 */],
            ["smooth", tr("Smooth"), tr("An envelope: one or a few smooth bodies that keep the dilution between good intervals")],
            ["trend", tr("Trend"), tr("Tight, searched along the plane of the composites at the cut-off")]];
          const changed = changedOf([[tr("Pad (m)"), Number(numericPadding), GRADE_SHELL_PAD_DEFAULT], [tr("Cell height (m)"), !gt ? Number(numericCellHeight) || 0 : 0, 0], [tr("Vertical reach (m)"), gt ? 0 : Number(numericFlatReach) || 0, 0],
            [tr("Composites"), numericUseComposites ? Number(numericCompositeLength) : 0, 2], [tr("Min coverage"), numericUseComposites ? numericMinCoverage : 0.5, 0.5],
            [tr("Min holes"), Number(numericMinHoles), 2], [tr("QC samples"), numericIncludeQAQC, false], [tr("Method"), numericMethod, "idw2"], [tr("Probability"), own && shellMode !== "tight" ? shellEnvIso : 0.5, 0.5], [tr("Closed"), numericCloseShell, false], [tr("Ground"), clipToTopo, true]]);
          const capAuto = shellCapAuto.current, cap = numericCapValue > 0 && { why: capAuto?.symbol === sym && capAuto.value === numericCapValue && capAuto.lifted == null ? tr("Capped at P99 = {cap} by default: this element's coefficient of variation is {cv}%. Clear the cap to run uncapped; the result says which.", { cap: numericCapValue, cv: capAuto.cv }) : undefined }; // #5853: on the Fine-tune line, not a chip
          const addShellBlocks = async () => { // the last shell's own cells as a block model, as the AI tool add_grade_shell_blocks does (#3932)
            const C = await import("../../../lib/lastShellCells.js");
            const r = C.shellBlockModel(C.lastShellCells(), { surfaces: implicitSurfaces });
            if (!r.ok) { setNotices((p) => [...p, C.refusedNotice(r)]); return; } // #5217 B4 — in the user's language, no AI tool names
            addVoxelModel(r.model);
            setNotices((p) => [...p, tr("Added \"{name}\" as a block model ({n} blocks).", { name: r.model.name, n: r.cells.toLocaleString() })]);
          };
          return (
            <StepPane id="shell" label={tr("Grade shell")} column
              fold={<><b>{num(`${numSrc ? numSrc.label : sym} ≥ ${numericCutoff} ${cutUnit}`)}</b> <span>{follow ? alongName(along) : gt || (!flatOn && shape === "trend") ? tr("Trend") : flatOn ? tr("Flat search") : shapes.find(([k]) => k === shape)?.[1]} · {num(`${cellText} m`)}</span></>}
              steps={[
                { key: "element", label: tr("Element"), body: (<>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "end" }}>{/* the cut-off a little wider: "suggested" stays on its line */}
                    <div style={{ flex: "1 1 104px", minWidth: 0 }}><Field label={tr("Element")}>
                      <select value={sym} onChange={(e) => { if (e.target.value) pickElement(e.target.value); }} aria-label={tr("Element")} style={box} disabled={!symbols.length && !numericSources.length}>
                        {!symbols.length && !numericSources.length && <option value="">{tr("— no assays —")}</option>}
                        {elements.map((c) => <option key={c.symbol} value={c.symbol}>{`${c.symbol} · ${c.n.toLocaleString()}`}</option>)}
                        {numericSources.length > 0 && <optgroup label={tr("Downhole logs and numeric layers")}>{numericSources.map((s) => <option key={s.key} value={s.key}>{sourceLabel(s)} ({s.unitLabel || s.unit})</option>)}</optgroup>}{/* #1741 */}
                      </select>
                    </Field></div>
                    <div {...inUse} role="group" aria-label={tr("Cut-off")} onInput={(e) => { const r = parseDecimal(e.target.value); draft.current.set(r.ok && !r.empty ? r.value : null); } /* #5290: the cut-off being typed, for the preview and the histogram's line only (NumberInput commits on Enter / leaving) */} onBlur={(e) => { draft.current.set(null); inUse.onBlur(e); }} style={{ flex: "1 1 122px", minWidth: 0 }}>
                    <Field title={tr("The shell encloses every cell at or above this grade")}
                      label={<span>{tr("Cut-off")}{(byP90 || (quick && numericCutoff === quick.p90)) && <> <span data-suggested="" style={{ color: "var(--color-success-fg)" }} title={byP90 ? (shellCutoffAuto.floor ? tr("Cut-off {v}: the 90th percentile of the {symbol} values above the detection floor, since {pct}% of the {n} values are the half-limit {floor}. Type your own.", { v: shellCutoffAuto.value, pct: Math.round(shellCutoffAuto.floor.share * 100), n: shellCutoffAuto.n.toLocaleString(), floor: shellCutoffAuto.floor.value, symbol: sym }) /* #3788 */ : shellCutoffAuto.onOpen ? tr("Cut-off {v}: the 90th percentile of the {n} {symbol} values in the holes the shell uses, proposed for the element it opened on. Type your own.", { v: shellCutoffAuto.value, n: shellCutoffAuto.n.toLocaleString(), symbol: sym }) : tr("Cut-off {v}: the 90th percentile of the {n} {symbol} values, proposed when {symbol} was chosen. Type your own.", { v: shellCutoffAuto.value, n: shellCutoffAuto.n.toLocaleString(), symbol: sym })) : tr("Suggested: the 90th percentile of the samples") /* #3025 (6); onOpen: #3272 */}>{tr("suggested")}</span></>}</span>}>
                      <div className="tl-box" dir="ltr"><NumberInput allowEmpty min={numSrc ? null : 0 /* #4226 (6) — an assay grade's cut-off is not negative; a log may be */} value={Number.isFinite(numericCutoff) ? numericCutoff : null} onChange={(v) => setNumericCutoff(v == null ? NaN : v)} aria-label={tr("Cut-off ({unit})", { unit: cutUnit })} /><i>{cutUnit}</i></div>
                    </Field>
                    </div>
                  </div>
                  {(() => { const offers = numSrc ? [] : drillThresholdOffers(geochemThresholds, sym, unit).slice(0, 4), b = (on) => ({ flex: "1 1 auto", padding: "3px 4px", justifyContent: "center", whiteSpace: "nowrap", fontWeight: on ? 600 : 400, borderColor: on ? "var(--btn-primary-border)" : undefined });
                    const marks = quick ? [["P75", quick.p75], ["P90", quick.p90], ["P95", quick.p95]] : [];
                    return <div {...inUse} style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>{/* #5853: P75, P90 and P95 are marks on the histogram, its handle is the cut-off; buttons only where there is no histogram */}
                      <GradeHistogram hist={shellStep?.hist} cutoff={numericCutoff} draft={draft.current} marks={marks} shareAt={(v) => shareAbove(shellStep?.vals, v)} onCut={setNumericCutoff} />
                      {!shellStep?.hist && marks.map(([k, v]) => <button key={k} type="button" className="gs-btn gs-btn--sm" aria-pressed={numericCutoff === v} onClick={() => setNumericCutoff(v)} style={b(numericCutoff === v)}>{num(`${k} ${v}`)}</button>)}
                      {/* TASKS.csv #2689 (#2675 part 2) — saved drill thresholds offered as shell levels, never applied */}
                      {offers.map((o) => <button key={o.key} type="button" className="gs-btn gs-btn--sm" aria-pressed={numericCutoff === o.value} onClick={() => setNumericCutoff(o.value)} style={b(numericCutoff === o.value)} title={`${tr("Saved threshold:")} ${tr("{rule}{pop}, decided {date}. Click to use it as the shell level.", { rule: o.rule, pop: o.population ? ` (${o.population})` : "", date: o.decided })}`}>{o.population ? `${o.population.split(": ").pop()} ` : ""}{num(+Number(o.value).toPrecision(4))}</button>)}
                    </div>; })()}
              <ShellCapNote assays={shellAreaAssays /* #3272 — the holes the run uses */} symbol={sym} unit={unit} assayElements={assayElements} includeQAQC={numericIncludeQAQC} isAssay={!numSrc && symbols.includes(sym)} capValue={numericCapValue} setCapValue={setNumericCapValue} autoRef={shellCapAuto /* #3272 */} cutoff={numericCutoff /* #3781 */} unitLabel={cutUnit}
                chips={[numSrc && [tr("Readings"), numSrc.n.toLocaleString(), numSrc.logScale ? tr("{label}: {n} readings, values as logged. Interpolated as log10 values (a geometric mean between readings); the cut-off is in the same units as the readings.", { label: numSrc.label, n: numSrc.n.toLocaleString() }) : tr("{label}: {n} readings, values as logged; the cut-off is in the same units.", { label: numSrc.label, n: numSrc.n.toLocaleString() })] /* #1741 */,
                  above != null && !shellStep?.hist && [tr("At or above"), `${Math.round(100 * above)} %`]]} />{/* #2222 */}
                  {!numSrc && cutoffPct(numericCutoff, sym, unit) != null && <div style={muted}>{tr("{v} ppm {symbol} is {p} %.", { v: numericCutoff.toLocaleString(), symbol: sym, p: +cutoffPct(numericCutoff, sym, unit).toPrecision(4) })}</div>}{/* #3272 */}
                  {!numSrc && shellBelow?.get(sym) && Number.isFinite(numericCutoff) && numericCutoff <= shellBelow.get(sym).dl && <div role="status" data-below-detection style={warnBox}>{belowCutoffText(sym, shellBelow.get(sym), (assayElements || []).find((e) => e.symbol === sym)?.unit)}</div>}{/* #4215 — visible, not a tooltip */}
                  <ShellCutPreview {...shellPreview} along={follow ? along.run() : null} />{/* #5290 */}
                </>) },
                { key: "shape", label: tr("Shape"), body: (<>
                  {own ? <PictureChoice label={tr("Shape")} value={shape} onChange={setShape} options={shapes.map(([k, name, tip]) => [k, name, tip, <ShapePicture key={k} k={k === "trend" && follow ? "bent" : k} />])} />
                    : gt ? (() => { /* TASKS.csv #2676 / #2551 — the trend chosen for grade shells reshapes this search: say so, as Estimation does */
                      const [, v, v2] = searchEllipsoidAxes(gt, numericSearchRadius > 0 ? numericSearchRadius : 100), tc = trendCellM(gt, cellRuns); // TASKS.csv #3010 — the real cell under the trend
                      return <div role="note" style={{ fontSize: "var(--font-size-sm)" }} title={`${tc ? `${tr("Under this trend the cells are about {c} m (long, intermediate, short axes). For thinner cells across the trend, lower Cell.", { c: trendCellText(tc) })} ` : ""}${numericSearchRadius > 0
                        ? tr("Along trend \"{name}\": an ellipsoid of {searchRadius} × {v} × {v2} m ({v3})", { name: gt.name, searchRadius: numericSearchRadius, v: Math.round(v), v2: Math.round(v2), v3: describeTrend(gt) })
                        : describeTrend(gt)}`}>{tr("Along the trend \"{name}\" (Model settings)", { name: gt.name })}</div>;
                    })() : <div role="note" style={{ fontSize: "var(--font-size-sm)" }} title={numericSearchRadius > 0 ? tr("A flat search: {r} m across and {v} m up and down from each cell.", { r: numericSearchRadius, v: Number(numericFlatReach) }) : undefined}>{tr("A flat search (Fine-tune)")}</div>}
                  {mayFollow && <AlongField along={along} plain={[["", tr("Samples' plane")]]} from={Number.isFinite(numericCutoff) ? <>{tr("Through the ore: {v}, the cut-off above", { v: `${numSrc ? numSrc.label : sym} ≥ ${numericCutoff} ${cutUnit}` })}</> : null} disabled={!canRun} />}
                  <Pair wrap>
                    <StepBox label={heightRuns && (heightRuns !== cellRuns || !cellAuto) ? tr("Cell E × N (m)") : tr("Cell (m)")} note={cellAuto ? tr("suggested") : null} title={`${tr("Smaller is smoother, with more cells")}${cellAuto ? "" : `. ${tr("Clear the box for the suggested size.")}`}`}
                      min="0.5" allowEmpty={!cellAuto /* cleared: the suggested size again */} suggested={cellAuto} value={cellRuns} onChange={(v) => { setNumericCellSize(v ?? ""); setNumericBudgetHint(null); }} />
                    {/* TASKS.csv #292 — "0 = unlimited" actively invited the pathological setting (an unbounded search made every sample a candidate for every cell); 0 now means "cap at the
                        grid diagonal", a no-op mathematically and a real bound computationally. */}
                    <StepBox label={tr("Search (m)")} note={follow && alongSearch.current?.to === numericSearchRadius ? tr("suggested") : null} title={`${shellSearchSet && numericSearchRadius === shellSearchSet.r ? `${shellSearchSet.at === "samples" ? tr("Search radius {r} m: 2.5 times the {m} m between holes' samples.", shellSearchSet) : tr("Search radius {r} m: 2.5 times the {m} m hole spacing.", shellSearchSet)} ` : ""}${tr("Cells with no sample within this distance get no shell. 0: no limit, and slow")}`}
                      min="0" suggested value={numericSearchRadius} onChange={(v) => { shellSearchTyped.current = true; /* #3607 (3) */ setNumericSearchRadius(v); }} />
                  </Pair>
                  {follow && <AlongReachText along={along} />}
                  {plan?.by && <div style={muted} data-cell-runs={plan.by}>{plan.by === "spacing" ? tr("Cells {c} m: the holes are {s} m apart.", { c: cellRuns, s: Math.round(plan.spacingM) }) /* #5852 */
                    : plan.by === "thin" ? tr("Cells {c} m: the body above the cut-off is about {t} m thick.", { c: gt ? trendCellText(trendCellM(gt, cellRuns)) : cellText, t: plan.thickM }) /* #5521 */
                      : tr("{needed} blocks at {cell} m cells: over the {budget} budget.", { cell: plan.wanted, needed: plan.needed.toLocaleString(), budget: plan.budget.toLocaleString() }) /* #3651 */}</div>}{/* why, in the run's words */}
                  {numericBudgetHint && !numericBudgetHint.advice && numericBudgetHint.needed > 0 && (
                    <div role="status" style={warnBox}>{tr("{needed} blocks at {cell} m cells: over the {budget} budget.", { cell: numericBudgetHint.cell, needed: numericBudgetHint.needed.toLocaleString(), budget: numericBudgetHint.budget.toLocaleString() })}<div style={{ ...row, marginTop: 5 }}>
                      <button type="button" onClick={() => { setNumericCellSize(numericBudgetHint.fit); setNumericBudgetHint(null); }} className="gs-btn gs-btn--sm">{tr("Use {n} m cells", { n: numericBudgetHint.fit })}</button>
                      {numericBudgetHint.budget < (numericBudgetHint.maxBudget || BLOCK_BUDGETS[BLOCK_BUDGETS.length - 1]) && (
                        <button type="button" onClick={() => { setNumericMaxBlocks(numericBudgetHint.maxBudget || BLOCK_BUDGETS[BLOCK_BUDGETS.length - 1]) /* #3581: the largest this computer allows */; setNumericCellSize(numericBudgetHint.fitMax); setNumericBudgetHint(null); }} className="gs-btn gs-btn--sm">{tr("Largest budget + {n} m cells", { n: numericBudgetHint.fitMax })}</button>
                      )}
                    </div></div>
                  )}
                  {!(numericSearchRadius > 0) && <div style={warnBox}>{tr("Set a search radius: without one the run can take minutes.")}</div>}{/* TASKS.csv #292 — warn before the work, not after (pattern from #209). */}
                </>) },
              ]}
              needsMetres action={{ label: numericBusy ? tr("Building…") : (sym ? tr("Build {el} shell", { el: numSrc ? numSrc.label : sym }) : tr("Build grade shell")), onClick: () => runNumericModel({ along: follow ? along.run() : null }), disabled: !canRun || (mayFollow && (along.gone || along.pending)), icon: <Shapes size={14} />,
                title: symbols.length || numericSources.length ? (collars.length ? tr("Interpolate grades onto a grid and extract the cut-off iso-surface") : tr("Load collars first")) : tr("Import assays first") }}
              result={{ key: lastShell?.id ?? null, title: lastShell && (lastShell.params.element !== sym || lastShell.params.cutoff !== numericCutoff || otherCell) ? `${lastShell.name}${otherCell && !lastShell.name.endsWith(" m cells") /* told apart by its cells already */ ? ` · ${lastShell.params.cellSizeM} m` : ""}` : null /* #5853: the line above says it, until a choice is changed */, body: res && (<>
                <PanelFigures tiles={[
                  [tr("Volume"), res.withheld ? tr("Withheld") /* #4257 */ : res.volumeM3 != null ? num(fig(shellVolumeText(res.volumeM3))) /* #4226 (9) */ : tr("open"), null, null, res.withheld ? tr("Closed at its limit: no volume.") : res.open ? tr("Open where the data runs out: no volume (Fine-tune: close it)") : undefined],
                  res.beyond != null && [tr("Beyond the drilling"), pct(res.beyond), null, res.beyondLevel === "low" ? null : res.beyondLevel, tr("Share of its volume over one sample spacing from any sample"), res.beyond],
                  res.above && [tr("Composites inside"), num(`${res.inside.toLocaleString()} / ${res.above.toLocaleString()}`), null, res.insideLow ? "high" : null, tr("Composites at or above the cut-off that the shell holds")],
                  res.interpolated != null && [tr("Surface interpolated"), pct(res.interpolated), null, res.interpolated < 0.5 ? "some" : null, tr("Surface share between samples of two or more holes"), res.interpolated],
                  res.oneHole != null && [tr("On one hole"), pct(res.oneHole), null, res.oneHole >= 0.25 ? "high" : res.oneHole >= 0.05 ? "some" : null, null, res.oneHole], /* TASKS.csv #4217 */
                  res.runsIn != null && res.runsAt != null && [tr("Runs in / at cut-off"), num(`${res.runsIn} / ${res.runsAt} m`), null, res.thick ? "some" : null], /* #4217 */
                ]} />
                {lastShell.params.searchAlong && (({ rec, old }) => <>{/* #5990 */}
                  {old && <div role="status" data-along-stale={old} style={{ ...amber, fontWeight: 600 }}>{staleText(rec, old)}</div>}
                  <NotForTonnes /></>)({ rec: lastShell.params.searchAlong, old: alongStale(lastShell.params.searchAlong, generatedSurfaces) })}
                {lastShell.params.reachLimit?.holeSpacingM > 0 && <div style={muted} data-reach="">{tr("Kept within {r} m of its grade.", { r: Math.round(lastShell.params.reachLimit.fromCompositesAtCutoffM) })}</div>}{/* #5852 */}
                {lastShell.params.reachLimit?.runAtCutoffM != null && (({ fromCompositesAtCutoffM: r, runAtCutoffM: t }) => <div style={amber} data-run-reach="">{r !== t /* 1.5 cells, or half the search */ ? tr("No hole spacing: kept within {r} m of its grade.", { r }) : tr("No hole spacing: kept within {r} m of its grade, the length of the runs in the holes.", { r })}</div>)(lastShell.params.reachLimit)}{/* #5852 */}
                {res.partly && <div style={amber}>{tr("Partly closed at its search or reach limit: volume depends on it.")}</div>}{/* #5540 */}
                {res.insideLow && <div role="status" data-inside-low="" style={amber}>{res.thick || res.finer /* #5521 */ ? tr("Under half are inside: the cells are coarser than the runs.") /* #4217 — the run's own diagnosis */ : tr("Under half are inside: check the cut-off.")}</div>}{/* TASKS.csv #4124 (#4107 sweep) — only a colour said it; geoML's shell says it in words */}
                {res.finer && !(res.finer.cell === cellRuns && (res.finer.cellHeight ?? null) === heightRuns) && <button type="button" data-finer-cells="" className="gs-btn gs-btn--sm" style={{ alignSelf: "flex-start" }} onClick={() => { setNumericCellSize(res.finer.cell); setNumericCellHeight(res.finer.cellHeight ?? ""); setNumericBudgetHint(null); }}>{tr("Use {n} m cells", { n: res.finer.cellHeight ? `${res.finer.cell} × ${res.finer.cell} × ${res.finer.cellHeight}` : res.finer.cell /* #5544 */ })}</button>}{/* #5521 */}
              </>),
                after: <ResultSquares surface={lastShell} panel={panel} first={{ id: "blocks", Icon: Box, label: tr("Blocks"), title: tr("Add as block model"), onClick: addShellBlocks }} more={res && (res.okCounts || implicitSurfaces.some((x) => x.type === "imported")) && <>
              {res.okCounts && <MoreFold summary={tr("Details")} data-ok-counts="" style={{ ...muted, marginBottom: 0 }}>{tr("{kriged} block(s) kriged{v}{v2}{v3}.", { kriged: (res.okCounts.kriged || 0).toLocaleString(), v: res.okCounts.exact ? tr(", {exact} on a composite", { exact: res.okCounts.exact.toLocaleString() }) : "", v2: res.okCounts.negativeWeights ? tr(", {negativeWeights} with a negative weight", { negativeWeights: res.okCounts.negativeWeights.toLocaleString() }) : "", v3: res.okCounts.fallbackIdw ? tr(", {fallbackIdw} fell back to IDW² (their kriging system had no unique solution)", { fallbackIdw: res.okCounts.fallbackIdw.toLocaleString() }) : "" })}{res.okCounts.clampedLow ? ` ${tr("{n} kriged grade(s) below their samples were set to the lowest.", { n: res.okCounts.clampedLow.toLocaleString() })}` : ""}{res.okCounts.clampedHigh ? ` ${tr("{n} kriged grade(s) above their samples were set to the highest.", { n: res.okCounts.clampedHigh.toLocaleString() })}` : ""}</MoreFold>}{/* TASKS.csv #4112 — a kriged shell says what the kriging did, as Estimation does (its words as there) */}
              <DomainUpdateSection ctx={{ implicitSurfaces, implicitMeshesRef, implicitGroupRef, originRef, setImplicitSurfaces, setNotices, assays, assayElements, collars, survey, desurveyMethod, numericIncludeQAQC, numericCompositeLength, numericMinCoverage, numericCellSize: cellRuns, cellHeight: plan?.height, plannedCell: cellAuto ? () => plannedShellCell(cellAsk) : null /* #5968: the shell's own rule */, numericMaxBlocks }}
                symbol={sym} cutoff={numericCutoff} iso={shellEnvIso} isAssay={!numSrc && symbols.includes(sym)} style={{ marginBottom: 0, fontSize: "var(--font-size-sm)" }}
                fieldStyle={miniField} selectStyle={smallSel} buttonStyle={{ ...pBtn, marginBottom: 0 }} />{/* TASKS.csv #3673 phase 2 */}
                </>} /> }}
              fineTune={<AdvancedFold changes={changed} summary={tr("Fine-tune…")} style={{ marginBottom: 0 }} data-fine-tune="shell" note={cap && <span title={cap.why}>{tr("Cap")} {num(`${numericCapValue} ${cutUnit}`)}</span> || ""}>
        <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              <Head>{tr("Grid")}</Head>
              {(() => { /* TASKS.csv #3062 — a flat, thin body (a seam, a palaeochannel, a laterite): the cell height on its own and a flat search, as Estimation's (#2418); a structural trend shapes both instead */
                const reach = Number(numericFlatReach), flat = !gt && reach > 0 && numericSearchRadius > 0 && reach < numericSearchRadius;
                return <>
                  <Pair>
                    <Field label={tr("Pad (m)")} title={tr("Extends the grid past the outermost sample so the shell can close beyond the last hole")}><NumberInput min="0" value={numericPadding} onChange={(v) => setNumericPadding(v)} style={box} /></Field>
                    <Field label={tr("Cell height (m)")} title={gt ? tr("Under the trend \"{name}\" the cell is a cube in its frame (see below); clear the trend to set a cell height.", { name: gt.name }) : tr("The block height on its own, for a flat, thin body: a seam, a palaeochannel, a laterite. Blank = the same as the cell size (cubic).")}><NumberInput min="0.25" allowEmpty value={gt || numericCellHeight === "" || numericCellHeight == null ? null : numericCellHeight} disabled={!!gt} placeholder={gt ? tr("trend") : heightRuns && heightRuns !== cellRuns ? String(heightRuns) : tr("cubic")} onChange={(v) => { setNumericCellHeight(v == null ? "" : v); setNumericBudgetHint(null); }} style={box} aria-label={tr("Cell height (m)")} /></Field>
                    {follow ? <Field label={tr("Across it (m)")} title={tr("The reach across the surface. Blank: one sixth of the search")}><NumberInput min="0" allowEmpty value={along.typedAcrossM} placeholder={numericSearchRadius > 0 ? String(Math.round(numericSearchRadius / 6)) : ""} onChange={along.setAcrossM} style={box} aria-label={tr("Across it (m)")} /></Field> /* #5990 */
                    : <Field label={tr("Vertical reach (m)")} title={gt ? tr("The structural trend \"{name}\" shapes the search; clear it in 3D Modelling → Model settings to type a flat search here.", { name: gt.name }) : tr("Flatten the search: the reach up and down from a block, with the search radius across. Blank = a sphere of the search radius.")}><NumberInput min="0" allowEmpty value={gt || numericFlatReach === "" || numericFlatReach == null ? null : numericFlatReach} disabled={!!gt} placeholder={gt ? tr("trend") : tr("sphere")} onChange={(v) => { setNumericFlatReach(v == null || !(v > 0) ? "" : v); setNumericBudgetHint(null); }} style={box} aria-label={tr("Vertical reach (m)")} /></Field>}
                    {/* TASKS.csv #625 — the block budget (grid cells the shell may use). Runs in a background worker with progress and Cancel. */}
                    <Field label={tr("Block budget")} title={tr("How many grid cells the shell may use. Remembered on this computer.")}>
                      <select value={numericMaxBlocks} onChange={(e) => { setNumericMaxBlocks(Number(e.target.value)); setNumericBudgetHint(null); }} style={box} aria-label={tr("Grade shell block budget")}>
                        {/* TASKS.csv #3581 — up to 50 million; one this computer's memory cannot take is listed, disabled, with the reason */}
                        {BLOCK_BUDGETS.map((b) => { const ok = shellBudgetOk.has(b); return <option key={b} value={b} disabled={!ok}>{ok ? `${b / 1e6} M · ${tr(gradeShellBudgetNote(b))}` : tr("{b} blocks: needs about {mb} MB, more than this computer can spare ({max} MB)", { b: b.toLocaleString(), mb: gradeShellBudgetMB(b).toLocaleString(), max: fetchBudgetMB(ramGB).toLocaleString() })}</option>; })}
                      </select>
                    </Field>
                  </Pair>
                  {!gt && reach > 0 && !flat && <div style={amber}>{numericSearchRadius > 0 ? tr("Less than the search radius, or it is a sphere.") : tr("A flat search needs a search radius.")}</div>}
                  {!gt && (() => { const an = anisotropyFor(getProjectToken().key, numericSymbol); return an && an.flat && !(flat && Math.round(an.acrossM) === Number(numericSearchRadius) && Math.round(an.downholeM) === reach) ? <div role="note" style={muted}>{/* TASKS.csv #3499 — the Variogram tool's anisotropy, offered, never applied by itself */}{tr("The Variogram tool found {b} m of continuity across the holes and {a} m down them: a flat search fits.", { a: Math.round(an.downholeM), b: Math.round(an.acrossM) })}{" "}{tr("A cell height of {h} m (a quarter of the downhole range) goes with it.", { h: cellHeightFromRange(an.downholeM) })}{" "}<button type="button" onClick={() => { setNumericSearchRadius(Math.round(an.acrossM)); setNumericFlatReach(Math.round(an.downholeM)); setNumericCellHeight(cellHeightFromRange(an.downholeM)); /* TASKS.csv #3508 */ }} className="gs-btn gs-btn--sm">{tr("Use it as the flat search")}</button></div> : null; })()}
                </>;
              })()}
              {/* TASKS.csv #2882 — after a refitted run: the budget that keeps the default cell, one click away */}
              {numericBudgetHint?.advice && (
                <div role="status" style={{ ...muted, border: "1px solid var(--color-border)", borderRadius: 5, padding: "6px 7px" }}>{tr("A {b}-block budget ({cost}) keeps the default {cs} m cells here.", { b: numericBudgetHint.budget.toLocaleString(), cost: tr(gradeShellBudgetNote(numericBudgetHint.budget)), cs: numericBudgetHint.cell })}<div style={{ ...row, marginTop: 5 }}>
                    <button type="button" onClick={() => { setNumericMaxBlocks(numericBudgetHint.budget); if (!cellAuto) setNumericCellSize(numericBudgetHint.cell); setNumericBudgetHint(null); }} className="gs-btn gs-btn--sm">{tr("Use {b} blocks", { b: numericBudgetHint.budget.toLocaleString() })}</button>
                  </div>
                </div>
              )}
              <Head>{tr("Samples")}</Head>
              <Pair>
                <Field label={tr("Composite (m)")} title={tr("Raw assays are averaged to this length first")}><NumberInput min="0.1" allowEmpty placeholder={tr("none")} value={numericUseComposites ? numericCompositeLength : null} onChange={(v) => { setNumericUseComposites(v != null); if (v != null) setNumericCompositeLength(v); }} style={box} /></Field>
                {/* TASKS.csv #262 — minCoverage was hardcoded at 0.5 here with no way to tighten it. */}
                {numericUseComposites && <Field label={tr("Min coverage (%)")} title={tr("The least share of a composite that assays must cover for it to be used")}><NumberInput step="1" min="0" max="100" value={Math.round(numericMinCoverage * 100)} onChange={(v) => setNumericMinCoverage(v / 100)} style={box} /></Field>}
                {/* TASKS.csv #259 — high-grade capping: uncapped, a single bonanza assay drove IDW² across its whole search neighbourhood. */}
                <Field label={tr("Cap ({unit})", { unit: cutUnit })} title={tr("Caps every raw assay before compositing. Empty: no cap.")}><NumberInput min="0" placeholder={tr("none")} allowEmpty value={Number.isFinite(numericCapValue) ? numericCapValue : null} onChange={(v) => setNumericCapValue(v == null ? NaN : v)} style={box} /></Field>
                {/* TASKS.csv #258 — minSamples counts sample POINTS: one hole composited at 2 m supplies ~25 of them inside a 50 m radius, so it can never express "at least two holes must see
                    this cell". This can. */}
                <Field label={tr("Min holes")} title={tr("A cell is estimated only if samples from at least this many different holes fall within its search radius. 1 lets a single hole fill a whole sphere; 2 or 3 is usual.")}><NumberInput min="1" step="1" value={numericMinHoles} onChange={(v) => setNumericMinHoles(Math.round(v))} style={box} /></Field>
              </Pair>
              {numericUseComposites && !numSrc && <GeochemCompositingNote symbol={sym} length={numericCompositeLength} minCoverage={numericMinCoverage} cap={numericCapValue} unitLabel={gradeUnitLabel(sym, unit)} button
                onUse={(g) => { setNumericCompositeLength(g.length); setNumericMinCoverage(g.minCoverage); setNumericCapValue(g.cap ?? NaN); }} />}{/* TASKS.csv #2224 */}
              {!numSrc && <GradeShellUnsampled View={UnsampledColumn} assays={assays} collars={collars} symbol={numericSymbol || assayElements[0]?.symbol} assayElements={assayElements} inArea={modelArea === "checked"} visibleHoles={visibleHoles} includeQAQC={numericIncludeQAQC} layers={layers} customLayers={customLayersAll} /* #2721 */ />}{/* TASKS.csv #2417 / #2542 */}
              {/* TASKS.csv #266 — QC inserts were excluded from Best Intercepts / Compositing / Grade Statistics but reached the grade shell unfiltered. */}
              <Tick checked={numericIncludeQAQC} onChange={setNumericIncludeQAQC} title={tr("Standards, blanks and duplicates, found by their hole name")}>{tr("Include QC samples")}</Tick>
              <Head>{tr("Method")}</Head>
              {/* TASKS.csv #87 — one shared method table (estimation.js) drives this list and GradeEstimationModal's, so the grade shell and the block model can never offer different methods
                  or mean different things by the same method id. */}
              <Field label={tr("Interpolation")} title={tr(ESTIMATION_METHODS.find((m) => m.id === numericMethod)?.blurb || "")}>
                <select value={numericMethod} onChange={(e) => setNumericMethod(e.target.value)} aria-label={tr("Method")} style={box}>
                  {ESTIMATION_METHODS.map((m) => <option key={m.id} value={m.id}>{tr(m.label)}</option>)}
                </select>
              </Field>
              {numericMethod === "ok" && ( /* TASKS.csv #1015 — the block model modal's variogram inputs, here too */
                <div title={tr("Blank = fitted to the composites when you run; with a trend, the range is along its major axis.")}><Pair>
                  <Field label={tr("Variogram model")}><select value={follow ? "exponential" : numericVariogram.model} disabled={follow} onChange={(e) => setNumericVariogram((v) => ({ ...v, model: e.target.value }))} style={box} aria-label={tr("Variogram model")} title={numericVariogram.model === "gaussian" ? tr("Gaussian: nugget at least 1% of the sill.") : undefined /* TASKS.csv #4111 */}>
                      <option value="spherical">{tr("Spherical")}</option><option value="exponential">{tr("Exponential")}</option><option value="gaussian">{tr("Gaussian")}</option>
                    </select></Field>
                  {[["nugget", tr("Nugget")], ["sill", tr("Sill (total)")], ["range", tr("Range (m)")]].map(([k, l]) => (
                    <Field key={k} label={l}><NumberInput min="0" allowEmpty value={numericVariogram[k] === "" || numericVariogram[k] == null ? null : numericVariogram[k]} placeholder={tr("fit")} onChange={(v) => setNumericVariogram((x) => ({ ...x, [k]: v == null ? "" : String(v) }))} style={box} aria-label={tr("Variogram {l}", { l })} /></Field>
                  ))}
                </Pair>{follow && <div style={{ ...muted, marginTop: 5 }}>{tr("Along a surface the model is exponential. The range is along it; across it, one sixth.")}</div>}</div>
              )}
              <Head>{tr("Edges")}</Head>
              {own && shellMode !== "tight" && <Pair>{/* TASKS.csv #3673 — the envelope's */}
                <Field label={tr("Probability")} title={`${tr("The share of neighbouring composites at or above the cut-off where the surface is drawn: lower takes in more dilution, higher keeps closer to the good intervals (0.3 to 0.7).")}${shellSampleSpacing?.medianM > 0 ? ` ${tr("The envelope reaches {a} m along the plane, {b} m across and {c} m through it, from the {s} m sample spacing. The Search box is the tight shell's.", { s: Math.round(shellSampleSpacing.medianM), a: Math.round(ENVELOPE_RANGES.major * shellSampleSpacing.medianM), b: Math.round(ENVELOPE_RANGES.semi * shellSampleSpacing.medianM), c: Math.round(ENVELOPE_RANGES.minor * shellSampleSpacing.medianM) })}` : ""}`}>
                  <NumberInput min="0.3" max="0.7" step="0.05" value={shellEnvIso} onChange={(v) => setShellEnvIso(v)} style={box} aria-label={tr("Envelope probability")} /></Field>
              </Pair>}
              {/* TASKS.csv #3655 — Auto's tight areas, by default along the plane of the composites at the cut-off (Tight and Trend set it themselves) */}
              {own && shellMode === "auto" && <Tick checked={shellPlaneSearch} onChange={setShellPlaneSearch} title={tr("Searches each drilled area along the plane of its composites at or above the cut-off, so the shell follows them instead of swelling round single holes. Areas with under 30 such composites or 4 holes keep the sphere.")}>{tr("Search along the grade's plane")}</Tick>}
              {/* TASKS.csv #803 — the same "Cut at topography" setting as the GemPy pane: the shell closes on the ground. #3580 — with no terrain the run cuts at the collar surface (#2634): the
                  box says what the run does, as Model settings' does */}
              <Tick checked={clipToTopo && atSurface} disabled={!atSurface} onChange={setClipToTopo} title={terrain ? tr("The shell ends at the terrain surface as a closed solid. Same setting as \"Cut at topography\".") : tr("No terrain loaded: the shell ends at the ground interpolated between the collars, raised over every sample so no drilled rock is cut. Load one in Maps > Terrain. Same setting as \"Cut at the collar surface\".")}>{terrain || !atSurface ? tr("End at the terrain") : tr("End at the collar surface")}</Tick>
              {/* TASKS.csv #257 — OFF by default. With this on, every grid node with no sample in range reads as below cutoff and the shell closes halfway to it: that wall is the SEARCH RADIUS,
                  not a grade boundary, and its volume scales as R³ while looking converged and stable. */}
              <Tick checked={numericCloseShell} onChange={setNumericCloseShell} title={tr("Off (default): the shell stays open where the data runs out, without volume. On: sealed at its search or reach limit, not a grade boundary, so its volume is assumed, not measured; at the search radius, doubling it can multiply the volume by up to eight.")}>{tr("Close at the search radius")} <span style={{ color: "var(--color-warn-text)" }}>{tr("(volume assumed)")}</span></Tick>
        </div>
              </AdvancedFold>} />
          );
        })()}

        </>)}
  </>);
}
