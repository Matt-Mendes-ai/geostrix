import React, { useMemo, useState } from "react";
import { RASTER_RAMPS, DEFAULT_RASTER_STYLE, rasterColourFields, rasterRange, decadesSpanned, signedGridHint, LOG_NONPOSITIVE_MAX, rangeValueText, floorShare, FLOOR_SHARE_MIN, SHADE_DEFAULT } from "../lib/rasterColour.js"; // SHADE_DEFAULT: #2863; // rangeValueText: #2866; floorShare: #2851 // signedGridHint: #2555
import { b64ToF32 } from "../lib/inversion.js";
import { PALETTES, paletteLabel, paletteShortName } from "../lib/layers.js"; // paletteShortName: #1859
import { t as tr } from "../lib/i18n.js";
import { clippedEnds } from "../lib/legendScale.js"; // TASKS.csv #5594
import { idwColourFields } from "../lib/idwColour.js"; // TASKS.csv #2877
import { rasterUnitOf } from "../lib/rasterMethod.js"; // TASKS.csv #1858
import { averagedInfo, averagedRangeText } from "../lib/gridMeans.js"; // TASKS.csv #2831
import { guessRasterMethod } from "../lib/rasterMethod.js"; // TASKS.csv #2835 / #2842
import { SURVEY_METHODS, SURVEY_METHOD_GROUPS } from "../lib/geophysSurveys.js"; // TASKS.csv #2835 / #2842
import { PickBox, UnitBox } from "./tileParts.jsx";
import { Note, NumBox, Over, Switch } from "./tileRows.jsx"; // number boxes: TASKS.csv #3926
import BreaksBox, { ClassColours } from "./BreaksBox.jsx"; // TASKS.csv #4846
import { startBreaks } from "../lib/classBreaks.js"; // TASKS.csv #4846
import { rasterClassColours, classBreaksOf } from "../lib/rasterColour.js"; // TASKS.csv #4846

