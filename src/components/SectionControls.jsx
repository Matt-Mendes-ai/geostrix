// TASKS.csv #5950 (Matt, 2026-12-27: style A, built without drawings) — the Section window's controls, out of SectionWindow.jsx: three cards (Draw, View, Labels), each a row of choices with a
// small heading, the less-used ones folded per group as since #4070; then the line that shows only while a hole is planned or there is something to say; then the lines drawn. The drawing itself is
// SectionWindow's. s: the window's own state and actions, by the names they have there.
import React, { useLayoutEffect, useRef } from "react";
import { Pencil, Check, Undo2, X, Save, Crosshair } from "./icons.js";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
import SectionToolbarGroup from "./SectionToolbarGroup.jsx"; // TASKS.csv #4070
import { PickBox, StepBox } from "./tileParts.jsx";
import CalloutButtons from "./CalloutButtons.jsx"; // TASKS.csv #6063
import { colors } from "../lib/theme.js";
import { activateOnKey } from "../lib/a11y.js";
import { t as tr } from "../lib/i18n.js";
import { MAX_SECTION_VE } from "../lib/sectionVE.js";
import { FIT, zoomBy, zoomText, isFit, BUTTON_STEP } from "../lib/sectionZoom.js"; // TASKS.csv #4009
import { LABEL_KINDS, labelsPatch, labelsPatchAll } from "../lib/sectionLabelKinds.js"; // TASKS.csv #3968

const Box = ({ label, title, unit = null, size = null, children }) => <label className="tl-field" title={title}><span>{label}</span><div className="tl-box" dir="ltr" data-size={size || undefined}>{children}{unit && <i>{unit}</i>}</div></label>;
const Tick = ({ title, children, ...box }) => <label className="cp-tick" title={title}><input type="checkbox" {...box} /><span>{children}</span></label>;

