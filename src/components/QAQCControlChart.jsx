// TASKS.csv #5779 (group 6) — the control chart of both QC windows (QAQCPanel for the drillholes, SurfaceQaqcPanel for the surface programs): results in order, the expected value and the
// 2 / 3 SD bands with their values at the ends of the lines. points: [{ value, q, bound, out2, out3, unresolved, title }]; limits: { mean, sd }.
import React from "react";
import { arrMin, arrMax } from "../lib/arrayStats.js"; // #371 — no Math.min/max(...spread)
import { fontSizes } from "../lib/theme.js"; // #385 — SVG font-size attributes on the type scale
import { t as tr, fmtNum } from "../lib/i18n.js";

export default function ControlChart({ points, limits, order }) {
  if (!limits || !points.length) return null;
  const w = 1046, h = 340, padL = 16, padR = 118, padT = 14, padB = 26;
  const plotW = w - padL - padR, plotH = h - padT - padB, sdAt = (k) => limits.mean + k * limits.sd;
  const at = (p) => (p.q ? p.bound : p.value); // a "<x" / ">x" result is drawn at its limit, hollow when it can't be judged
  const lo = Math.min(sdAt(-3), arrMin(points.map(at))), hi = Math.max(sdAt(3), arrMax(points.map(at))), room = ((hi - lo) || 1) * 0.08;
  const vMin = lo - room, vMax = hi + room;
  const y = (v) => padT + plotH - ((v - vMin) / (vMax - vMin)) * plotH;
  const x = (i) => points.length > 1 ? padL + 18 + (i / (points.length - 1)) * (plotW - 36) : padL + plotW / 2;
  const places = Math.max(0, Math.min(6, limits.sd > 0 ? 1 - Math.floor(Math.log10(limits.sd)) : 4)); // the lines' values to the SD's second figure
  const band = (k, fill) => <rect x={padL} y={y(sdAt(k))} width={plotW} height={Math.max(0, y(sdAt(-k)) - y(sdAt(k)))} fill={fill} />;
  // each line's value at its end; when a stray squeezes them together the outer ones keep theirs only where there is room
  const gap2 = Math.abs(y(limits.mean) - y(sdAt(2))), gap3 = Math.abs(y(sdAt(2)) - y(sdAt(3))), gapM3 = Math.abs(y(limits.mean) - y(sdAt(3)));
  const show2 = gap2 >= 13 && gap3 >= 13, show3 = gapM3 >= 13;
  const line = (v, stroke, dash, name, shown) => (
    <g key={name}><line x1={padL} y1={y(v)} x2={w - padR} y2={y(v)} stroke={stroke} strokeWidth={dash ? 1 : 1.6} strokeDasharray={dash} />
      {shown && <text x={w - padR + 8} y={y(v) + 4} fontSize={fontSizes.base} fill="#55606e">{name} {fmtNum(v, { maximumFractionDigits: places })}</text>}</g>
  );
  return (
    <svg data-control-chart="" viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label={tr("Control chart")} style={{ display: "block", direction: "ltr" }}>
      {band(3, "#fdeceb")}
      {band(2, "#f8ead8")}
      {line(sdAt(3), "#d9534f", "3,3", "+3SD", show3)}{line(sdAt(2), "#e2a63c", "5,3", "+2SD", show2)}{line(limits.mean, "#1e5a9c", undefined, tr("Mean"), true)}{line(sdAt(-2), "#e2a63c", "5,3", "−2SD", show2)}{line(sdAt(-3), "#d9534f", "3,3", "−3SD", show3)}
      {points.length > 1 && <polyline fill="none" stroke="#55606e" strokeWidth="1" points={points.map((p, i) => `${x(i)},${y(at(p))}`).join(" ")} />}
      {points.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(at(p))} r={4.5} fill={p.out3 ? "#d9534f" : p.out2 ? "#e2a63c" : p.unresolved ? "#ffffff" : "#4a9be0"} stroke={p.unresolved ? "#55606e" : "#ffffff"} strokeWidth="1"><title>{p.title}</title></circle>
      ))}
      <text x={padL + plotW / 2} y={h - 7} fontSize={fontSizes.base} fill="#65717e" textAnchor="middle">{order}</text>
    </svg>
  );
}
