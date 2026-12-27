import React, { useRef, useState } from "react";
import { X } from "./icons.js";
import { useEscapeKey } from "../lib/useEscapeKey.js";
import { activateOnKey } from "../lib/a11y.js";
import { SHAPES, SIZE_MIN, SIZE_MAX, resolveLayerStyle } from "../lib/layerStyle.js";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import NameInSentence, { NAME_HERE } from "./NameInSentence.jsx"; // TASKS.csv #5867
import { useStore } from "../lib/store.jsx"; // TASKS.csv #2367 — the custom layer's rows, for its default range
import { customScaleDefault } from "../lib/customColour.js"; // TASKS.csv #2367
import { useDragPanel } from "../lib/useDragPanel.js"; // TASKS.csv #3058
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926

// TASKS.csv #635 — "edit the styles of each layer, colour, size, type (circle, plane, cylinder)". A small floating
// panel (not a blocking dialog) beside the 3D view, so every change is seen live; changes apply as they are made
// and are saved with the project's view state. target: { key, kind: "interval" | "point" | "plane", label,
// defaults: { opacity }, sizeNote, onEditColours? }. kind "surface" (#636, a generated surface): colour and opacity
// only — no shape or size — and "Original colours" instead of the legend's.
import WidthByRow from "./WidthByRow.jsx"; // TASKS.csv #3942
import MineralSlicesRow from "./MineralSlicesRow.jsx"; // TASKS.csv #3990
import CustomBarRow from "./CustomBarRow.jsx"; // TASKS.csv #4008
export default function LayerStyleModal({ target, style, onChange, onReset, onClose }) {
  useEscapeKey(onClose);
  const st = resolveLayerStyle(style, target.kind, target.defaults);
  // TASKS.csv #1528 — a slider drag commits once it rests (150 ms, as VoxelRangeRow #188), not on every step: a size step
  // rebuilds the layer, and an assay or surface-sample opacity step rebuilds those symbols
  const [draft, setDraft] = useState({});
  const timers = useRef({});
  const slide = (k) => (e) => {
    const v = Number(e.target.value);
    setDraft((p) => ({ ...p, [k]: v }));
    clearTimeout(timers.current[k]);
    timers.current[k] = setTimeout(() => { setDraft((p) => ({ ...p, [k]: undefined })); onChange({ [k]: v }); }, 150);
  };
  const size = draft.size ?? st.size, opacity = draft.opacity ?? st.opacity;
  const shapes = SHAPES[target.kind] || SHAPES.point;
  const surface = target.kind === "surface";
  // TASKS.csv #2367 — a custom layer coloured by a number: its range, scale and classes (the default is the 2nd-98th percentile ramp)
  const { customLayers = [], layers } = useStore(); // layers: #3942
  const customId = String(target.key || "").startsWith("custom:") ? target.key.slice(7) : null;
  const customLayer = customId ? customLayers.find((l) => String(l.id) === customId) : null;
  const ramp = React.useMemo(() => (customLayer && !style?.color ? customScaleDefault(customLayer, style?.colourBy || "value") : null), [customLayer, style?.color, style?.colourBy]);
  const numIn = (k) => (v) => onChange({ [k]: v ?? null }); // TASKS.csv #3926 — NumberInput gives the number (null when emptied)
  const lbl = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", width: "100%" }; // #5779 — headings over the controls
  const row = { display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: 8, rowGap: 2, marginBottom: 10 };
  const helpRef = useRef(null); // #5779 — the Help fold opens from "?" in the header
  // TASKS.csv #3058 — opens in the middle of the window (it was pinned at the far right, where it went unseen) and drags by its header
  const { panelRef, pos, dragProps } = useDragPanel(300);
  // TASKS.csv #4073 — NOT a StepDialog: this panel floats beside the 3D view and drags (#3058), every change shows live behind it (#635, #1528), so a
  // modal with an overlay and a focus trap would take away the very thing it is for. Its words are cut the same way instead: short labels on the
  // panel, the explanations in a closed Help fold at its foot (the word count files a <details> body as folded, #3939).
  const dipPinShown = target.key === "structure" && target.kind === "plane";
  const rampShown = !!(ramp?.numeric && !st.color);
  return (
    <div ref={panelRef} role="dialog" aria-label={tr("Style of {label}", { label: target.label })} style={{ position: "fixed", left: pos.left, top: pos.top, width: 300, zIndex: 60, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 10, boxShadow: "0 12px 32px rgba(0,0,0,0.25)", fontSize: "var(--font-size-base)" }}>
      <div {...dragProps} title={tr("Drag to move")} style={{ ...dragProps.style, display: "flex", alignItems: "center", padding: "10px 12px", borderBottom: "1px solid var(--color-border)" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: "var(--font-size-lg)", color: "var(--color-accent-dark)", display: "flex" }}><NameInSentence text={tr("Style: {label}", { label: NAME_HERE })} name={target.label} /></div>
        </div>
        <button type="button" className="gs-btn gs-btn--icon" /* #5843: as the other windows' */ aria-label={tr("Help")} style={{ marginInlineEnd: 6 }} onPointerDown={(e) => e.stopPropagation()} onClick={() => { const d = helpRef.current; if (d) { d.open = !d.open; if (d.open) d.scrollIntoView?.({ block: "nearest" }); } }}>?</button>
        <X role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Close")} size={18} style={{ cursor: "pointer", color: "var(--color-text-secondary)" }} onClick={onClose} />
      </div>
      <div style={{ padding: 12 }}>
        {!surface && <>
        <div style={row}>
          <span style={lbl}>{tr("Shape")}</span>
          <select value={st.shape} onChange={(e) => onChange({ shape: e.target.value })} aria-label={tr("Shape")} style={{ flex: 1, padding: "4px 6px", border: "1px solid var(--color-border)", borderRadius: 5, background: "var(--color-bg)", color: "var(--color-text)" }}>
            {shapes.map((s) => <option key={s.id} value={s.id}>{tr(s.label)}</option>)}
          </select>
        </div>
        {target.labelChoices && ( // TASKS.csv #1443 — a label beside each surface sample
          <div style={row}>
            <span style={lbl}>{tr("Label")}</span>
            <select value={style?.label || "none"} onChange={(e) => onChange({ label: e.target.value })} aria-label={tr("Label")} style={{ flex: 1, padding: "4px 6px", border: "1px solid var(--color-border)", borderRadius: 5, background: "var(--color-bg)", color: "var(--color-text)" }}>
              {target.labelChoices.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
        )}
        <div style={row}>
          <span style={lbl}>{tr("Size")}{target.sizeNote && <span style={{ marginInlineStart: 6 }}>({target.sizeNote})</span>}</span>
          <input type="range" min={SIZE_MIN} max={SIZE_MAX} step={0.05} value={size} onChange={slide("size")} aria-label={tr("Size")} style={{ flex: 1 }} />
          <span style={{ width: 40, textAlign: "right", color: "var(--color-text-secondary)", fontVariantNumeric: "tabular-nums" }}>×{size.toFixed(2)}</span>
        </div>
        {target.key === "mnlgy" && <MineralSlicesRow rows={layers?.mnlgy} style={style} onChange={onChange} row={row} lbl={lbl} /> /* TASKS.csv #3990 */}
        {(target.bars || customLayer) && <CustomBarRow style={style} onChange={onChange} row={row} lbl={lbl} value={!!target.bars} layer={customLayer} /> /* TASKS.csv #4008; #4196: a layer's 0 / 1 columns */}
        {target.key === "mnlgy" && <WidthByRow rows={layers?.mnlgy} style={style} onChange={onChange} row={row} lbl={lbl} select={{ flex: 1, padding: "4px 6px", border: "1px solid var(--color-border)", borderRadius: 5, background: "var(--color-bg)", color: "var(--color-text)" }} /> /* TASKS.csv #3942 */}
        </>}
        {dipPinShown && ( // TASKS.csv #4038 - the pin down each disc's dip: off, the discs alone are the default (target.key === "structure" && target.kind === "plane"); what it shows: the Help fold (#4073)
          <div style={row}>
            <span style={lbl}>{tr("Dip pin")}</span>
            <label style={{ display: "flex", gap: 6, alignItems: "center", cursor: "pointer", fontSize: "var(--font-size-sm)" }}>
              <input type="checkbox" checked={st.dipPin} onChange={(e) => onChange({ dipPin: e.target.checked ? true : null })} aria-label={tr("Dip pin")} />{tr("Show")}
            </label>
          </div>
        )}
        <div style={row}>
          <span style={lbl}>{tr("Opacity")}</span>
          <input type="range" min={0.1} max={1} step={0.05} value={opacity} onChange={slide("opacity")} aria-label={tr("Opacity")} style={{ flex: 1 }} />
          <span style={{ width: 40, textAlign: "right", color: "var(--color-text-secondary)", fontVariantNumeric: "tabular-nums" }}>{Math.round(opacity * 100)}%</span>
        </div>
        <div style={{ ...row, alignItems: "flex-start" }}>
          <span style={lbl}>{tr("Colour")}</span>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input type="radio" name="colourMode" checked={!st.color} onChange={() => onChange({ color: null })} /> {surface ? tr("Original colours") : tr("By value (legend colours)")}
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input type="radio" name="colourMode" checked={!!st.color} onChange={() => onChange({ color: st.color || "#e8901a" })} />{" "}{tr("One colour")}<input type="color" value={st.color || "#e8901a"} onChange={(e) => onChange({ color: e.target.value })} aria-label={tr("Layer colour")} style={{ width: 34, height: 22, padding: 0, border: "1px solid var(--color-border)", borderRadius: 4, background: "none" }} />
            </label>
            {/* TASKS.csv #1697 — a custom layer: which field colours it (a number takes a ramp over its range, anything else its categories) */}
            {target.fields?.length > 0 && !st.color && (
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("Colour by")}
                <select value={style?.colourBy || "value"} onChange={(e) => onChange({ colourBy: e.target.value === "value" ? null : e.target.value })} aria-label={tr("Field that colours the layer")} style={{ flex: 1, minWidth: 0, width: 0 /* #4191 (3) — took the longest column name's width, past the dialog's edge */, padding: "3px 6px", border: "1px solid var(--color-border)", borderRadius: 5, background: "var(--color-bg)", color: "var(--color-text)" }}>
                  {["value", ...target.fields.filter((f) => f !== "value")].map((f) => <option key={f} value={f}>{f === "value" ? tr("Value column") : f}</option>)}
                </select>
              </label>
            )}
            {rampShown && ( /* TASKS.csv #2367 (ramp?.numeric && !st.color) */
              <div style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
                <label style={{ display: "flex", alignItems: "center", gap: 4 }}>{tr("Range")}
                  <NumberInput allowEmpty value={style?.rampMin ?? null} placeholder={String(+ramp.min.toPrecision(4))} onChange={numIn("rampMin")} aria-label={tr("Colour range from")} style={{ width: 70, padding: "2px 4px" }} />–
                  <NumberInput allowEmpty value={style?.rampMax ?? null} placeholder={String(+ramp.max.toPrecision(4))} onChange={numIn("rampMax")} aria-label={tr("Colour range to")} style={{ width: 70, padding: "2px 4px" }} />
                </label>
                <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Data: {a} to {b}", { a: String(+ramp.dataMin.toPrecision(4)), b: String(+ramp.dataMax.toPrecision(4)) })}{/* #4073 — what a blank range means: the Help fold */}</div>
                <label style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" /* #4191 (3) — Classes ran past the edge */ }}>{tr("Scale")}
                  <select value={style?.rampScale || ""} onChange={(e) => onChange({ rampScale: e.target.value || null })} aria-label={tr("Colour scale")} style={{ padding: "2px 4px" }}>
                    <option value="">{customLayer?.defaultRampScale ? tr("as the model: {scale}", { scale: customLayer.defaultRampScale === "log" ? tr("log") : tr("linear") }) : tr("auto")}</option>{/* #3813 — an evaluated layer starts on its model's scale */}<option value="linear">{tr("linear")}</option><option value="log">{tr("log")}</option>
                  </select>
                  {tr("Classes")}<NumberInput allowEmpty min="0" max="12" step="1" value={style?.classes ?? null} placeholder={tr("none")} onChange={numIn("classes")} aria-label={tr("Number of colour classes")} style={{ width: 64, padding: "2px 4px" }} />{/* #3280 (6) — 50 px cut "none" to "non" */}
                </label>
              </div>
            )}
            {target.onEditColours && !st.color && (
              <button type="button" onClick={target.onEditColours} className="gs-btn gs-btn--sm" style={{ alignSelf: "flex-start" }}>{tr("Edit legend colours…")}</button>
            )}
          </div>
        </div>
        {/* TASKS.csv #4073 — the explanations, folded (closed: the panel stays small beside the view) */}
        <details data-style-help="" style={{ margin: 0, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 }} ref={helpRef}>
          <summary style={{ display: "none" }} />{/* opened from "?" in the header */}
          <div style={{ marginTop: 4 }}>{tr("Changes show in 3D straight away and are saved with the project.")}</div>
          {dipPinShown && <div style={{ marginTop: 4 }}>{tr("A disc looks the same dipping either way; the pin shows which way the plane dips.")}</div>}
          {rampShown && <div style={{ marginTop: 4 }}>{tr("A blank range uses the 2nd-98th percentile. Auto scale: log when that range spans more than a decade.")}</div>}
        </details>
        <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
          <button type="button" onClick={onReset} className="gs-btn" style={{ flex: 1 }}>{tr("Reset to default")}</button>
          <button type="button" onClick={onClose} className="gs-btn gs-btn--primary" style={{ flex: 1 }}>{tr("Done")}</button>
        </div>
      </div>
    </div>
  );
}