function DrawCard({ s }) {
  const { data, report, drawing, planning, kindPick, setKindPick, unitPick, setUnitPick, outlineListId, lithoUnits, tagCodes, tagGroups, tagExplicit, pickName, pickExplicit, startDrawing, drawTip, undoPoint, drawPoints, finishContact, cancelDrawing, saveContacts, contacts, saved, snapOn, setSnapOn, projectSnaps, outlineOnPlane, setProjectSnaps, stepTo, inM, unitName, startPlanning, noAim } = s;
  const least = kindPick === "outline" ? 3 : 2, width = inM(data.section?.corridor, data.section);
  const card = useRef(null), held = useRef(null); // while a line is drawn the card keeps its size: the cards beside it stay where they are
  useLayoutEffect(() => { if (!drawing) held.current = { boxSizing: "border-box", minWidth: card.current.offsetWidth, minHeight: card.current.offsetHeight }; });
  return (
    <div ref={card} className="tl-card" data-section-group-row="draw" style={drawing ? held.current : undefined}>
      {!drawing ? <>
        {/* Unit picked BEFORE drawing starts — a contact is always a specific unit's upper contact, not a freeform name (see finishContact's comment). Falls back to a text box if this
            property has no litho data loaded yet (data.lithoUnits empty) rather than blocking the tool entirely. */}
        <PickBox label={tr("What to draw")} value={kindPick} onChange={(v) => { setKindPick(v); setUnitPick(""); }}
          options={[["contact", tr("Upper contact")], ["fault", tr("Fault")], ["string", tr("String")], ["outline", tr("Outline (closed, for a solid)")] /* TASKS.csv #570 */]} />
        {kindPick !== "contact" ? (
          <Box label={tr("Name")} size="name"><input value={unitPick} onChange={(e) => setUnitPick(e.target.value)} list={kindPick === "outline" ? outlineListId : undefined} placeholder={kindPick === "fault" ? tr("Fault name") : kindPick === "outline" ? tr("Body name (same on every section)") : tr("String name")} />
            {kindPick === "outline" && <datalist id={outlineListId}>{(data.outlineNames || []).map((n) => <option key={n} value={n} />)}</datalist>}{/* TASKS.csv #874 — names used on other sections */}</Box>
        ) : lithoUnits.length > 0 ? (
          <PickBox label={tr("Unit")} value={unitPick} onChange={(v) => setUnitPick(v)} short={pickName || tr("Unit…")}>
            <option value="">{tr("Unit…")}</option>
            {lithoUnits.map((u) => <option key={u} value={u}>{u}</option>)}
            {tagCodes.length > 0 && <optgroup label={tr("Modelling codes")}>{tagCodes.map((u) => <option key={`c:${u}`} value={u}>{u}</option>)}</optgroup>}
            {tagGroups.length > 0 && <optgroup label={tr("Groups")}>{tagGroups.map((u) => <option key={`g:${u}`} value={u}>{u}</option>)}</optgroup>}
            {tagExplicit.length > 0 && <optgroup label={tr("Explicit surfaces")}>{tagExplicit.map((u) => <option key={`e:${u}`} value={`e:${u}`}>{u}</option>)}</optgroup>}
          </PickBox>
        ) : (
          <Box label={tr("Unit")} size="name"><input value={unitPick} onChange={(e) => setUnitPick(e.target.value)} placeholder={tr("Unit name (no litho data loaded)")} /></Box>
        )}
        <button type="button" onClick={startDrawing} disabled={!unitPick || report} className="gs-btn gs-btn--sm" title={report ? tr("Switch to Working to draw.") : drawTip(kindPick, unitPick, pickName, pickExplicit)}>
          <Pencil size={14} /> {kindPick === "contact" && pickExplicit ? tr("Draw a line of {name}", { name: pickName }) /* TASKS.csv #884 */ : kindPick === "contact" ? tr("Draw upper contact") : kindPick === "fault" ? tr("Draw fault") : kindPick === "outline" ? tr("Draw outline") : tr("Draw string")}
        </button>
      </> : <>
        <button type="button" onClick={undoPoint} disabled={!drawPoints.length} className="gs-btn gs-btn--sm"><Undo2 size={14} />{" "}{tr("Undo point")}</button>
        <button type="button" onClick={finishContact} disabled={drawPoints.length < least} className="gs-btn gs-btn--sm"><Check size={14} />{" "}{tr("Finish")}</button>
        <button type="button" onClick={cancelDrawing} className="gs-btn gs-btn--sm"><X size={14} />{" "}{tr("Cancel")}</button>
      </>}
      <button type="button" onClick={saveContacts} disabled={!contacts.length && !drawing} className="gs-btn gs-btn--sm">
        <Save size={14} /> {saved ? tr("Saved ✓") : drawing && kindPick === "fault" ? tr("Save fault") /* #4224 (14) */ : tr("Save contacts")}
      </button>
      <SectionToolbarGroup id="draw" summary={tr("Draw options")}>
        <Tick checked={snapOn} onChange={(e) => setSnapOn(e.target.checked)} title={tr("A click within ≈ 12 px of a hole snaps to the unit's logged top (any boundary for faults / strings), else to the trace, at the hole's exact position (square marker)")}>{tr("Snap to holes")}</Tick>
        {snapOn && <Tick checked={projectSnaps || outlineOnPlane} disabled={outlineOnPlane} onChange={(e) => setProjectSnaps(e.target.checked)} title={tr("On: points snapped to a hole stay on this section's plane, so the cut follows what you draw. Off: they keep the hole's real position, off the section.")}>{tr("Keep snaps on the section")}</Tick>}
        {/* TASKS.csv #876 — step to the parallel section beside this one; #1131 — or move by exactly ± its buffer (a new parallel section, or the saved one there) */}
        <div className="sw-steps">
          <button type="button" onClick={() => stepTo({ id: data.id, step: -1 })} title={tr("Save your contacts, then open the parallel section to the right (looking from its start); one is made at the section spacing if none exists.")} className="gs-btn gs-btn--sm">‹</button>
          <button type="button" onClick={() => stepTo({ id: data.id, step: 1 })} title={tr("Save your contacts, then open the parallel section to the left (looking from its start); one is made at the section spacing if none exists.")} className="gs-btn gs-btn--sm">›</button>
          <button type="button" onClick={() => stepTo({ id: data.id, step: -1, by: "buffer" })} title={tr("Move the section {v} m to the right (one buffer width), as a new parallel section. Save your contacts first.", { v: width })} className="gs-btn gs-btn--sm">−{data.section?.corridor} {unitName(data.section)}</button>
          <button type="button" onClick={() => stepTo({ id: data.id, step: 1, by: "buffer" })} title={tr("Move the section {v} m to the left (one buffer width), as a new parallel section. Save your contacts first.", { v: width })} className="gs-btn gs-btn--sm">+{data.section?.corridor} {unitName(data.section)}</button>
        </div>
      </SectionToolbarGroup>
      {/* TASKS.csv #395 — a planned hole, clicked on the section */}
      {!planning && <button type="button" onClick={startPlanning} disabled={!!noAim || report} className="gs-btn gs-btn--sm" title={(report && tr("Switch to Working to draw.")) || noAim || tr("Click the collar (snapped to the ground profile when there is one), then the target — gives azimuth, dip and length for a new planned hole")}><Crosshair size={14} />{" "}{tr("Plan a hole")}</button>}
    </div>
  );
}

