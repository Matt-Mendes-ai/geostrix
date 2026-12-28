// TASKS.csv #5988 — the hole-out check's errors by hole (lib/crossValRows.js errorsByHole): the holes that carry most of the squared error first, five shown and
// the rest in a fold. In the window and the check's CSV only: nothing by hole is kept with the model (#5987).
import React, { useMemo } from "react";
import { t as tr } from "../lib/i18n.js";
import { errorsByHole, sigText } from "../lib/crossValRows.js";
import MoreFold from "./MoreFold.jsx";

const FIRST = 5, num = { textAlign: "end", padding: "3px 6px", whiteSpace: "nowrap" }, name = { ...num, textAlign: "start", overflow: "hidden", textOverflow: "ellipsis" };
export default function ErrorsByHole({ result, unit }) {
  const all = useMemo(() => errorsByHole(result), [result]);
  if (all.length < 2) return null;
  const cut = all.length > FIRST + 1 ? FIRST : all.length; // no fold for one hole
  const list = (rows, head) => (
    <table aria-label={tr("Errors by hole")} style={{ width: "100%", tableLayout: "fixed", borderCollapse: "collapse", fontSize: "var(--font-size-sm)", color: "var(--color-text)" }}>
      <colgroup><col style={{ width: "28%" }} /><col style={{ width: "18%" }} /><col style={{ width: "18%" }} /><col style={{ width: "18%" }} /><col style={{ width: "18%" }} /></colgroup>
      {head && <thead style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}><tr>
        {[tr("Hole"), tr("Composites"), <bdi key="r" dir="ltr">{`RMSE${unit ? `, ${unit}` : ""}`}</bdi>, tr("Plain average"), tr("Error share")].map((h, i) => <th key={i} scope="col" title={i === 4 ? tr("Its part of the total squared error") : undefined} style={{ ...(i ? num : name), whiteSpace: "normal", verticalAlign: "bottom", fontWeight: 600, borderBottom: "1px solid var(--color-border)" }}>{h}</th>)}
      </tr></thead>}
      <tbody>{rows.map((h, i) => <tr key={h.hole ?? `none${i}`} style={{ borderBottom: "1px solid var(--color-border-light)" }}>
        <td style={name} title={h.hole ?? undefined}><bdi>{h.hole ?? "—"}</bdi></td><td style={num}>{h.n.toLocaleString()}</td><td style={num}><bdi dir="ltr">{sigText(h.rmse)}</bdi></td><td style={num}><bdi dir="ltr">{sigText(h.averageRmse)}</bdi></td>
        <td style={num}><bdi dir="ltr">{h.share > 0 && h.share < 0.005 ? "<1" : Math.round(100 * h.share)} %</bdi></td>
      </tr>)}</tbody>
    </table>
  );
  return (
    <div data-hole-out-by-hole="">
      <b>{tr("Errors by hole")}</b>
      {list(all.slice(0, cut), true)}
      {cut < all.length && <MoreFold summary={tr("{n} more", { n: all.length - cut })} style={{ marginTop: 6, marginBottom: 0 }}>{list(all.slice(cut), false)}</MoreFold>}
    </div>
  );
}
