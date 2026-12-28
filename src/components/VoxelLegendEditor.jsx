import { useMemo, useState } from "react";
import { Trash2, Plus } from "./icons.js";
import { classifyBreaks, PALETTES, paletteLabel, paletteShortName, paletteColorsHex, readableValues, rangeText, classCountNote } from "../lib/layers.js";
import StopValueInput from "./StopValueInput.jsx";
import { activateOnKey } from "../lib/a11y.js";
import { t as tr } from "../lib/i18n.js";
import { greyAfter } from "../lib/unmeasuredText.js";
import { defaultModelLegend } from "../lib/modelDefaultStops.js";
import { voxelStretch, sortedShownValues } from "../lib/voxelStretch.js";
import { countedRange } from "../lib/viewer/geomath.js";
import NumberInput from "./NumberInput.jsx";

// a box of this editor (it has no name of its own beside it when it stands in a row)
const numInput = { flex: 1, minWidth: 0 /* #1433 */, minHeight: 28, boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border-light)", borderRadius: 8, color: "var(--color-text)", fontSize: "var(--font-size-sm)", padding: "3px 6px" };

// User request (after seeing a real OMF block-model import): "Can we also import the colour legend.
// And we will need it on the layers panel. There we should be able to edit the colours, ranges,
// classify, etc." — this is the layers-panel legend editor. It works on model.stops (an ordered
// {value,color} list — imported straight from the OMF file's own ScalarColormap when present, see
// omf.js's convertColormap / GeophysicsModule's importOmf) plus model.colorMode ("continuous", the
// default, interpolates between bracketing stops the same way the source OMF gradient would;
// "discrete" steps to the nearest lower stop's color, i.e. classic classified/choropleth symbology).
// A model with no stops yet (a fresh UBC/CSV import, or an OMF file with no embedded legend) falls
// back to the original 2-color magColor gradient in the 3D view (see layers.js's colorForVoxelValue)
// until the user either classifies it here or the next OMF import brings its own legend in.
export default function VoxelLegendEditor({ model, onUpdate }) {
  const [method, setMethod] = useState("equal");
  const [classCount, setClassCount] = useState(5);
  const [classNote, setClassNote] = useState(""); // #1430
  // User request: "Can we have some gradient colour pallets options for the voxels legends? Get some
  // that are typically used in geophysics and name them with the suggested geophysical survey type
  // use." — see layers.js's PALETTES for the actual named ramps (Geosoft-style spectrum, rainbow,
  // resistivity/IP, viridis, diverging blue-white-red for residual/anomaly grids, grayscale). This
  // picker drives both the Classify action below (colors its generated stops) and the standalone
  // "Recolor with this palette" button (re-themes the model's EXISTING stop values/positions, e.g. an
  // OMF-imported legend, without re-running classification).
  // TASKS.csv #1788 — the palette the model's colours came from (model.palette), else 'The model's own colours' when it has stops: the
  // dropdown read 'Viridis' over a cream-to-plum legend
  const [palette, setPalette] = useState(() => (model.palette && PALETTES[model.palette] ? model.palette : (model.stops || []).length ? "__own" : "viridis")); // #382 — was the isoluminant blue-red
  const stops = model.stops || [];
  const top = (model.colorMode === "discrete" && countedRange(model)?.[1]) || model.max; // TASKS.csv #5882 — where the last class ends
  const shown = useMemo(() => readableValues([...stops.map((s) => s.value), top]), [stops, top]); // #1422 — the stops (and the max) as read
  // #1790; TASKS.csv #2969 — at layers.js rangeText's precision (the units of the larger end, #2402), as the Stretch beside it reads: the
  // boxes said 53000 / 53200 beside '2–98 % of the points (52,986 to 53,168)'
  const rangeShown = useMemo(() => { const m = Math.max(Math.abs(model.min), Math.abs(model.max)); return readableValues([model.min, model.max], Math.max(3, m >= 1 ? Math.floor(Math.log10(m)) + 1 : 3)); }, [model.min, model.max]);

  const recolour = (patch) => onUpdate(model.id, greyAfter(model, patch)); // #5863
  const setStops = (next, extra = {}) => recolour({ stops: next, ...extra });

  const updateStop = (i, patch) => {
    const next = stops.map((s, idx) => (idx === i ? { ...s, ...patch } : s));
    setStops(next);
  };
  const removeStop = (i) => setStops(stops.filter((_, idx) => idx !== i));
  const addStop = () => {
    const mid = stops.length ? stops[stops.length - 1].value : model.max;
    setStops([...stops, { value: mid, color: "#5a9bd4" }].sort((a, b) => a.value - b.value));
  };
  const recolorWithPalette = () => {
    if (!stops.length) return;
    if (!PALETTES[palette]) return; // #1788 — 'the model's own colours' is not a palette to recolour with
    const colors = paletteColorsHex(palette, stops.length);
    setStops(stops.map((s, i) => ({ ...s, color: colors[i] })), { palette }); // #1788 — remembered for the dropdown
  };
  // TASKS.csv #1781 (review #1646, Kodiak) — classes from the cells SHOWN: air and the cells outside the Min / Max range left out (a
  // quantile class 1 was 'to -1', the air slab; with a cutoff of 8 every visible cell fell in the top class). Log needs positive
  // values; Jenks on more than 50,000 values runs on an even sample (2.8 s on 380,250 cells froze the window).
  const shownValues = () => {
    const s = sortedShownValues(model) || [];
    const lo = Number.isFinite(model.threshold) ? model.threshold : -Infinity, hi = Number.isFinite(model.rangeMax) ? model.rangeMax : Infinity;
    let v = Array.from(s).filter((x) => x >= lo && x <= hi && (method !== "log" || x > 0));
    if (method === "jenks" && v.length > 50000) { const k = v.length / 50000; v = Array.from({ length: 50000 }, (_, i) => v[Math.floor(i * k)]); }
    return v;
  };
  const applyClassify = () => {
    const breaks = classifyBreaks(shownValues(), classCount, method);
    setClassNote(classCountNote(breaks, classCount, method));
    if (!breaks.length) return;
    const own = stops.map((s) => s.color); // #1788 — classes in the model's own colours when no palette is chosen
    const colors = PALETTES[palette] || !own.length ? paletteColorsHex(PALETTES[palette] ? palette : "viridis", breaks.length) : breaks.map((_, i) => own[Math.round((i * (own.length - 1)) / Math.max(1, breaks.length - 1))]);
    setStops(breaks.map((v, i) => ({ value: v, color: colors[i] })), { colorMode: "discrete" });
  };
  const resetToDefault = () => { const d = defaultModelLegend(model); setStops(d.stops, { colorMode: d.colorMode }); }; // #2400 — continuous again, and a log model's own log ramp

  return (
    <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid var(--color-border)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ color: "var(--color-text-faint)", width: 62, flexShrink: 0 }}>{tr("Range")}</span>
        {/* TASKS.csv #1790 (review #1646, Kodiak) — read as '14.9', not '14.915215962069169' (stored values kept until edited, #1422) */}
        <StopValueInput value={model.min} shown={rangeShown[0]} onCommit={(v) => onUpdate(model.id, { min: v, stretch: "minmax" })} style={{ ...numInput, width: 70 }} ariaLabel={tr("Range minimum of \"{name}\"", { name: model.name ?? tr("Geophysics points") /* #2871 */ })} />
        <span style={{ color: "var(--color-text-muted)" }}>{tr("to")}</span>
        <StopValueInput value={model.max} shown={rangeShown[1]} onCommit={(v) => onUpdate(model.id, { max: v, stretch: "minmax" })} style={{ ...numInput, width: 70 }} ariaLabel={tr("Range maximum of \"{name}\"", { name: model.name ?? tr("Geophysics points") })} />
      </div>
      {!stops.length && ( // TASKS.csv #1812 — the default gradient's stretch
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7 }}>
          <span style={{ color: "var(--color-text-faint)", width: 62, flexShrink: 0 }}>{tr("Stretch")}</span>
          <select value={model.stretch === "minmax" ? "minmax" : "p2-98"} onChange={(e) => onUpdate(model.id, { stretch: e.target.value === "minmax" ? "minmax" : null })} style={{ ...numInput, flex: 1 }} aria-label={tr("Colour stretch of \"{name}\"", { name: model.name ?? tr("Geophysics points") })}>
            <option value="p2-98">{(() => { const r = voxelStretch({ ...model, stretch: null }); const pts = model.id === "geophys_pts"; /* #2247 */ const lim = r ? rangeText(r[0], r[1], true) : null; /* #2402 — the limits at the Range boxes' precision ('57400 to 57500' for 57,407 to 57,530) */ return r ? (pts ? tr("2–98 % of the points ({lo} to {hi})", { lo: lim[0], hi: lim[1] }) : tr("2–98 % of the cells ({lo} to {hi})", { lo: lim[0], hi: lim[1] })) : pts ? tr("2–98 % of the points") : tr("2–98 % of the cells"); })()}</option>
            <option value="minmax">{tr("The range above (min to max)")}</option>
          </select>
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7 }}>
        <span style={{ color: "var(--color-text-faint)", width: 62, flexShrink: 0 }}>{tr("Style")}</span>
        <select value={model.colorMode || "continuous"} onChange={(e) => recolour({ colorMode: e.target.value })} style={{ ...numInput, flex: 1 }}>
          <option value="continuous">{tr("Continuous gradient")}</option>
          <option value="discrete">{tr("Classified (stepped)")}</option>
        </select>
      </div>

      <div style={{ marginTop: 8 }}>
        <div style={{ color: "var(--color-text-faint)", marginBottom: 4 }}>{tr("Colour legend {v}", { v: stops.length ? tr(stops.length === 1 ? "({n} stop)" : "({n} stops)", { n: stops.length }) /* #1116 */ : tr("(default gradient — no custom stops yet)") })}
        </div>
        {stops.map((s, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 3 }}>
            <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(s.color) ? s.color : "#5a9bd4"} onChange={(e) => updateStop(i, { color: e.target.value })} style={{ width: 24, height: 20, padding: 0, border: "1px solid var(--color-border)", borderRadius: 4, background: "transparent", flexShrink: 0 }} />
            <StopValueInput value={s.value} shown={shown[i]} onCommit={(v) => updateStop(i, { value: v })} style={{ ...numInput, flex: 1 }} ariaLabel={tr("Value of colour stop {n}", { n: i + 1 })} />
            {model.colorMode === "discrete" && (
              <span style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)", width: 60, flexShrink: 0 }}>
                {i < stops.length - 1 ? tr("to {v}", { v: shown[i + 1] }) : tr("to {max} (max)", { max: shown[stops.length] })}
              </span>
            )}
            <Trash2 aria-label={tr("Remove this colour stop")} title={tr("Remove this colour stop")} role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-muted)", flexShrink: 0 }} onClick={() => removeStop(i)} />
          </div>
        ))}
        {/* User report: "the values never got to the max value" — each stop's own number IS its class's
            LOWER bound (standard equal-interval/quantile convention), so the topmost stop's number is
            naturally short of the true max by one class-width — that's correct, not a bug, but it reads
            as broken with nothing showing the top class actually still reaches the real max. The "to …"
            captions above make each row's actual covered range explicit instead of a bare number. */}
        <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
          <button className="gs-btn" style={{ flex: 1 }} onClick={addStop}><Plus size={12} />{" "}{tr("Add stop")}</button>
          {stops.length > 0 && (
            <button className="gs-btn" style={{ flex: 1 }} onClick={resetToDefault}>{tr("Reset to default")}</button>
          )}
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <div style={{ color: "var(--color-text-faint)", marginBottom: 4 }}>{tr("Colour palette")}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <select value={palette} onChange={(e) => setPalette(e.target.value)} style={{ ...numInput, flex: 1 }} title={PALETTES[palette] && paletteLabel(palette)}>
            {/* #1433 — the short name in the list (the full description widened the sidebar to 488 px); the full text on hover */}
            {palette === "__own" && <option value="__own">{tr("The model's own colours")}</option>}{/* #1788 */}
            {Object.keys(PALETTES).map((key) => <option key={key} value={key} title={paletteLabel(key)}>{paletteShortName(key)}</option>)}
          </select>
          {stops.length > 0 && PALETTES[palette] && (
            <button className="gs-btn" onClick={recolorWithPalette} title={tr("Re-colour the existing stops with this palette, keeping their current values")}>{tr("Recolour")}</button>
          )}
        </div>
        <div style={{ display: "flex", gap: 2, marginTop: 4, height: 10, borderRadius: 3, overflow: "hidden" }}>
          {(PALETTES[palette] ? paletteColorsHex(palette, 24) : stops.map((s) => s.color)).map((c, i) => <div key={i} style={{ flex: 1, background: c }} />)}
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <div style={{ color: "var(--color-text-faint)", marginBottom: 4 }}>{tr("Classify")}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <select value={method} onChange={(e) => setMethod(e.target.value)} style={{ ...numInput, flex: 1 }}>
            <option value="equal">{tr("Linear (equal interval)")}</option>
            <option value="log">{tr("Log-linear")}</option>
            <option value="quantile">{tr("Histogram equalization (quantile)")}</option>
            <option value="normal">{tr("Normal distribution")}</option>
            <option value="lognormal">{tr("Log-normal distribution (positive values)")}</option>{/* #1594 */}
            {/* TASKS.csv #291 — QGIS parity: natural breaks minimizes within-class variance, the
                right default for the clustered background + anomalous tail real survey data has. */}
            <option value="jenks">{tr("Natural breaks (Jenks)")}</option>
          </select>
          <NumberInput min={2} max={64} step={1} value={classCount} onChange={(v) => setClassCount(Math.round(v))} style={{ ...numInput, width: 44, flex: "none" }} /* #1433 */ />
          <button className="gs-btn" onClick={applyClassify}>{tr("Apply")}</button>
        </div>
        {classNote && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", marginTop: 3 }}>{classNote}</div>} {/* #1430 */}
        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 3, lineHeight: 1.4 }}>{(model.id === "geophys_pts" /* #2247 — the editor is shared with point surveys */ ? tr("Generates {classCount} classes from this survey's point values and switches to classified (stepped) styling.", { classCount }) : tr("Generates {classCount} classes from this model's actual cell values and switches to classified (stepped) styling.", { classCount }))}</div>
      </div>
    </div>
  );
}