function ViewCard({ s }) {
  const { data, unitName, sendBuffer, setExtent, rlOffW, vExag, setVExag, zoom, setZoom, fonts, textFont, setTextFont, textScale, setTextScale, structOpacity, setStructOpacity, ribbonChoices, ribbonHidden, toggleRibbon, gradeLabelMode, setGradeLabelMode, interceptCutoffs, setInterceptCutoffs, holeWidth, setHoleWidth, patternCodes, patternsOn, setPatternsOn, stepTo, showModel, setShowModel, showSectionImages, setShowSectionImages, fitWhole, setFitWhole } = s;
  const fontTip = tr("Font and size of the text on the section (and in its exports)");
  const cutoffsOf = () => [...new Set([...(data?.points || []), ...(data?.assayBelow || [])].filter((r) => r.assay && !r.assay.pxrf).map((r) => r.assay.sym))];
  return (
    <div className="tl-card" data-section-group-row="view">
      <Box label={tr("Buffer ±")} unit={unitName(data.section)} title={tr("How far either side of the line holes and data are included; press Enter to redraw. Saved with the section.")}>
        <NumberInput min={1} step={5} value={data.section?.corridor ?? null} onChange={sendBuffer} aria-label={tr("Buffer ±")} /></Box>
      {/* TASKS.csv #4315 — the drawn extent; blank (the placeholder): Auto. #5950: the length is along the line, in the map's unit; the elevations are metres */}
      <span data-section-extent="" data-bent-off="" className="sw-row">
        {[["lengthM", "Length", data.section?.lengthM, 50], ["zTop", "Top", data.section?.zTop, 10], ["zBottom", "Bottom", data.section?.zBottom, 10]].map(([k, label, v, step]) => (
          <Box key={k} label={tr(label)} unit={k === "lengthM" ? unitName(data.section) : "m"}><NumberInput allowEmpty min={k === "lengthM" ? 1 : null} step={step} value={v == null ? null : k === "lengthM" ? v : v + rlOffW} placeholder={tr("Auto")} onChange={(n) => setExtent(k, n)} /></Box>))}
      </span>
      <Box label={tr("VE")} unit="×" title={tr("Vertical exaggeration — 1x is true scale")}><NumberInput min={0.1} max={MAX_SECTION_VE} step={0.5} value={vExag ?? null} onChange={(v) => setVExag(v)} /></Box>
      <div className="tl-field" role="group" aria-label={tr("Zoom")}><span>{tr("Zoom")}</span>
        <div data-zoom-controls="" className="tl-box tl-box--step" dir="ltr">{/* TASKS.csv #4009 */}
          <button type="button" data-btn-own="" onClick={() => setZoom(zoomBy(zoom, 1 / BUTTON_STEP))} disabled={isFit(zoom)} aria-label={tr("Zoom out")} title={tr("Zoom out")}>−</button>
          <span data-zoom-readout="" role="status">{zoomText(zoom)}</span>
          <button type="button" data-btn-own="" onClick={() => setZoom(zoomBy(zoom, BUTTON_STEP))} aria-label={tr("Zoom in")} title={tr("Zoom in (or the wheel); pan with the middle button or Space + drag")}>+</button>
          <button type="button" data-btn-own="" data-fit="" onClick={() => setZoom(FIT)} disabled={isFit(zoom)} title={tr("Fit the whole section (or double-click empty ground)")}>{tr("Fit")}</button>
        </div>
      </div>
      <SectionToolbarGroup id="view" summary={tr("View options")} align="right">
        <div className="tl-pair">
          <PickBox label={tr("Text")} name={tr("Section font")} title={fontTip} value={textFont} onChange={(v) => setTextFont(v)} options={fonts.map((f) => [f.stack, f.label])} />
          <PickBox label={tr("Text size")} name={tr("Section text size")} title={fontTip} value={String(textScale)} onChange={(v) => setTextScale(v)} short={`${Math.round(textScale * 100)}%`} options={[0.8, 1, 1.2, 1.4, 1.6, 2].map((v) => [String(v), `${Math.round(v * 100)}%`])} />
        </div>
        {(data?.points || []).some((r) => r.assay) && <PickBox label={tr("Grade labels")} title={tr("Grade labels: the highest single samples, or best intercepts (at the cut-off typed here, or this section's P90 when blank; up to 2 m dilution)")} value={gradeLabelMode} onChange={(v) => setGradeLabelMode(v)} options={[["samples", tr("Highest samples")], ["intercepts", tr("Best intercepts (m @ grade)")]]} />}{/* TASKS.csv #3860 */}
        {(data?.points || []).some((r) => r.assay) && gradeLabelMode === "intercepts" && <div className="tl-pair">{cutoffsOf().map((sym) => <Box key={sym} label={tr("{sym} cut-off", { sym })}><NumberInput allowEmpty min={0} value={interceptCutoffs[sym] === "" ? null : interceptCutoffs[sym] ?? null} placeholder={tr("{sym} cut-off (P90)", { sym })} onChange={(v) => setInterceptCutoffs((c) => ({ ...c, [sym]: v == null ? "" : String(v) }))} aria-label={tr("{sym} cut-off", { sym })} /></Box>)}</div>}
        <StepBox label={tr("Hole width")} title={tr("Width of the drillhole interval ribbons on the section, in pixels")} min={1} max={20} value={holeWidth} onChange={(v) => setHoleWidth(v)} />
        {data.planes?.length > 0 && <label className="sw-slide" title={tr("Opacity of the structure symbols on the section")}><span>{tr("Structures")}</span>
          <input type="range" min="0.05" max="1" step="0.05" value={structOpacity} onChange={(e) => setStructOpacity(e.target.value)} aria-label={tr("Opacity of the structure symbols on the section")} /></label>}
        {ribbonChoices.length > 1 && <details className="sw-ribbons">{/* #1700 */}
          <summary title={tr("Which interval layers draw as ribbons beside each hole (custom layers only when ticked)")}>{tr("Ribbons {n} of {m}", { n: ribbonChoices.filter((c) => !ribbonHidden(c.key)).length, m: ribbonChoices.length })}</summary>
          {ribbonChoices.map((c) => <Tick key={c.key} checked={!ribbonHidden(c.key)} onChange={() => toggleRibbon(c.key)}>{c.label}</Tick>)}
        </details>}
        {patternCodes.length > 0 && <Tick checked={patternsOn} onChange={(e) => setPatternsOn(e.target.checked)} title={tr("FGDC lithology patterns on the lithology ribbon, as chosen in the strip log; readable from a hole width of about 10 px.")}>{tr("Patterns")}</Tick>}
        {/* TASKS.csv #759 */}
        {data.modelBackdrop && <Tick checked={showModel} onChange={(e) => setShowModel(e.target.checked)} title={tr("{name}: the modelled units on this section, behind the logged holes, {source}. Grey: above the youngest modelled top (younger rock, or air where no terrain clips it).", { name: data.modelBackdrop.name, source: data.modelBackdrop.source })}>{tr("Modelled units")}{data.modelBackdrop.cellM ? ` (${tr("{n} m cells", { n: data.modelBackdrop.cellM.toLocaleString() })})` : ""}</Tick>}
        {/* TASKS.csv #631 */}
        {data.sectionImages?.length > 0 && <Tick checked={showSectionImages} onChange={(e) => setShowSectionImages(e.target.checked)} title={tr("Georeferenced section image(s) on this line, drawn behind the holes and contacts: {v}", { v: data.sectionImages.map((i) => i.name).join(", ") })}>{tr("Section image")}</Tick>}
        <Tick checked={fitWhole} onChange={(e) => setFitWhole(e.target.checked)} title={tr("Scale the section to fit the window, both ways, at its VE (off: full width, scroll for detail)")}>{tr("Fit to window")}</Tick>{/* #3259 */}
        <button type="button" onClick={() => stepTo({ id: data.id, refresh: true })} title={tr("Redraw the surface traces, models and neighbouring sections' strings on this section from the main window (what you are drawing is kept).")} className="gs-btn gs-btn--sm">{tr("Refresh")}</button>
      </SectionToolbarGroup>
    </div>
  );
}

