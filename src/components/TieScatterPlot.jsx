// TASKS.csv #2981 (split from #2000) — the levelling tie scatter, as Main & Champion (2022) read it before trusting a level: each tie site's
// survey value (x) against the reference's (y) on log axes, the 1:1 line, the median-ratio line and the Huber line; a tie the Huber fit gives
// less weight is drawn hollow. data: lib/levelling.js tieScatter. SVG presentation colours from theme.js (an exported figure keeps them).
import React from "react";
import { t as tr } from "../lib/i18n.js";
import { colors, fontSizes } from "../lib/theme.js";

const W = 440, H = 300, PL = 52, PB = 40, PR = 8, PT = 8; // #5779: larger, its key beside it
const fmt = (v) => (v >= 100 ? Math.round(v).toLocaleString() : v >= 1 ? String(+v.toPrecision(3)) : String(+v.toPrecision(2)));

export default function TieScatterPlot({ data, reference, survey, unit }) {
  if (!data) return null;
  const { lo, hi } = data, X = (v) => PL + ((v - lo) / (hi - lo)) * (W - PL - PR), Y = (v) => H - PB - ((v - lo) / (hi - lo)) * (H - PB - PT);
  const ticks = [];
  for (let d = Math.ceil(lo); d <= Math.floor(hi); d++) ticks.push(d);
  if (ticks.length < 2) ticks.splice(0, ticks.length, lo + (hi - lo) * 0.25, lo + (hi - lo) * 0.75);
  const line = (f, key, stroke, dash) => <line key={key} x1={X(lo)} y1={Y(f(lo))} x2={X(hi)} y2={Y(f(hi))} stroke={stroke} strokeWidth={1.6} strokeDasharray={dash} />;
  const down = data.points.filter((p) => p.down).length;
  const row = (colour, style, text) => <div><span style={{ display: "inline-block", width: 20, borderTop: `2px ${style} ${colour}`, verticalAlign: "middle", marginInlineEnd: 7 }} />{text}</div>;
  return (
    <div style={{ display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={tr("Tie scatter: the survey's value against the reference's at each tie site")} style={{ flexShrink: 0, background: colors.bg || "#ffffff" }}>
        <defs><clipPath id="tie-clip"><rect x={PL} y={PT} width={W - PL - PR} height={H - PB - PT} /></clipPath></defs>
        <rect x={PL} y={PT} width={W - PL - PR} height={H - PB - PT} fill="#fbfbfc" stroke={colors.border || "#c9ced4"} />
        {ticks.map((d) => <g key={d}>
          <line x1={X(d)} x2={X(d)} y1={PT} y2={H - PB} stroke="#e6e8eb" /><line x1={PL} x2={W - PR} y1={Y(d)} y2={Y(d)} stroke="#e6e8eb" />
          <text x={X(d)} y={H - PB + 15} textAnchor="middle" fontSize={fontSizes.base} fill={colors.textMuted || "#65717e"}>{fmt(10 ** d)}</text>
          <text x={PL - 5} y={Y(d) + 4} textAnchor="end" fontSize={fontSizes.base} fill={colors.textMuted || "#65717e"}>{fmt(10 ** d)}</text>
        </g>)}
        <text x={(PL + W - PR) / 2} y={H - 6} textAnchor="middle" fontSize={fontSizes.base} fill={colors.textSecondary || "#55606e"}>{tr("{s} ({u})", { s: survey, u: unit })}</text>
        <text x={12} y={(PT + H - PB) / 2} textAnchor="middle" fontSize={fontSizes.base} fill={colors.textSecondary || "#55606e"} transform={`rotate(-90 12 ${(PT + H - PB) / 2})`}>{tr("{s} ({u})", { s: reference, u: unit })}</text>
        <g clipPath="url(#tie-clip)">
          {line((v) => v, "one", "#9aa3ad", "4 3")}
          {data.median != null && line((v) => v + data.median, "med", "#0072B2")}
          {data.huber && line((v) => data.huber.a + data.huber.b * v, "hub", "#D55E00", "6 2")}
          {data.points.map((p, i) => <circle key={i} cx={X(p.x)} cy={Y(p.y)} r={3.4} fill={p.down ? "none" : "#2a3444"} stroke="#2a3444" strokeWidth={0.9} />)}
        </g>
      </svg>
      <div data-tie-key="" style={{ flex: "1 1 200px", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.7 }}>
        {row("#9aa3ad", "dashed", tr("1:1 (no difference)"))}
        {data.median != null && row("#0072B2", "solid", tr("Median ratio"))}
        {data.huber && row("#D55E00", "dashed", tr("Huber line"))}
        {data.huber && down > 0 && <div>○ {tr("{n} tie(s) weigh less in the line", { n: down })}</div>}
        <div style={{ color: "var(--color-text-muted)", marginTop: 8, lineHeight: 1.45 }}>{tr("Widely scattered ties, or a line that bends away at either end: do not trust the level there.")}</div>
      </div>
    </div>
  );
}
