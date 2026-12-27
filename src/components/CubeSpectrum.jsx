// TASKS.csv #5927 — the graph of a pixel's spectrum: the mean as a line, the lowest and highest of its pixels as a pale band, the bands with no data grey,
// and a library mineral dashed on the pixel's brightness. With the continuum removed, the shortwave absorptions and the wavelength of the deepest.
import React, { useMemo } from "react";
import { t as tr } from "../lib/i18n.js";
import { continuumRemoved } from "../lib/spectra/match.js";
import { REMOVED_FROM, graphBands, graphRuns } from "../lib/cubeGraph.js";

const L = 44, R = 10, T = 20, B = 24, LINE = "#1a2028", MINERAL = "#c2541f";
const fix = (v, top) => (top >= 10 ? Math.round(v).toLocaleString() : v.toFixed(2));

// wl: nm per band (any order); mean, lo, hi: per band, NaN where none; empty: the bands with no data; library: the mineral's reflectance at the bands | null; removed: false, or the words for the continuum removed; name: the graph's own; w, h: its size
export default function CubeSpectrum({ wl, mean, lo, hi, empty, library, removed, name, w, h }) {
  const g = useMemo(() => {
    const order = graphBands(wl, removed), x = order.map((i) => wl[i]), pick = (a) => a && order.map((i) => a[i]);
    let y = pick(mean), low = removed ? null : pick(lo), high = removed ? null : pick(hi), lib = pick(library);
    if (removed) { y = Array.from(continuumRemoved(x, y)); if (lib) lib = Array.from(continuumRemoved(x, lib)); }
    else if (lib) { const r = y.map((v, i) => v / lib[i]).filter(Number.isFinite).sort((a, b) => a - b), f = r.length ? r[r.length >> 1] : 1; lib = lib.map((v) => v * f); }
    let a = Infinity, b = -Infinity;
    for (const s of [y, low, high, lib]) if (s) for (const v of s) if (Number.isFinite(v)) { if (v < a) a = v; if (v > b) b = v; }
    if (!(b > a)) { a = Number.isFinite(a) ? a - 0.05 : 0; b = a + 0.1; }
    const pad = 0.07 * (b - a);
    a -= pad; b += pad;
    if (!removed && a > 0) a = 0;
    let deep = -1;
    if (removed) for (let i = 1; i < y.length - 1; i++) if (y[i] < 0.995 && (deep < 0 || y[i] < y[deep])) deep = i;
    return { x, y, low, high, lib, a, b, deep, grey: removed ? { runs: [] } : graphRuns(wl, empty) };
  }, [wl, mean, lo, hi, empty, library, removed]);
  const x0 = removed ? REMOVED_FROM : Math.floor(g.x[0] / 50) * 50, x1 = g.x[g.x.length - 1];
  const px = (v) => L + ((v - x0) / (x1 - x0 || 1)) * (w - L - R), py = (v) => T + (1 - (v - g.a) / (g.b - g.a)) * (h - T - B);
  const path = (ys) => { let d = "", pen = false; g.x.forEach((v, i) => { if (!Number.isFinite(ys[i])) { pen = false; return; } d += `${pen ? "L" : "M"}${px(v).toFixed(1)} ${py(ys[i]).toFixed(1)}`; pen = true; }); return d; };
  const between = () => { // the pale band, piece by piece
    let d = "", run = [];
    for (let i = 0; i <= g.x.length; i++) {
      if (i < g.x.length && Number.isFinite(g.low[i])) { run.push(i); continue; }
      if (run.length > 1) d += `M${run.map((k) => `${px(g.x[k]).toFixed(1)} ${py(g.high[k]).toFixed(1)}`).join("L")}L${run.reverse().map((k) => `${px(g.x[k]).toFixed(1)} ${py(g.low[k]).toFixed(1)}`).join("L")}Z`;
      run = [];
    }
    return d;
  };
  const step = x1 - x0 > 1200 ? 500 : x1 - x0 > 500 ? 200 : 100, ticks = [];
  for (let v = Math.ceil(x0 / step) * step; v <= x1; v += step) if (px(v) < w - R - 64) ticks.push(v);
  const text = (x, y, s, anchor = "middle", fill = "#55606e") => <text x={x} y={y} fontSize="11" textAnchor={anchor} fill={fill}>{s}</text>;
  const { runs, water } = g.grey, mid = runs.length ? (px(runs[0][0]) + px(runs[runs.length - 1][1])) / 2 : 0;
  return (
    <svg dir="ltr" data-cube-spectrum="" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={name} style={{ display: "block", flex: "none", background: "#ffffff" }}>
      {text(0, 12, removed || tr("Reflectance"), "start")}
      {runs.map(([a, b]) => <rect key={a} x={px(a)} y={T} width={Math.max(1, px(b) - px(a))} height={h - T - B} fill="#eef0f3" />)}
      {runs.length > 0 && text(Math.max(230, mid), 12, water ? tr("Grey: water vapour, no data") : tr("Grey: no data"))}
      {[0, 0.5, 1].map((f) => { const v = g.a + f * (g.b - g.a); return <g key={f}><line x1={L} x2={w - R} y1={py(v)} y2={py(v)} stroke="#e6e8eb" />{text(L - 5, py(v) + 4, fix(v, g.b), "end")}</g>; })}
      {ticks.map((v) => <g key={v}><line x1={px(v)} x2={px(v)} y1={h - B} y2={h - B + 3} stroke="#94a1b0" />{text(px(v), h - B + 14, v.toLocaleString())}</g>)}
      {text(w - R, h - B + 14, `${Math.round(x1).toLocaleString()} nm`, "end")}
      <line x1={L} x2={w - R} y1={h - B} y2={h - B} stroke="#94a1b0" />
      {g.low && <path d={between()} fill={LINE} opacity="0.14" />}
      {g.lib && <path d={path(g.lib)} fill="none" stroke={MINERAL} strokeWidth="1.3" strokeDasharray="5 3" />}
      <path d={path(g.y)} fill="none" stroke={LINE} strokeWidth="1.5" />
      {g.deep > 0 && <><line x1={px(g.x[g.deep])} x2={px(g.x[g.deep])} y1={T} y2={h - B} stroke="#94a1b0" strokeDasharray="2 3" />{text(Math.max(150, px(g.x[g.deep])), 12, `${Math.round(g.x[g.deep]).toLocaleString()} nm`, "middle", LINE)}</>}
    </svg>
  );
}
