// TASKS.csv #5779 (Matt: "Build as drawn") — the samples of the chosen element on a log scale: at or above the cut-off in gold, below detection as a
// hollow bar. The cut-off line follows the box as it is typed (draft: useShellCutPreview's makeDraft), without re-rendering the pane.
import { useSyncExternalStore } from "react";
import { logTicks } from "../../../lib/gradeHistogram.js";
import { t as tr } from "../../../lib/i18n.js";

const W = 256, H = 54, X0 = 22, GREY = "#637784";
export default function GradeHistogram({ hist, cutoff, draft }) {
  const typed = useSyncExternalStore(draft.subscribe, draft.get, draft.get), cut = typed ?? cutoff;
  if (!hist) return null;
  const { lo, hi, bins } = hist, max = bins.reduce((a, b) => (b > a ? b : a), 0), bw = (W - X0) / bins.length, px = (v) => X0 + ((Math.log10(v) - lo) / (hi - lo)) * (W - X0);
  const at = cut > 0 ? Math.min(W - 0.75, Math.max(X0, px(cut))) : null;
  return (
    <svg data-grade-histogram="" dir="ltr" viewBox={`0 0 ${W} ${H + 14}`} role="img" aria-label={tr("Grades of the samples, log scale, with the cut-off")} style={{ width: "100%", maxWidth: 420, display: "block" }}>
      {hist.below > 0 && <><rect x={1} y={1} width={12} height={H - 1} fill="none" stroke={GREY} strokeDasharray="2 2"><title>{`${tr("Below detection")}: ${hist.below.toLocaleString()}`}</title></rect><text x={7} y={H + 11} fontSize={9.5} fill={GREY} textAnchor="middle">{"<"}</text></>}
      {bins.map((n, i) => { const h = Math.max(1, (n / max) * (H - 4)); return n ? <rect key={i} x={X0 + i * bw} y={H - h} width={bw - 0.6} height={h} fill={cut > 0 && lo + ((i + 0.5) / bins.length) * (hi - lo) >= Math.log10(cut) ? "#e0a339" : "#9fb3c0"} /> : null; })}
      {at != null && <line x1={at} x2={at} y1={0} y2={H} stroke="#8a5a14" strokeWidth={1.5} />}
      <line x1={X0} x2={W} y1={H} y2={H} stroke="#b9c2c9" />
      {logTicks(lo, hi).map((v) => { const x = px(v); return <text key={v} x={x} y={H + 11} fontSize={9.5} fill={GREY} textAnchor={x > W - 12 ? "end" : x < X0 + 8 ? "start" : "middle"}>{v}</text>; })}
    </svg>
  );
}