// TASKS.csv #823, #3968 — hole labels: which kinds are drawn, where, and the Report look's own choices; saved with the section
function LabelsCard({ s }) {
  const { data, report, labels, labelsShown, inBoxes, holeCount, changeLabels, numbers, chooseNumbers, mapIds } = s;
  const all = (on) => changeLabels({ ...labelsPatchAll(labels, on), ...(report ? { distance: on } : {}) });
  return (
    <div className="tl-card" data-bent-off="" data-section-group-row="labels">
      <SectionToolbarGroup id="labels" data-section-labels="" summary={tr("Labels")}>
        <div className="sw-steps">
          <button type="button" onClick={() => all(true)} className="gs-btn gs-btn--sm">{tr("All")}</button>
          <button type="button" onClick={() => all(false)} className="gs-btn gs-btn--sm">{tr("None")}</button>
        </div>
        {LABEL_KINDS.map(([k, name]) => <label key={k} className="cp-tick"><input type="checkbox" data-section-distance={inBoxes(k) ? "" : undefined} checked={inBoxes(k) ? labels.distance !== false : !!labelsShown[k]} onChange={(e) => changeLabels({ ...labelsPatch(labels, holeCount, k, e.target.checked), ...(inBoxes(k) ? { distance: e.target.checked } : {}) })} /><span>{tr(name)}</span></label>)}
        {data?.numberChoices?.length > 0 && <>{/* #5356 — numbers beside the holes */}
          <b title={tr("Highest, lowest kept.")}>{tr("Numbers")}</b>
          {data.numberChoices.map((c) => {
            const at = numbers.left.includes(c.key) ? "left" : numbers.right.includes(c.key) ? "right" : "off";
            return <label key={c.key} data-section-number={c.key} className="sw-slide"><span>{c.head}</span>
              <div className="tl-box"><select value={at} onChange={(e) => chooseNumbers(c.key, e.target.value)} aria-label={c.head}>
                <option value="off">{tr("off")}</option>
                {["left", "right"].map((side) => <option key={side} value={side} disabled={at !== side && numbers[side].length >= 2}>{tr(side)}</option>)}
              </select></div>
            </label>;
          })}
        </>}
        {data?.maps?.layers?.length > 0 && <>{/* TASKS.csv #4041 — the map layers along the line and on the overview: as in Maps until changed here, then saved with the section */}
          <b>{tr("Map layers")}</b>
          {data.maps.layers.map((l) => <label key={l.id} data-section-map-layer={l.id} className="cp-tick"><input type="checkbox" checked={mapIds.includes(l.id)} onChange={(e) => changeLabels({ maps: e.target.checked ? [...mapIds, l.id] : mapIds.filter((x) => x !== l.id) })} /><span>{l.name}</span></label>)}
        </>}
      </SectionToolbarGroup>
      <PickBox label={tr("Hole labels")} value={report ? labels.names || "along" : labels.mode} onChange={(v) => changeLabels({ [report ? "names" /* #5858: the Report's own */ : "mode"]: v })}
        options={[report && ["along", tr("along the hole")], ["collar", tr("at the collar")], ["end", tr("at the end of the hole")], ["both", tr("at both ends")], ["off", tr("off")]].filter(Boolean)} />
      <fieldset className="sw-plain" disabled={labels.mode === "off"}><PickBox label={tr("Leaders")} name={tr("Leader lines")} title={tr("Leader lines from a label to its hole: automatic draws one when a label had to move away from its hole (crowded collars, or dragged)")} value={labels.leaders} onChange={(v) => changeLabels({ leaders: v })}
        options={[["auto", tr("automatic")], ["always", tr("always")], ["off", tr("off")]]} /></fieldset>
      {report && <PickBox label={tr("Results")} value={labels.results || "boxes"} onChange={(v) => changeLabels({ results: v })} options={[["boxes", tr("Call-outs")], ["table", tr("Table")]]} />}{/* TASKS.csv #5790 */}
      {/* TASKS.csv #5704 — where the Report look puts it; each place keeps where the block was dragged to in it */}
      {report && <PickBox label={tr("Title block")} value={labels.block || "section"} onChange={(v) => changeLabels({ block: v })} options={[["section", tr("On the section")], ["below", tr("Below")], ["above", tr("Above")], ["left", tr("Left")], ["right", tr("Right")]]} />}
      <button type="button" onClick={() => changeLabels({ offsets: {} })} disabled={!Object.keys(labels.offsets).length} className="gs-btn gs-btn--sm" title={tr("Put dragged labels back. Drag a label to move it.")}><Undo2 size={14} />{" "}{tr("Reset labels")}</button>
      {report && <CalloutButtons labels={labels} changeLabels={changeLabels} />}{/* TASKS.csv #6063 */}
    </div>
  );
}

