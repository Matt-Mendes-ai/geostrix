// TASKS.csv #5790 — the results of a Report section as a table (lib/sectionResultTable.js): drawn by SectionReport.jsx, in its colours.
import React from "react";
import { t as tr } from "../lib/i18n.js";
import { TABLE_GAP } from "../lib/sectionResultTable.js";

export default function SectionResultTable({ form, x, y, fs, noteSize = 10, bars = true /* the drawing marks its results with these two bars; a sheet colours its holes by grade */, element, colours: { INK, QUIET, PAY, HIGH } }) {
  const { halves, w, notes } = form, at = [0.02, 0.4, 0.56, 0.78, 0.985]; // the name's left edge, then each number's right edge
  const heads = [tr("Hole"), tr("From (m)"), tr("To (m)"), tr("Length (m)"), element];
  return (
    <g data-result-table="" transform={`translate(${x} ${y})`}>
      {halves.map((lines, k) => {
        const end = fs(24) + lines.length * fs(18);
        return (
          <g key={k} transform={k ? `translate(${k * (w + TABLE_GAP)} 0)` : undefined}>
            <line x1="0" y1="0.75" x2={w} y2="0.75" stroke={INK} strokeWidth="1.5" />
            {heads.map((t, i) => <text key={i} x={i ? w * at[i] : w * at[0] + fs(12)} y={fs(16)} textAnchor={i ? "end" : "start"} fontSize={fs(12)} fontWeight="700" fill={INK}>{t}</text>)}
            <line x1="0" y1={fs(23)} x2={w} y2={fs(23)} stroke={INK} strokeWidth="1" />
            {lines.map((l, i) => {
              const top = fs(24) + i * fs(18), base = top + fs(13);
              return (
                <g key={i} data-result-line={l.incl ? "incl" : ""}>
                  {i > 0 && !l.incl && <line x1="0" y1={top} x2={w} y2={top} stroke={QUIET} strokeOpacity="0.35" strokeWidth="0.8" />}
                  {bars && <rect x={w * at[0]} y={top + fs(4)} width={fs(5)} height={fs(10)} fill={l.incl ? HIGH : PAY} />}
                  <text x={w * at[0] + fs(l.incl ? 24 : 12)} y={base} fontSize={fs(12)} fontWeight={l.incl ? undefined : "700"} fill={l.incl ? QUIET : INK}>{l.hole}</text>
                  {l.cells.map((c, j) => <text key={j} x={w * at[j + 1]} y={base} textAnchor="end" fontSize={fs(12)} fontWeight={!l.incl && j === 3 ? "700" : undefined} fill={INK}>{c}</text>)}
                </g>
              );
            })}
            <line x1="0" y1={end + 1} x2={w} y2={end + 1} stroke={INK} strokeWidth="1.5" />
          </g>
        );
      })}
      {notes && <text x="0" y={form.h - fs(3)} fontSize={fs(noteSize)} fill={QUIET}>{notes}</text>}
    </g>
  );
}
