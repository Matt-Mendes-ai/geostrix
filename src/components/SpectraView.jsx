// TASKS.csv #5634 — a reading's graph (reflectance against wavelength, the continuum removed on request, the library curves it is likened to) and
// the hole's readings with their matches, for the strip log's Spectra track and the core photo window.
import React, { useEffect, useMemo, useState } from "react";
import { t as tr } from "../lib/i18n.js";
import { X } from "./icons.js";
import { activateOnKey } from "../lib/a11y.js";
import { customColour, NO_VALUE_COLOUR } from "../lib/customColour.js";
import { loadLibrary } from "../lib/spectra/client.js";
import { matchReading, continuumRemoved, sampleAt, absorptions } from "../lib/spectra/match.js";
import { holeReadings, nearestReading, valuesOf, LOG_ID, NO_MATCH } from "../lib/spectra/sets.js";

export function useLibrary(wanted) {
  const [lib, setLib] = useState(null);
  useEffect(() => { let live = true; if (wanted) loadLibrary().then((l) => live && setLib(l)).catch(() => {}); return () => { live = false; }; }, [wanted]);
  return lib;
}
const matchOf = (lib, r) => matchReading(lib, { from: r.set.from, step: r.set.step }, valuesOf(r.set, r.i));
export const qualityWord = (q) => (q === "good" ? tr("good match") : q === "fair" ? tr("fair match") : "");
export const depthText = (r) => (r.to != null ? `${+r.at.toFixed(2)}–${+r.to.toFixed(2)} m` : `${+r.at.toFixed(2)} m`);
export const likelyText = (m) => (m.name ? `${tr("Likely: {name}", { name: m.name })} (${qualityWord(m.quality)})` : tr("No clear match"));

// the hole's readings as a strip log track's rows, each in its mineral's colour (the match log's colour in the 3D View)
export function useHoleSpectra(spectra, holeId, customLayers) {
  const list = useMemo(() => holeReadings(spectra, holeId), [spectra, holeId]);
  const lib = useLibrary(list.length > 0);
  const rows = useMemo(() => list.map((r) => { const m = lib ? matchOf(lib, r) : null; return { from: r.at, to: r.to ?? r.at, value: m?.name || NO_MATCH, match: m, reading: r }; }), [list, lib]);
  const colorOf = useMemo(() => {
    const layer = (customLayers || []).find((l) => l.id === LOG_ID) || { id: LOG_ID, name: LOG_ID, rows: rows.map((r) => ({ value: r.value })) };
    const style = { [`custom:${LOG_ID}`]: { colourBy: "value" } };
    return (value) => (value === NO_MATCH ? NO_VALUE_COLOUR : customColour(layer, style, { value }));
  }, [customLayers, rows]);
  return { rows, colorOf };
}

const W = 440, H = 250, L = 38, R = 8, T = 16, B = 26;
const COLOURS = ["#c2541f", "#3a6ea5", "#3d8b5a"];

function Plot({ x, y, curves, labels, zoomed }) {
  let lo = Infinity, hi = -Infinity;
  for (const a of [y, ...curves.map((c) => c.y)]) for (const v of a) if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!(hi > lo)) { lo -= 0.05; hi += 0.05; }
  const pad = 0.08 * (hi - lo); lo -= pad; hi += pad;
  const x0 = x[0], x1 = x[x.length - 1];
  const px = (w) => L + ((w - x0) / (x1 - x0 || 1)) * (W - L - R), py = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const path = (xs, ys) => { let d = "", pen = false; for (let i = 0; i < xs.length; i++) { if (!Number.isFinite(ys[i])) { pen = false; continue; } d += `${pen ? "L" : "M"}${px(xs[i]).toFixed(1)} ${py(ys[i]).toFixed(1)}`; pen = true; } return d; };
  const step = x1 - x0 > 1500 ? 500 : 200, ticks = [];
  for (let w = Math.ceil(x0 / step) * step; w <= x1; w += step) ticks.push(w);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ background: "#ffffff" }} role="img" aria-label={zoomed ? tr("Continuum-removed reflectance") : tr("Reflectance")}>
      {[0, 0.5, 1].map((f) => { const v = lo + f * (hi - lo); return <g key={f}><line x1={L} x2={W - R} y1={py(v)} y2={py(v)} stroke="#eef0f3" /><text x={L - 4} y={py(v) + 3} fontSize="10" textAnchor="end" fill="#55606e">{v.toFixed(2)}</text></g>; })}
      {ticks.map((w) => <g key={w}><line x1={px(w)} x2={px(w)} y1={H - B} y2={H - B + 3} stroke="#94a1b0" /><text x={px(w)} y={H - B + 13} fontSize="10" textAnchor="middle" fill="#55606e">{w}</text></g>)}
      <text x={W - R} y={H - 2} fontSize="10" textAnchor="end" fill="#65717e">nm</text>
      <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="#94a1b0" />
      <path d={path(x, y)} fill="none" stroke="#1a2028" strokeWidth="1.4" />
      {curves.map((c) => <path key={c.name} d={path(c.x, c.y)} fill="none" stroke={c.color} strokeWidth="1.2" strokeDasharray="4 3" />)}
      {labels.map((l) => <g key={l.nm}><line x1={px(l.nm)} x2={px(l.nm)} y1={T} y2={H - B} stroke="#c9ced6" strokeDasharray="2 3" /><text x={px(l.nm)} y={T - 5} fontSize="10" textAnchor="middle" fill="#1a2028">{Math.round(l.nm)}</text></g>)}
    </svg>
  );
}