// TASKS.csv #1236 — ramp, stretch, typed range and inverted ramp for a raster that kept its values, and a bar with the value range
const fmt = rangeValueText; // #2866 — 4 significant figures (was cut to 3 decimals)
export default function RasterColourControls({ raster: r, onUpdate }) { // #5948: in style A, on the raster's card
  const style = r.colourStyle || DEFAULT_RASTER_STYLE;
  const values = useMemo(() => b64ToF32(r.grid.values), [r.grid.values]);
  const range = r.colourRange || (() => { const { lo, hi } = rasterRange(values, style); return [lo, hi]; })();
  const avg = useMemo(() => averagedInfo(r.grid, values), [r.grid, values]); // #2831 — 'min-max' and the bar are of block means: said, with the source's range
  // TASKS.csv #1630 (review #1497, Lawyers) — 'Typed range' filled the boxes with float32 noise (0.0005000000237487257, 1.1027064323425293)
  const sig4 = (v) => (Number.isFinite(v) && v !== 0 ? Number(v.toPrecision(4)) : v);
  const apply = (patch) => {
    const next = { ...style, ...patch };
    onUpdate(r.id, rasterColourFields(values, r.grid.nx, r.grid.ny, next));
  };
  const commit = (key, v) => { // v: the number NumberInput has committed (TASKS.csv #3926)
    if (!Number.isFinite(v)) return;
    const min = key === "min" ? v : style.min ?? range[0], max = key === "max" ? v : style.max ?? range[1];
    if (max > min) apply({ stretch: "custom", min, max });
  };
  const stops = r.colourStops?.length ? r.colourStops : idwColourFields(r.stretch).colourStops || []; // #2877 — an IDW raster saved before #2845 has no colourStops: its bar from its stretch, as the legend does
  const decades = useMemo(() => decadesSpanned(values), [values]); // #1857
  const floor = useMemo(() => floorShare(values), [values]); // #2851 — a floor value
  const signed = useMemo(() => signedGridHint(values), [values]); // #2555 — a grid with values at or below zero: no log suggestion; a diverging ramp offered
  const unit = rasterUnitOf(r); // #1858
  const ends = clippedEnds(r, range[0], range[1]); // TASKS.csv #5594
  const [unitText, setUnitText] = useState(null);
  const guess = !r.surveyMethod ? guessRasterMethod(r) : null, imported = !r.provenance?.survey && !r.geochem && !r.terrainDerivative;
  const ramps = RASTER_RAMPS.map((k) => [k, paletteShortName(k)]); // #1859
  const stretches = [
    ["p2-98", tr("2-98% percentile clip")], ["linear", tr("Linear min-max")],
    ["log", decades > 1 ? tr("Log (suggested: the values span {n} decades)", { n: decades.toFixed(1) }) : signed.nonPositive > LOG_NONPOSITIVE_MAX ? tr("Log (positive values only: {pct}% of the cells are not)", { pct: Math.round(signed.nonPositive * 100) }) : tr("Log (positive values)")],
    ["equalise", tr("Histogram equalized")], ["custom", tr("Typed range")], ["classes", tr("Typed classes")] /* TASKS.csv #4846 */];
  const setStretch = (stretch) => apply(stretch === "custom" ? { stretch, min: sig4(range[0]), max: sig4(range[1]) } : stretch === "classes" ? { stretch, breaks: classBreaksOf(style).length ? style.breaks : startBreaks(values) } /* #4846 — started from the percentile cuts */ : { stretch });
  const typed = { value: unitText ?? unit, onChange: (e) => setUnitText(e.target.value), onBlur: () => { if (unitText != null && unitText.trim() !== unit) onUpdate(r.id, { unit: unitText.trim() }); setUnitText(null); }, onKeyDown: (e) => { if (e.key === "Enter") e.currentTarget.blur(); } };
  return (
    <div className="mp-part">
      {/* TASKS.csv #2835 / #2842 — an imported grid says what it is (a grid made from a survey already knows): the filters and the ternary follow it */}
      {imported && <PickBox label={tr("This grid is")} name={tr("What \"{name}\" is", { name: r.name })} value={r.surveyMethod || ""} short={r.surveyMethod && SURVEY_METHODS[r.surveyMethod] ? tr(SURVEY_METHODS[r.surveyMethod].label) : tr("(not set)")}
        onChange={(v) => onUpdate(r.id, { surveyMethod: v || null, ...(v && SURVEY_METHODS[v] && !rasterUnitOf(r) ? { unit: SURVEY_METHODS[v].units } : {}) /* #4253 (11): the method's unit when the grid has none, as "Set it" does */ })}>
        <option value="">{tr("(not set)")}</option>
        {Object.entries(SURVEY_METHOD_GROUPS).map(([g, gl]) => <optgroup key={g} label={tr(gl)}>{Object.entries(SURVEY_METHODS).filter(([, m]) => m.group === g).map(([k, m]) => <option key={k} value={k}>{tr(m.label)}</option>)}</optgroup>)}
      </PickBox>}
      {imported && guess && <Note>{tr("From its name or unit it looks like {method}.", { method: tr(SURVEY_METHODS[guess].label) })}{" "}
        <button data-btn-own="" type="button" className="mp-link" onClick={() => onUpdate(r.id, { surveyMethod: guess, ...(r.unit ? {} : { unit: SURVEY_METHODS[guess].units }) })}>{tr("Set it")}</button></Note>}
      {/* TASKS.csv #1858 (review #1646) — what the values are: a chargeability slice read '1.00 - 8.00' with no mV/V */}
      <Over label={tr("Values are")}><div className="tl-box"><input type="text" placeholder={tr("the unit, e.g. nT, mGal, mV/V, ohm·m, ppm")} /* mGal: #2870 */ aria-label={tr("Unit of the values of \"{name}\"", { name: r.name })} {...typed} /></div></Over>
      <PickBox label={tr("Ramp")} name={tr("Colour ramp of \"{name}\"", { name: r.name })} title={PALETTES[style.palette] && paletteLabel(style.palette)} value={style.palette} onChange={(palette) => apply({ palette })} short={paletteShortName(style.palette)}>
        {ramps.map(([k, text]) => <option key={k} value={k} title={paletteLabel(k)}>{text}</option>)}</PickBox>
      {stops.length > 1 && (
        <div>
          <div aria-hidden="true" className="mp-ramp" style={{ background: style.stretch === "classes" ? `linear-gradient(to right, ${stops.map((s, i) => `${s.color} ${(Math.floor(i / 2) + (i % 2)) * (200 / stops.length)}%`).join(", ")})` /* #4846 — even steps, one per class */ : `linear-gradient(to right, ${stops.map((s) => s.color).join(", ")})` }} />
          <div dir="ltr" className="mp-ends"><span>{ends.below ? "≤ " : ""}{fmt(range[0])}</span>{style.stretch === "equalise" && <span>{tr("equalized: colour does not scale with value")}</span>}{style.stretch === "log" && <span>{tr("log scale")}</span>}{unit && <span>{unit}</span>}{/* #1858 */}<span>{ends.above ? "≥ " : ""}{fmt(range[1])}</span></div>
        </div>
      )}
      <Switch label={tr("Reverse")} /* #5952: "Invert" is the geophysical one, which Arabic calls inverse modelling */ checked={!!style.invert} onChange={(e) => apply({ invert: e.target.checked })} />
      <PickBox label={tr("Stretch")} name={tr("Colour stretch of \"{name}\"", { name: r.name })} value={style.stretch} onChange={setStretch} options={stretches} />
      {decades > 1 && style.stretch !== "log" && style.stretch !== "classes" /* #4846 — typed classes do not stretch */ && ( /* #2851 — the suggestion the Stretch list makes, one click away */
        <Offer action={tr("Use a log scale")} onClick={() => apply({ stretch: "log" })}>{tr("The values span {n} decades: on this stretch most of the grid sits in the lowest colours.", { n: decades.toFixed(1) })}</Offer>
      )}
      {floor && floor.share >= FLOOR_SHARE_MIN && <Note>{tr("{p}% of the cells equal the minimum, {v}: a floor value (no response), not a low reading. ‘Histogram equalized’ spreads the colours over the rest.", { p: Math.round(floor.share * 100), v: rangeValueText(floor.min) })}</Note>}{/* #2851 */}
      {signed.straddles && !(style.palette === "diverging" && style.stretch === "custom" && style.min === -style.max) && ( /* #2555 */
        <Offer action={tr("Diverging ±{m}", { m: sig4(signed.symMax) })} onClick={() => apply({ palette: "diverging", stretch: "custom", min: -sig4(signed.symMax), max: sig4(signed.symMax) })}>{tr("The values run both sides of zero: a diverging ramp centred on zero shows highs and lows alike.")}</Offer>
      )}
      {style.stretch === "custom" && (
        <Over label={tr("Range")} as="div"><div className="tl-two">
          {["min", "max"].map((k) => (
            <NumBox key={k} allowEmpty aria-label={k === "min" ? tr("Lowest value of the ramp") : tr("Highest value of the ramp")} value={style[k] ?? null} onChange={(v) => { if (v != null) commit(k, v); }} />
          ))}
        </div></Over>
      )}
      {style.stretch === "classes" && ( /* TASKS.csv #4846 — breaks in the grid's unit, a colour per class */
        <>
          <BreaksBox breaks={classBreaksOf(style)} onCommit={(b) => apply({ breaks: b.length ? b : startBreaks(values), classColours: null })} labelStyle={{ width: "100%", fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }} inputStyle={BREAKS} />
          <div className="mp-wrap">
            <ClassColours colours={rasterClassColours(style)} onPick={(i, c) => { const next = [...(style.classColours || [])]; next[i] = c; apply({ classColours: next }); }} />
          </div>
        </>
      )}
      {/* TASKS.csv #2863 — shaded relief: the grid sun-shaded over its colours (structure in a magnetic or 1VD grid) */}
      <Switch label={tr("Shaded relief")} checked={!!style.shade} onChange={(e) => apply({ shade: e.target.checked ? { ...SHADE_DEFAULT } : null })} />
      {style.shade && <div className="tl-pair">{[["azimuthDeg", tr("Sun azimuth (°)")], ["altitudeDeg", tr("Sun altitude (°)")], ["exaggeration", tr("Relief ×")]].map(([k, lab]) => (
        <UnitBox key={k} label={lab} title={lab} allowEmpty={false} value={style.shade[k]} onChange={(v) => { if (v !== style.shade[k] && (k !== "exaggeration" || v > 0)) apply({ shade: { ...style.shade, [k]: v } }); }} />
      ))}</div>}
      {avg && <Note>{averagedRangeText(avg)}</Note>}{/* #2831 */}
      {r.grid.averagedBy > 1 && r.colourStyle && <Note>{tr("Drawn from the kept values, where every {n} × {n} pixels were averaged, so this image is coarser than the imported one.", { n: r.grid.averagedBy })}</Note>}
    </div>
  );
}
const BREAKS = { minHeight: 34, boxSizing: "border-box", padding: "5px 8px", border: "1px solid var(--color-border-light)", borderRadius: 8, fontSize: "var(--font-size-base)" };
// a sentence with the button that does what it says
const Offer = ({ children, action, onClick }) => <Note>{children} <button className="gs-btn gs-btn--sm" type="button" onClick={onClick}>{action}</button></Note>;
