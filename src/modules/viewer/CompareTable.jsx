// TASKS.csv #5302a — Compare's numbers, in the Strat. stack pane under the interpretation row (not over the view): the share of the box where the two
// differ, and the volume table (rows: A's unit, columns: B's unit, Mm³; the diagonal agrees). Its totals are each unit's volume in A and in B.
// TASKS.csv #6104 — all of it on the ground both models speak of; under it, what only one of them names, when there is any.
import { t as tr } from "../../lib/i18n.js";
import { NONE } from "../../lib/interpretationCompare.js";
import { fig } from "../../lib/metreUnits.js"; // TASKS.csv #5334

const cell = { padding: "1px 4px", textAlign: "right", whiteSpace: "nowrap" };
const mm3 = (v) => (v / 1e6).toFixed(2);

// r: compareBlocks(...) or null; nameA, nameB: the two interpretations' names
export default function CompareTable({ r, nameA, nameB }) {
  if (!r) return <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginBottom: 8 }}>{tr("Not solved yet")}</div>;
  const label = (u) => (u === NONE ? "—" : u); // no unit there
  const used = r.names.map((_, i) => r.m3[i].some((v) => v > 0) || r.m3.some((row) => row[i] > 0));
  const idx = r.names.map((_, i) => i).filter((i) => used[i]);
  const rowSum = (i) => r.m3[i].reduce((t, v) => t + v, 0), colSum = (j) => r.m3.reduce((t, row) => t + row[j], 0);
  return (
    <div style={{ fontSize: "var(--font-size-sm)", marginBottom: 8 }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{r.share == null ? "—" : tr("{pct}% differs", { pct: (r.share * 100).toFixed(1) })}</div>
      {idx.length > 0 && <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", fontVariantNumeric: "tabular-nums" }}>
          <caption style={{ textAlign: "left", color: "var(--color-text-muted)", paddingBottom: 2 }}>{`${nameA} ↓  ${nameB} →  (Mm³)`}</caption>
          <thead><tr><th />{idx.map((j) => <th key={j} scope="col" style={cell}>{label(r.names[j])}</th>)}<th scope="col" style={cell}>Σ</th></tr></thead>
          <tbody>
            {idx.map((i) => (
              <tr key={i}>
                <th scope="row" style={{ ...cell, textAlign: "left" }}>{label(r.names[i])}</th>
                {idx.map((j) => <td key={j} style={{ ...cell, color: i === j ? "var(--color-text-muted)" : r.m3[i][j] > 0 ? "var(--color-text)" : "var(--color-border)" }}>{fig(mm3(r.m3[i][j]))}</td>)}
                <td style={{ ...cell, fontWeight: 600 }}>{fig(mm3(rowSum(i)))}</td>
              </tr>
            ))}
            <tr><th scope="row" style={{ ...cell, textAlign: "left" }}>Σ</th>{idx.map((j) => <td key={j} style={{ ...cell, fontWeight: 600 }}>{fig(mm3(colSum(j)))}</td>)}<td style={{ ...cell, fontWeight: 600 }}>{fig(mm3(r.totalM3))}</td></tr>
          </tbody>
        </table>
      </div>}
      {[[nameA, r.onlyA], [nameB, r.onlyB]].map(([name, v], k) => Number(mm3(v)) > 0 && <div key={k} style={{ marginTop: 4, overflowWrap: "anywhere" }}>{tr("Only {name}: {v}", { name, v: `${fig(mm3(v))} Mm³` })}</div>)}
    </div>
  );
}