// reading: { set, i, at, to }; onStep(±1) when there are neighbours to walk to
export function SpectrumPanel({ reading, onStep, onClose, note = null }) {
  const lib = useLibrary(true);
  const [removed, setRemoved] = useState(true);
  const [others, setOthers] = useState([]); // the also-close curves turned on
  useEffect(() => setOthers([]), [reading.set, reading.i]);
  const m = useMemo(() => (lib ? matchOf(lib, reading) : null), [lib, reading.set, reading.i]);
  const plot = useMemo(() => {
    const { from, step, n } = reading.set, v = valuesOf(reading.set, reading.i);
    let x = Array.from({ length: n }, (_, k) => from + k * step), y = Array.from(v);
    if (removed) { const keep = x.map((w, k) => [w, y[k]]).filter(([w]) => w >= 1300); if (keep.length > 1) { x = keep.map((p) => p[0]); y = Array.from(continuumRemoved(x, keep.map((p) => p[1]))); } }
    const names = m?.name ? [m.name, ...others] : [];
    const curves = names.map((name, k) => {
      const s = lib.all.find((a) => a.name === name);
      let c = sampleAt(s.from, s.step, s.v, x);
      if (removed) c = continuumRemoved(x, c);
      else { const r = y.map((q, i) => q / c[i]).filter(Number.isFinite).sort((a, b) => a - b); const f = r.length ? r[r.length >> 1] : 1; c = c.map((q) => q * f); } // the library's curve on the reading's brightness
      return { name, x, y: c, color: COLOURS[k] };
    });
    const under = removed ? y : Array.from(continuumRemoved(x, y));
    return { x, y, curves, labels: absorptions(x, under) };
  }, [reading.set, reading.i, removed, others, m, lib]);
  const btn = { padding: "2px 8px", fontSize: "var(--font-size-sm)" };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, color: "#1a2028" }} data-spectrum="">
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {onStep && <button type="button" className="gs-btn gs-btn--sm" style={btn} onClick={() => onStep(-1)} aria-label={tr("Previous")}>‹</button>}
        <strong style={{ fontSize: "var(--font-size-base)" }}>{depthText(reading)}</strong>
        {onStep && <button type="button" className="gs-btn gs-btn--sm" style={btn} onClick={() => onStep(1)} aria-label={tr("Next")}>›</button>}
        {note && <span style={{ fontSize: "var(--font-size-sm)", color: "#65717e" }}>{note}</span>}
        <span style={{ flex: 1 }} />
        {onClose && <X role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Close")} size={15} style={{ cursor: "pointer", color: "#55606e" }} onClick={onClose} />}
      </div>
      {m && (
        <div style={{ fontSize: "var(--font-size-base)" }} role="status">
          <span title={m.angle != null ? tr("Angle {a}°", { a: m.angle }) : undefined}>{likelyText(m)}</span>
          {m.aloh != null && <span> · {tr("Al-OH {nm} nm", { nm: m.aloh })}</span>}
          {m.also.length > 0 && <div style={{ fontSize: "var(--font-size-sm)", color: "#55606e", display: "flex", gap: 8, flexWrap: "wrap" }}>{tr("Also close:")}{m.also.map((name) => <label key={name}><input type="checkbox" checked={others.includes(name)} onChange={(e) => setOthers((o) => (e.target.checked ? [...o, name] : o.filter((x) => x !== name)))} /> {name}</label>)}</div>}
        </div>
      )}
      <Plot x={plot.x} y={plot.y} curves={plot.curves} labels={plot.labels} zoomed={removed} />
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: "var(--font-size-sm)", color: "#55606e" }}>
        <label><input type="checkbox" checked={removed} onChange={(e) => setRemoved(e.target.checked)} /> {tr("Continuum removed")}</label>
        {plot.curves.map((c) => <span key={c.name} style={{ color: c.color }}>- - {c.name} (USGS)</span>)}
      </div>
    </div>
  );
}

// the core photo window: the reading inside the photo's interval nearest the depth clicked (its first, with no click), with how far off it is
export function PhotoSpectrum({ spectra, holeId, photo, depth }) {
  const at = depth === "" ? NaN : Number(depth);
  const r = nearestReading(spectra, holeId, Number.isFinite(at) ? at : photo.from, photo.from, photo.to);
  if (!r) return null;
  const off = Number.isFinite(at) && r.gap > 0.005 ? tr("{gap} m away", { gap: +r.gap.toFixed(2) }) : null;
  return <div data-photo-spectrum="" style={{ padding: 8, borderTop: "1px solid var(--color-border)", background: "#ffffff" }}><SpectrumPanel reading={r} note={off} /></div>;
}
