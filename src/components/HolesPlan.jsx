// TASKS.csv #5945 — the holes from above, small, with what a cut takes over them (the slab of the 3D slice, a typed section, the lines of a fence series): the same metres both ways, north up.
// traces: the view's ({ wx, wy }, world); lit(trace, i): drawn dark; over({ X, Y, k }): the cut, in the drawing's own pixels; extra: points [x, y] the frame must hold too
import React, { useMemo } from "react";
import { acrossLabel } from "../lib/metreUnits.js";
import { t as tr } from "../lib/i18n.js";

const W = 104, MOST = 1500; // holes drawn: past it, evenly thinned
const NICE = [1, 2, 5];
const barOf = (metres) => { const p = 10 ** Math.floor(Math.log10(metres)); return p * (NICE.filter((n) => n * p <= metres).pop() || 1); };

export function planFrame(traces, extra = []) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const take = (x, y) => { if (!Number.isFinite(x) || !Number.isFinite(y)) return; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const t of traces || []) for (let i = 0; i < (t.wx?.length || 0); i++) take(t.wx[i], t.wy[i]);
  for (const [x, y] of extra) take(x, y);
  if (!(x1 >= x0)) return null;
  const w = Math.max(x1 - x0, 1), h = Math.max(y1 - y0, 1), H = Math.round(Math.min(190, Math.max(96, (W * h) / w))), k = Math.min((W - 14) / w, (H - 14) / h);
  return { W, H, k, X: (x) => W / 2 + (x - (x0 + x1) / 2) * k, Y: (y) => H / 2 - (y - (y0 + y1) / 2) * k };
}

export default function HolesPlan({ traces, lit = null, over = null, extra }) {
  const f = useMemo(() => planFrame(traces, extra), [traces, extra]);
  if (!f) return null;
  const step = Math.max(1, Math.ceil((traces || []).length / MOST)), bar = barOf(40 / f.k), px = (v) => v.toFixed(1);
  return (
    <svg className="lr-plan" dir="ltr" width={f.W} height={f.H} viewBox={`0 0 ${f.W} ${f.H}`} role="img" aria-label={tr("The holes from above")}>
      {over?.(f)}
      {(traces || []).map((t, i) => { if (i % step || !t.wx?.length) return null; const c = !lit || lit(t, i) ? "var(--color-text)" : "var(--color-text-disabled)"; return <g key={i} stroke={c} fill={c}><path fill="none" d={`M${t.wx.map((x, j) => `${px(f.X(x))} ${px(f.Y(t.wy[j]))}`).join("L")}`} /><circle cx={px(f.X(t.wx[0]))} cy={px(f.Y(t.wy[0]))} r="1.5" stroke="none" /></g>; })}
      <path d={`M${f.W - 9} 16V6M${f.W - 12} 9l3-4 3 4M5 ${f.H - 5}h${px(bar * f.k)}`} fill="none" stroke="var(--color-text-muted)" strokeWidth="1.2" />
      <text x="5" y={f.H - 9}>{acrossLabel(`${bar.toLocaleString()} m`)}</text>
    </svg>
  );
}
