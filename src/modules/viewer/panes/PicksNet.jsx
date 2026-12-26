// TASKS.csv #5779 (Matt: "Build as drawn") — the Structures pane's small stereonet (poles, lower hemisphere, equal area) beside how many picks are
// oriented, their mean plane and how tightly they cluster. The Stereonet button opens the full one.
import { useMemo } from "react";
import { t as tr } from "../../../lib/i18n.js";
import { polePath, typePicks } from "../../../lib/structurePicks.js";
import { num } from "./paneParts.jsx";

const C = 66, R = 62;
const Line = ({ name, value, title, note, amber = false }) => (
  <div title={title}>{name}<div style={{ fontSize: "var(--font-size-base)", fontWeight: 700, color: amber ? "var(--color-warn-text-strong)" : "var(--color-text)" }}>{value}</div>{note && <div style={{ color: amber ? "var(--color-warn-text)" : undefined }}>{note}</div>}</div>
);
export default function PicksNet({ rows, type, shown, note }) {
  const { n, picks, stats } = useMemo(() => typePicks(rows, type, shown), [rows, type, shown]);
  const dots = useMemo(() => polePath(picks, C, R), [picks]);
  const weak = !!stats?.noPreferred; // random planes give k near 2: no mean plane is offered then (#1066)
  const plane = !stats ? "—" : weak ? tr("none") : num(`${Math.round(stats.meanDip)}° → ${String(Math.round(stats.meanDipDir) % 360).padStart(3, "0")}°`);
  const k = !stats ? "—" : num(Number.isFinite(stats.k) ? stats.k.toFixed(stats.k < 100 ? 1 : 0) : "∞");
  return (
    <div data-picks-net="" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
      <svg dir="ltr" viewBox="0 0 132 132" role="img" aria-label={tr("Poles of the {n} oriented picks, lower hemisphere", { n: picks.length })} style={{ width: 132, maxWidth: "100%", flex: "0 1 auto", display: "block" }}>
        <circle cx={C} cy={C} r={R} fill="#fff" stroke="#637784" />
        <path d={`M${C} ${C - R}v5M${C} ${C + R}v-5M${C - R} ${C}h5M${C + R} ${C}h-5M${C - 3} ${C}h6M${C} ${C - 3}v6`} stroke="#637784" />
        <path d={dots} fill="none" stroke="#006965" strokeOpacity={0.55} strokeWidth={3} strokeLinecap="round" />
        <text x={C} y={C - R + 14} fontSize={9.5} textAnchor="middle" fill="#637784">N</text>
      </svg>
      <div style={{ flex: "1 1 84px", display: "flex", flexDirection: "column", gap: 7, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
        <Line name={tr("Oriented")} value={num(`${picks.length.toLocaleString()} / ${n.toLocaleString()}`)} {...note} />
        <Line name={tr("Mean plane")} value={plane} title={tr("Dip and dip direction of the mean of the picks")} />
        <Line name={tr("Clustering (k)")} value={k} amber={weak} note={weak ? tr("no preferred orientation") : null} title={tr("Fisher k: random planes give about 2, one tight set 20 or more")} />
      </div>
    </div>
  );
}
