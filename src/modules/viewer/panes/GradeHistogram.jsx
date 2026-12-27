// TASKS.csv #5779 (Matt: "Build as drawn") — the samples of the chosen element on a log scale: at or above the cut-off in gold, below detection as a hollow bar. The cut-off line follows
// the box as it is typed (draft: useShellCutPreview's makeDraft), without re-rendering the pane.
// TASKS.csv #5853 (style A) — the line has a handle to drag (onCut), P75 / P90 / P95 (marks) are pressed above it, and the counts stand on the picture: the samples below detection over
// their bar, the share at or above the cut-off (shareAt) at the end.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { logTicks } from "../../../lib/gradeHistogram.js";
import { stepped } from "../../../lib/niceStep.js";
import { t as tr } from "../../../lib/i18n.js";

const W = 256, H = 56, T = 18, B = T + H, X0 = 27, GREY = "#637784", INK = "#44525c", BROWN = "#6b430b";
// the marks' words side by side: each at its own place, moved right only as far as the one before it needs
export function markPlaces(marks, px, gap = 24) {
  let last = -Infinity; const out = marks.map(([name, v]) => { const x = px(v), at = Math.max(x, last + gap); last = at; return { name, v, x, at }; });
  let end = W - 9; for (let i = out.length - 1; i >= 0; i--) { out[i].at = Math.min(out[i].at, end); end = out[i].at - gap; }
  return out;
}
export default function GradeHistogram({ hist, cutoff, draft, marks = [], shareAt = null, onCut = null }) {
  const typed = useSyncExternalStore(draft.subscribe, draft.get, draft.get), cut = typed ?? cutoff, svg = useRef(null), drag = useRef(null);
  useEffect(() => { if (drag.current === "done") { drag.current = null; draft.set(null); } }, [cutoff, draft]); // the value let go is the pane's now
  if (!hist) return null;
  const { lo, hi, bins } = hist, max = bins.reduce((a, b) => (b > a ? b : a), 0), bw = (W - X0) / bins.length, px = (v) => X0 + ((Math.log10(v) - lo) / (hi - lo)) * (W - X0);
  const at = cut > 0 ? Math.min(W - 5, Math.max(X0, px(cut))) : null, share = shareAt ? shareAt(cut) : null;
  const under = (e) => { const r = svg.current.getBoundingClientRect(), x = Math.min(W, Math.max(X0, ((e.clientX - r.left) / r.width) * W)); return +(10 ** (lo + ((x - X0) / (W - X0)) * (hi - lo))).toPrecision(3); };
  const end = () => { const v = draft.get(); if (drag.current !== "on") return; if (v == null || v === cutoff) { drag.current = null; draft.set(null); } else { drag.current = "done"; onCut(v); } };
  const handle = onCut && { role: "slider", tabIndex: 0, "aria-label": tr("Cut-off"), "aria-valuenow": cut, "aria-valuemin": +(10 ** lo).toPrecision(3), "aria-valuemax": +(10 ** hi).toPrecision(3), style: { cursor: "ew-resize", touchAction: "none" },
    onPointerDown: (e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = "on"; }, onPointerMove: (e) => { if (drag.current === "on") draft.set(under(e)); }, onPointerUp: end, onPointerCancel: end,
    onKeyDown: (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d && cut > 0) { e.preventDefault(); onCut(stepped(cut, d)); } } };
  return (
    <svg ref={svg} data-grade-histogram="" dir="ltr" viewBox={`0 0 ${W} ${B + 14}`} role={onCut ? "group" : "img"} aria-label={tr("Grades of the samples, log scale, with the cut-off")} style={{ width: "100%", maxWidth: 420, display: "block" }}>
      {hist.below > 0 && <g><title>{`${tr("Below detection")}: ${hist.below.toLocaleString()}`}</title><rect x={2} y={T + 8} width={14} height={H - 8} rx={2} fill="none" stroke={GREY} strokeDasharray="2 2" />
        <text x={0} y={T + 3} fontSize={10} fill={INK}>{hist.below.toLocaleString()}</text><text x={9} y={B + 11} fontSize={10} fill={GREY} textAnchor="middle">{"<"}</text></g>}
      {bins.map((n, i) => { const h = Math.max(1, (n / max) * (H - 4)), on = cut > 0 && lo + ((i + 0.5) / bins.length) * (hi - lo) >= Math.log10(cut); return n ? <rect key={i} data-above={on || undefined} x={X0 + i * bw} y={B - h} width={Math.max(0.5, bw - 1)} height={h} rx={0.8} fill={!on ? "#a9bac5" : i >= bins.length * 0.8 ? "#b9541f" : i >= bins.length * 0.68 ? "#d17a2b" : "#e0a339"} /> : null; })}
      <line x1={X0} x2={W} y1={B} y2={B} stroke="#b9c2c9" />
      {logTicks(lo, hi).map((v) => { const x = px(v); return <text key={v} x={x} y={B + 11} fontSize={10} fill={GREY} textAnchor={x > W - 12 ? "end" : x < X0 + 8 ? "start" : "middle"}>{v}</text>; })}
      {share != null && <text x={W} y={T + 14} fontSize={11} fontWeight={700} fill="#7a4a08" textAnchor="end">{drag.current === "on" && typed != null ? `${typed} · ` : ""}{tr("{p} % above", { p: Math.round(100 * share) })}</text>}
      {at != null && <g {...handle}>{onCut && <rect x={at - 7} y={2} width={14} height={H + T - 2} fill="transparent" />}<line x1={at} x2={at} y1={T - 3} y2={B} stroke={BROWN} strokeWidth={1.6} />{onCut && <circle cx={at} cy={T - 4} r={4.5} fill="#fff" stroke={BROWN} strokeWidth={1.6} />}</g>}
      {markPlaces(marks.filter(([, v]) => v > 0 && v !== cut), px).map(({ name, v, x, at: tx }) => { const go = () => onCut?.(v); return (
        <g key={name} role="button" tabIndex={0} aria-label={`${name} ${v}`} style={{ cursor: "pointer" }} onClick={go} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }}>
          <title>{`${name} ${v}`}</title><rect x={tx - 11} y={0} width={22} height={T + 4} fill="transparent" /><path d={`M${tx} ${T - 4}L${x} ${T}v5`} fill="none" stroke={GREY} /><text x={tx} y={T - 7} fontSize={10} fill={INK} textAnchor="middle">{name}</text></g>); })}
    </svg>
  );
}
