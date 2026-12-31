// TASKS.csv #5944 — one block model in the Block models panel (moved out of GeophysicsModule.jsx, where each model had seven small icons and no words)
import React, { useEffect, useMemo, useRef, useState } from "react";
import { gradeUnitLabel } from "../lib/geochemColumns.js";
import { withSetColumns } from "../lib/estimateSet.js";
import { saveFile, safeFileName } from "../lib/desktop.js";
import NarrowRangeNote from "./NarrowRangeNote.jsx";
import { blockModelCsvText, blockModelParamLines, isGeomlSpread } from "../lib/blockModelExport.js";
import { crsText, stampLines, withStamp, stampBeside, stampPlacement } from "../lib/provenance.js";
import { version as APP_VERSION } from "../../package.json";
import { t as tr } from "../lib/i18n.js";
import { parseGradeLabel } from "../lib/voxelProperty.js";
import { AskUnseen, BandBadge, SameCells, VoxelRangeRow } from "../modules/viewer/ViewerPartsLate.jsx";
import HeightsRecord from "./GradeEstimationHeightsRecord.jsx";
import AlongRecord, { NotForTonnes } from "./AlongRecord.jsx"; // TASKS.csv #5990
import CheckRecord from "./GradeEstimationCheckRecord.jsx"; // TASKS.csv #5987
import { Dcip3dLines } from "./Dcip3dCard.jsx"; // TASKS.csv #5984
import { isTargetModel } from "../lib/targetModel.js";
import { writtenModel } from "../lib/viewer/geomath.js";
import UnmeasuredChoice from "./UnmeasuredChoice.jsx";
import { asksFirst } from "../lib/stripes.js"; // TASKS.csv #5877
import { sensorsInRock } from "../lib/sensorsInRock.js"; // TASKS.csv #6083
import SeenBody from "./InversionSeen.jsx"; // TASKS.csv #5877
import { usePrompt } from "./usePrompt.jsx";
import { offersGradeTonnage } from "../lib/gradeTonnage.js";
import { fileLabel, isOldSgrid, offersTopTerrain, statedProperty } from "../lib/modelSource.js"; // TASKS.csv #5992
import { askConfirm } from "../lib/confirmDialog.js";
import { ArrowDownToLine, Box, ChevronDown, ChevronRight, Download, Eye, EyeOff, FileBarChart2, PackageOpen, Palette, Scale, Trash2, ZoomIn } from "./icons.js";
import { RowPick, Squares } from "./tileParts.jsx";
import VoxelLegendEditor from "./VoxelLegendEditor.jsx";
import { sigFigs } from "./blockModelActions.js";
import { onAsked, takeAsked } from "../lib/blockModelLinks.js";
import { modelBins } from "../lib/modelBins.js";
import { isTurned, turnedText } from "../lib/turnedBlocks.js";
import { modelListName } from "../lib/modelListName.js";
import { lazyModal } from "../lib/lazyModal.jsx";
import { metresOnlyDialog } from "../lib/metresOnlyLazy.js";

const GradeTonnageModal = lazyModal(() => import("./GradeTonnageModal.jsx"), metresOnlyDialog(() => tr("Grade-tonnage"))); // TASKS.csv #1052 — loaded when opened