export const SectionCards = ({ s }) => <div data-section-controls="" className="sw-cards"><DrawCard s={s} /><ViewCard s={s} /><LabelsCard s={s} /></div>;

// TASKS.csv #5668 — the look: today's working view, or the figure for a report; saved with the section
export const LookSwitch = ({ s: { report, setLook } }) => (
  <span role="group" data-section-look="" data-bent-off="" className="tl-seg">
    {[["working", tr("Working")], ["report", tr("Report")]].map(([id, name]) => <button key={id} type="button" data-btn-own="" aria-pressed={(id === "report") === report} onClick={() => setLook(id)}>{name}</button>)}
  </span>
);

// TASKS.csv #395 — the hole being planned, and what was refused or added: a line under the cards, there only while it has something to say
export function PlanLine({ s }) {
  const { data, planning, planPts, setPlanPts, planSolution, planPast, setPlanPast, planName, setPlanName, addPlannedHole, cancelPlanning, refused, planAdded } = s;
  const added = planAdded.length > 0 && !planning;
  if (!planning && !refused && !added) return null;
  return (
    <div className="ge-section-chips sw-line" data-bent-off="">
      {planning && <>
        {planPts.length < 2 && <span style={{ color: colors.planned }}>
          {planPts.length === 0 ? tr("Click the collar position{v}…", { v: data.elevationProfile?.length > 1 ? tr(" (snaps to the ground surface)") : tr(" (no terrain here: the click's elevation is used)") }) : tr("Click the target…")}
        </span>}
        {planSolution && <>
          <span>{tr("Az")}{" "}<b>{planSolution.azimuth.toFixed(1)}°</b>{" "}{tr("· dip")}{" "}<b>{planSolution.dip.toFixed(1)}°</b> · <b>{Math.round(planSolution.length)} m</b>{" "}{tr("to target")}</span>
          <label className="sw-row">{tr("+ past target")}<span className="tl-box" dir="ltr"><NumberInput min={0} step={10} value={planPast} onChange={(v) => setPlanPast(String(v))} aria-label={tr("Metres past target")} /><i>m</i></span></label>
          <span className="tl-box" data-size="name"><input value={planName} onChange={(e) => setPlanName(e.target.value)} placeholder={tr("Name (optional)")} aria-label={tr("Planned hole name")} /></span>
          <button type="button" onClick={addPlannedHole} className="gs-btn gs-btn--sm"><Check size={14} />{" "}{tr("Add planned hole")}</button>
        </>}
        {planPts.length > 0 && <button type="button" onClick={() => setPlanPts((p) => p.slice(0, -1))} className="gs-btn gs-btn--sm"><Undo2 size={14} />{" "}{tr("Undo point")}</button>}
        <button type="button" onClick={cancelPlanning} className="gs-btn gs-btn--sm"><X size={14} />{" "}{tr("Cancel")}</button>
      </>}
      {refused && <span role="alert" style={{ color: "var(--color-warn-text)" }}>{refused}</span>}
      {added && <span style={{ color: "var(--color-success-fg)" }}>{tr("Added {planAdded} {v} to Targeting.", { planAdded: planAdded.length, v: tr(planAdded.length > 1 ? "planned holes" : "planned hole") })}</span>}
    </div>
  );
}

// the lines drawn on this section, each with its edit and remove
export function DrawnLines({ s }) {
  const { report, contacts, setContacts, editingId, setEditingId, setDrawing, removeContact } = s;
  if (!contacts.length) return null;
  return (
    <div className="ge-section-chips sw-line">
      {contacts.map((c) => (
        <div key={c.id} className="sw-drawn">
          <i style={{ background: c.color }} />
          <b>{c.unit}</b> <span>{tr("({v}, {points} pts)", { v: c.kind === "fault" ? tr("fault") : c.kind === "string" ? tr("string") : c.kind === "outline" ? tr("outline") : tr("upper contact"), points: c.points.length })}</span>
          {report && (c.kind || "contact") === "contact" && [["toEdge", tr("To the edge")], ["inferred", tr("Inferred")]].map(([k, label]) => <button key={k} type="button" data-btn-own="" data-contact-mark={k} aria-pressed={!!c[k]} onClick={() => setContacts((p) => p.map((o) => (o.id === c.id ? { ...o, [k]: !o[k] } : o)))} className="gs-chip">{label}</button>)}
          <span role="button" tabIndex={0} className="gs-card-icon" aria-pressed={editingId === c.id} onKeyDown={activateOnKey} aria-label={tr("Edit the vertices of {unit}", { unit: c.unit })} title={tr("Edit vertices: drag to move, Alt-click to delete, click the line to insert")} onClick={() => { setDrawing(false); setEditingId(editingId === c.id ? null : c.id); }}><Pencil size={14} /></span>
          <span role="button" tabIndex={0} className="gs-card-icon" onKeyDown={activateOnKey} aria-label={tr("Remove {v} \"{unit}\"", { v: c.kind === "fault" ? "fault" : c.kind === "string" ? "string" : "contact", unit: c.unit })} onClick={() => removeContact(c.id)}><X size={14} /></span>
        </div>
      ))}
    </div>
  );
}