// TASKS.csv #411 — see blockModelExport.js
async function exportBlockModelCSV(whole, epsg, names = "datamine", stampChoice = "auto") {
  const model = writtenModel(whole); // #5863
  const csv = await blockModelCsvText(model, names); // names: #979; #1041 — written straight from the cells, in chunks
  const stamp = stampLines({ tool: "Block model export", version: APP_VERSION, epsg, params: blockModelParamLines(model, names) }); // #529 — version + CRS; names: the value column as the CSV names it (#4677)
  const base = safeFileName(model.name || "block_model", "block_model").slice(0, 80); // TASKS.csv #1214 — "45.5m" read 455m
  if (stampPlacement(stampChoice, names) === "beside") { // #1061 — a clean CSV and its notes, in one .zip
    const { buildZip } = await import("../lib/shapefile.js");
    const enc = new TextEncoder();
    const zip = buildZip(stampBeside(csv, stamp, base).map((f) => ({ name: f.name, data: enc.encode(f.text) })));
    saveFile({ suggestedName: `${base}.zip`, threeD: false, filters: [{ name: "Zip (CSV + provenance)", extensions: ["zip"] }], content: zip });
    return;
  }
  saveFile({ suggestedName: `${base}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: withStamp(csv, stamp), encoding: "text" });
}
// TASKS.csv #798 — the block model as a VTK file for ParaView / PyVista (lib/vtkExport.js)
async function exportBlockModelVTK(model, epsg) {
  const { blockModelToVtk } = await import("../lib/vtkExport.js");
  const { bytes } = blockModelToVtk(writtenModel(model), `v${APP_VERSION} | ${crsText(epsg)}${model.property ? `, ${model.property}` : ""}${model.params?.coarsenedFrom ? ` | block-averaged ${model.params.coarsenedFrom.factors.join("x")} on import` : ""}`); // #1095
  saveFile({ suggestedName: `${String(model.name || "block_model").replace(/[^\w\- ]/g, "").slice(0, 80)}.vtk`, threeD: true, filters: [{ name: "VTK (legacy)", extensions: ["vtk"] }], content: bytes /* #1040 bytes */ });
}
// TASKS.csv #711 — what an imported volume's values can be (the units the rest of the app uses)
// TASKS.csv #1779 (review #1646, Kodiak) — chargeability in both conventions: the integral Mx in ms (SJ Geophysics and many contractors:
// "Mx (in ms): calculated apparent chargeability") beside mV/V; the legend, the section key and the exports carry whichever is chosen
const VOXEL_PROPERTIES = ["Conductivity (S/m)", "Resistivity (ohm·m)", "Chargeability (mV/V)", "Chargeability (ms)", "Susceptibility (SI)", "Susceptibility (×10⁻³ SI)" /* #2667 — KT-10 / KT-20 / SM-30 logs */, "Density (g/cc)", "Density contrast (g/cc)"];
// TASKS.csv #5944 — a card per block model: its name, what it is and its eye on one line; open, everything it can do, each button with its word
export default function BlockModelCard({ open, onOpen, withSet = false /* #3014 part c */, others = null, model, onUpdate, onRemove, onEvaluate, onNewer = null /* #6117 */, onExportPackage, getEpsg, csvNames = "datamine", stampChoice = "auto", epsg = null, onShell = null, onTerrain = null, onReciprocal = null /* #3809 */, onZoom = null, extra = null, linked = true }) {
  const [askPrompt, promptEl] = usePrompt(); // TASKS.csv #1779 — window.prompt throws in Electron
  const [gtOpen, setGtOpen] = useState(false); // TASKS.csv #1052
  const [displayOpacity, setDisplayOpacity] = useState(model.opacity ?? 0.85);
  const [legendOpen, setLegendOpen] = useState(false), [askHoles, setAskHoles] = useState(false); // askHoles: #5877
  const box = useRef(null);
  // TASKS.csv #1417, #1593 — the 3D View's palette link: this card opens with its legend, comes into view and is outlined briefly
  useEffect(() => linked ? onAsked(() => {
    if (takeAsked("legend", (id) => String(id) === String(model.id)) == null) return;
    onOpen(true); setLegendOpen(true);
    setTimeout(() => {
      const el = box.current; if (!el) return;
      el.scrollIntoView({ block: "start", behavior: "smooth" });
      el.style.outline = "2px solid var(--color-accent)";
      setTimeout(() => { el.style.outline = ""; }, 1800);
    }, 120);
  }) : undefined, [model.id, linked]); // linked: false in a list the link does not lead to (3D Modelling's Model tab is there beside the Block models panel, #5689)
  const opacityDebounceRef = useRef(null);
  // Debounced, as the range is: the 3D view rebuilds the whole model on any change of it
  const onOpacityInput = (v) => {
    setDisplayOpacity(v);
    if (opacityDebounceRef.current) clearTimeout(opacityDebounceRef.current);
    opacityDebounceRef.current = setTimeout(() => onUpdate(model.id, { opacity: v }), 150);
  };
  useEffect(() => { setDisplayOpacity(model.opacity ?? 0.85); }, [model.opacity]);
  // TASKS.csv #404 — estimated / support-index models were labelled "CSV"; they now say what they are,
  // and hovering the label shows the parameters that produced them.
  // #1842 — a model of named units (solids from surfaces, a GemPy block) is not a CSV and its codes are not grades
  const categorical = !!model.valueLabels;
  const sourceLabel = categorical && (model.source === "surfaces" || model.source === "gempy") ? tr("Modelled units") : fileLabel(model.source) /* #5991, #5992 */ ? fileLabel(model.source) : model.source === "simpeg" ? "SimPEG"
    : String(model.source || "").startsWith("estimate-") ? tr("Estimate") : String(model.source || "").startsWith("support-index-") ? tr("Support index")
    : model.source === "kriging-variance" ? tr("Kriging variance") : model.source === "geoml" ? "geoML" : model.source === "gempy-ensemble" ? tr("Realizations") /* #5944 — GeoStrix made it: it was "CSV" */ : model.source === "calc" ? tr("Calculated") /* #3596 */ : "CSV"; // #1418 — kriging variance / geoML were "CSV"
  const p = model.params;
  const paramsTitle = p && p.tool === "Grade estimation"
    ? `${p.tool}: ${p.element}, ${p.method}, ${p.cellSizeM} m cells, search ${p.searchRadiusM} m${p.searchRadiusWasUnlimited ? " (unlimited)" : ""}, ${p.minSamples}-${p.maxSamples} samples, min ${p.minHoles} holes, ${p.composited ? `${p.compositeLengthM} m composites (min coverage ${Math.round((p.minCoverage || 0) * 100)}%)` : "raw intervals"}, cap ${p.capValue ?? "none"}, QAQC ${p.includeQAQC ? "included" : "excluded"}${p.domain ? `, domain ${p.domain}${p.restrictToDomain ? " (restricted)" : ""}` : ""}${p.searchTrend?.name ? `, trend "${p.searchTrend.name}"${p.searchTrend.ellipsoidM ? ` (ellipsoid ${p.searchTrend.ellipsoidM.map((v) => +Number(v).toFixed(2)).join(" : ")})` : ""}` : ""}${p.samplesFrom && p.samplesFrom !== "every hole" ? `, samples from the ${p.samplesFrom}` : ""}${p.gridFrom ? `, grid: ${p.gridFrom}` : ""}, desurvey ${p.desurveyMethod}, ${p.samplePoints} sample points, ${p.generatedAt}${p.value ? `. Values: ${p.value}` : ""}. Not a Mineral Resource estimate.`
    : undefined;
  // #5944 — a model of the realizations knows what it holds
  const own = model.source !== "gempy-ensemble" ? null : /^Entropy/.test(model.name || "") ? tr("Entropy (bits), 0 where all agree") : tr("Share of realizations, 0 to 1");
  const shown = model.visible !== false, name = modelListName(model, others);
  const bins = useMemo(() => (open ? modelBins(model) : null), [open, model.cells, model.min, model.max, model.logScale, model.unmeasured]);
  return (
    <div ref={box} className="tl-card bm-card" data-voxel-id={model.id} /* #1417 */>
      {promptEl}
      <div className={open ? "sp-row sp-row--open" : "sp-row"}>
        <button type="button" data-btn-own="" className="sp-row-name" aria-expanded={open} title={name} onClick={() => onOpen(!open)}><span className="sp-two"><span dir="auto">{name}</span><small title={paramsTitle}>{sourceLabel} · {tr("{n} blocks", { n: model.cells.length.toLocaleString() })}{isTargetModel(model) && <>{" "}<BandBadge /></>}{/* #5955 — as a row of Targeting's old Voxel ranges said; under the name, which it cut short beside it */}</small></span></button>{extra}<AlongRecord params={model.params} tag />{/* #5990 */}<HeightsRecord params={model.params} tag />
        <button type="button" data-btn-own="" className="sp-row-icon" aria-pressed={shown} aria-label={tr("Show or hide {name}", { name: model.name })} title={tr("Show or hide {name}", { name: model.name })} onClick={() => onUpdate(model.id, { visible: !shown })}>{shown ? <Eye size={15} /> : <EyeOff size={15} />}</button>
        <span className="sp-row-more" aria-hidden="true" onClick={() => onOpen(!open)}>{open ? <ChevronDown size={14} /> : <ChevronRight size={14} className="sp-flip" />}</span>
      </div>
      <NarrowRangeNote of={model} />
      {isOldSgrid(model) && <small data-old-sgrid="" style={{ color: "var(--color-warn-text)" }}>{tr("Too thick on slopes: import the file again.")}</small>}{/* #5995 */}
      {sensorsInRock(model) && <small data-in-rock="" style={{ color: "var(--color-warn-text)" }}>{tr("Sensors were inside its rock: run it again.")}</small>}{/* #6083 */}
      {isTurned(model) && <small data-turned="" style={{ color: "var(--color-warn-text)" }}>{turnedText(model)}</small>}{/* TASKS.csv #5304 */}
      {!open && <SameCells model={model} others={others} onUpdate={onUpdate} />}{/* open: the range says it */}
      {open && <>
        {/* TASKS.csv #711 — an OMF / UBC volume names no property or unit: the user says what the values are (stored as model.property). #1786 — every block model of values */}
        {!categorical && <div className="bm-line"><span>{tr("Values are")}</span>
          <RowPick value={model.params?.declaredGrade && !model.property ? "__grade" /* #2667 */ : VOXEL_PROPERTIES.includes(model.property) ? model.property : statedProperty(model) ? "__other" : ""} aria-label={tr("What the values of \"{name}\" are", { name: model.name })}
            onChange={async (e) => { const v = e.target.value;
              // TASKS.csv #2667 — a grade: its element and unit (Grade-tonnage then offered on a CSV model); a property chosen after one drops it
              if (v === "__grade") { askPrompt(tr("Which element and unit are the values? (e.g. Cu ppm, Au g/t, Fe %)"), model.params?.declaredGrade ? `${model.params.element} ${model.params.unit}` : "", (txt) => { const g = parseGradeLabel(txt); if (g) onUpdate(model.id, { property: null, propertyChosen: true, params: { ...(model.params || {}), element: g.element, unit: g.unit, declaredGrade: true } }); }); return; }
              if (model.params?.declaredGrade) { const { element: _e, unit: _u, declaredGrade: _d, ...rest } = model.params; onUpdate(model.id, { params: rest }); }
              if (v === "__other") { askPrompt(tr("What are the values (property and unit)?"), model.property || "", (other) => { if (other && other.trim()) onUpdate(model.id, { property: other.trim(), propertyChosen: true }); }); return; }
              // TASKS.csv #3809 (Scottie Gold) — 'Resistivity' on a conductivity model (a .con, 0.0000086 to 11.1 S/m) only renamed it: asked first, with the 1 / x copy named
              const flip = (/^Conductivity/.test(model.property || "") && /^Resistivity/.test(v)) || (/^Resistivity/.test(model.property || "") && /^Conductivity/.test(v));
              if (flip && !await askConfirm(tr("These values are {from}; choosing {to} only renames them. To convert, use 'As {to2} (1 / x)' beside this list, which makes a copy. Rename anyway?", { from: model.property, to: v, to2: /^Resistivity/.test(v) ? tr("resistivity") : tr("conductivity") }))) return;
              onUpdate(model.id, { property: v || null, propertyChosen: true }); }}
            >
            {/* TASKS.csv #2067 (review #2013) — an estimate knows its element and unit (params): said here, not set as property, which would
                rename its export column (lib/blockModelExport.js) */}
            <option value="">{!model.property && model.params?.element && !model.params?.declaredGrade ? (model.params.unit ? tr("{el} ({unit}), from the estimate", { el: isGeomlSpread(model) ? `${model.params.element} P90 − P10` : model.params.element, unit: gradeUnitLabel(model.params.element, model.params.unit) /* #3286 (3) */ }) : tr("{el}, from the estimate", { el: isGeomlSpread(model) ? `${model.params.element} P90 − P10` : model.params.element })) : own || tr("Not stated (the file names no unit)")}</option>
            {VOXEL_PROPERTIES.map((v) => <option key={v} value={v}>{tr(v)}</option>)}
            <option value="__grade">{model.params?.declaredGrade ? tr("{el} ({unit}), a grade", { el: model.params.element, unit: model.params.unit }) : tr("A grade (element, unit)…")}</option>{/* #2667 */}
            <option value="__other">{statedProperty(model) && !VOXEL_PROPERTIES.includes(model.property) ? model.property : tr("Other…")}</option>
          </RowPick>
          {onReciprocal && /^(Conductivity|Resistivity)/.test(model.property || "") && <button className="gs-btn gs-btn--sm" style={{ flexShrink: 0 }} type="button" onClick={() => onReciprocal(model)} title={tr("Adds a copy of this model at 1 / x (S/m conductivity to ohm·m resistivity, and back); the model itself is unchanged.")}>{/^Conductivity/.test(model.property) ? tr("As resistivity (1 / x)") : tr("As conductivity (1 / x)")}</button>}{/* TASKS.csv #3809 */}
        </div>}
        <SeenBody model={model} onUpdate={onUpdate} />{/* #5877 */}
        <UnmeasuredChoice model={model} onUpdate={onUpdate} />{/* #5863 */}
        <VoxelRangeRow bins={bins} model={model} onUpdate={onUpdate} onShell={onShell} others={others} />{/* #1780; others: #1808 */}
        <small>{tr("Range {min} to {max}", { min: sigFigs(model.min), max: sigFigs(model.max) })}</small>
        {model.params?.searchAlong && <><AlongRecord params={model.params} /><NotForTonnes /></>}{/* #5990 */}
        <CheckRecord params={model.params} />{/* #5987 */}
        <Dcip3dLines model={model} onUpdate={onUpdate} />{/* #5984 */}
        <label className="bm-line"><span>{tr("Opacity")}</span><span className="tl-slider"><input type="range" min={0.1} max={1} step={0.05} value={displayOpacity} style={{ "--at": `${(displayOpacity - 0.1) / 0.009}%` }} onChange={(e) => onOpacityInput(Number(e.target.value))} /></span><b dir="ltr">{Math.round(100 * displayOpacity)} %</b></label>
        <Squares items={[
          onZoom && { id: "zoom", Icon: ZoomIn, label: tr("Zoom"), onClick: () => onZoom(model) },
          { id: "legend", Icon: Palette, label: tr("Legend"), title: tr("Edit colour legend / range / classification"), on: legendOpen, onClick: () => setLegendOpen((v) => !v) },
          // TASKS.csv #323 — the model's value along every drillhole, as a downhole layer (strip log, 3D, CSV)
          onEvaluate && { id: "holes", Icon: ArrowDownToLine, label: tr("On holes"), title: tr("The model's value in every cell each hole crosses, as a downhole layer to compare with the logs"), onClick: () => (asksFirst(model) ? setAskHoles(true) : onEvaluate(model)) },
          // #1201 — a tonnage of conductivity is not a resource figure: not offered on a physical-property model
          offersGradeTonnage(model, { categorical, geophysProperty: (p) => VOXEL_PROPERTIES.includes(p) }) /* #1577, #1592 */ && { id: "tonnage", Icon: Scale, label: tr("Tonnage"), title: tr("Grade-tonnage table for \"{name}\"", { name: model.name }), onClick: () => setGtOpen(true) },
          // TASKS.csv #6117 — the model beside holes drilled after it, bench by bench
          onNewer && model.params?.element && !model.params.source && offersGradeTonnage(model, { categorical, geophysProperty: (p) => VOXEL_PROPERTIES.includes(p) }) && { id: "newer", Icon: FileBarChart2, label: tr("Newer holes"), onClick: () => onNewer(model) },
        ]} />
        {askHoles && asksFirst(model) && <AskUnseen part={asksFirst(model)} onSeen={model.cells.some((c) => !c.unmeasured) ? () => { setAskHoles(false); onEvaluate(model); } : null} onAll={() => { setAskHoles(false); onEvaluate({ ...model, unmeasured: "colour" }); }} />}
        {legendOpen && <VoxelLegendEditor model={model} onUpdate={onUpdate} />}
        <Squares items={[
          { id: "csv", Icon: Download, label: "CSV", title: csvNames === "micromine" ? tr("Export as block-model CSV (EAST, NORTH, RL, _EAST, _NORTH, _RL, value: Micromine names)") : tr("Export as block-model CSV (XC, YC, ZC, XINC, YINC, ZINC, value)"), onClick: async () => { const e = await getEpsg(); if (e) exportBlockModelCSV(withSet ? withSetColumns(model, others) : model, e, csvNames, stampChoice); } }, // TASKS.csv #411
          { id: "vtk", Icon: Box, label: "VTK", title: tr("Export as VTK for ParaView / PyVista (empty blocks are NaN)"), onClick: async () => { const e = await getEpsg(); if (e) exportBlockModelVTK(withSet ? withSetColumns(model, others) : model, e); } }, // TASKS.csv #798
          onExportPackage && { id: "zip", Icon: PackageOpen, label: "Zip", title: tr("Export for other software (zip): UBC mesh + model, .omf (Leapfrog, Micromine, Datamine), .obs observed / predicted data, GeoTIFF depth slices, provenance.txt"), onClick: () => onExportPackage(model) }, // TASKS.csv #328
          { id: "remove", Icon: Trash2, label: tr("Remove"), title: tr("Remove block model \"{name}\"", { name: model.name }), onClick: async () => { if (await askConfirm(tr("Remove \"{name}\"?", { name: model.name }) + " " + tr("Undo does not bring a block model back."))) onRemove(model.id); } },
        ]} />
        {/* TASKS.csv #1806 — an inversion mesh carries the topography as its air / ground boundary: a terrain from it, offline */}
        {onTerrain && offersTopTerrain(model) && (
          <button className="gs-btn gs-btn--block" type="button" onClick={() => onTerrain(model)} title={tr("Uses each column's top cell as a terrain, as fine as the mesh: samples without elevation sit on it and sections follow it.")}>{tr("Terrain from the model's top (offline)")}</button>
        )}
      </>}
      {gtOpen && <GradeTonnageModal model={model} epsg={epsg} onClose={() => setGtOpen(false)} />}
    </div>
  );
}
