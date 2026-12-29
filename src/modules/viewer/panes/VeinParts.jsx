// TASKS.csv #5585 / #5586 — what the holes say about a vein solid, for the Vein pane's result and the solid's card: its volume between the holes and past
// them, the holes that go through it and logged no vein, and a warning when the walls miss the logged vein by more than its own thickness
import { t as tr } from "../../../lib/i18n.js";
import { fig } from "../../../lib/metreUnits.js";
import { veinAbove, veinWaste, veinFarSearch, veinParts, veinMissM } from "../../../lib/paneSteps.js";
import { StepNumbers } from "../../../components/StepPane.jsx";

const m3 = (v) => Number(v.toPrecision(3)).toLocaleString();
export const veinPartRows = (parts, barren, above, faults, twice, waste) => [
  parts && !parts.groups && { label: tr("Between / past the holes"), value: `${fig(`${m3(parts.between)} / ${m3(parts.past)}`)} m³` },
  barren?.length > 0 && { label: tr("Barren holes inside"), value: barren.length.toLocaleString(), level: "some", title: barren.join(", ") },
  twice?.length > 0 && { label: tr("Holes cutting it twice"), value: twice.length.toLocaleString(), level: "some", title: twice.join(", ") }, // TASKS.csv #5985: one sheet through the rock between
  waste && { label: tr("Waste inside"), value: `${fig(m3(waste.m3))} m³`, title: waste.holes.join(", ") }, // TASKS.csv #6054
  above && { label: tr("Above ground"), value: `${Math.round(above.percent)} %`, level: "some", title: tr("Up to about {m} m", { m: fig(Math.round(above.upToM)) }) }, // TASKS.csv #5591
  faults?.length > 0 && { label: faults.length > 1 ? tr("Ended on faults") : tr("Ended on fault"), value: faults.join(", ") }, // #5586
];
// one line, the rest in its tooltip, in this order: a patchy unit (#5621), holes in fans or apart (what stands in place of the split), an automatic Search far
// over the usual (#5616). A patchy unit's groups are apart because holes between miss it
export function VeinGroups({ parts, patchy, far, two }) {
  // TASKS.csv #5587 — a question, not a finding: scattered veinlets fit two planes too. Its tooltip has the two attitudes (dip / direction, holes)
  const asked = two && tr("Two veins under one code?"), why = two && tr("{a} ({n} holes) and {b} ({m} holes). Or scattered veinlets: check the logs. Give each its own.", { a: `${two[0][0]}° / ${two[0][1]}°`, n: two[0][2], b: `${two[1][0]}° / ${two[1][1]}°`, m: two[1][2] });
  const lines = [patchy && tr("Patchy unit: many nearby holes miss it."), asked, parts?.groups && tr("{n} hole groups apart: Search {m} m joins them.", { n: parts.groups, m: parts.joinM }),
    far && tr("Search {a} m, usually {b} m: check walls between far holes.", { a: far.searchM, b: far.usualM })].filter(Boolean);
  return lines.length ? <div {...{ [patchy ? "data-vein-patchy" : "data-vein-groups"]: "" }} data-vein-two={two ? "" : undefined} title={[...lines.slice(1), why].filter(Boolean).join(" ") || undefined} style={{ fontSize: "var(--font-size-xs)", color: patchy || two ? "var(--color-warn-text)" : "var(--color-text-muted)", marginTop: 4 }}>{lines[0]}</div> : null;
}
export function VeinMiss({ missM }) {
  return missM == null ? null : <div role="alert" data-vein-miss="" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 5, padding: "4px 6px", marginBottom: 6, lineHeight: 1.4 }}>{tr("Walls miss the vein by {m} m: a fault, two veins, a rolling vein?", { m: missM.toFixed(1) })}</div>;
}
// the guided card (#5585): each solid it built, with the pane's own two volumes, barren holes and misfit warning
export function VeinCardResult({ made }) {
  const solids = (made || []).filter((s) => s.params?.part === "solid");
  return solids.map((s) => { const rows = veinPartRows(veinParts(s.params), s.params.barrenHoles, veinAbove(s.params), s.params.endedOnFaults, s.params.holesCutTwice, veinWaste(s.params)).filter(Boolean); return (
    <div key={s.id} data-vein-card="" style={{ marginTop: 6 }}>
      {solids.length > 1 && <div style={{ fontWeight: 600 }}>{s.name}</div>}
      <VeinMiss missM={veinMissM(s.params)} />
      {rows.length > 0 && <StepNumbers rows={rows} />}
      <VeinGroups parts={veinParts(s.params)} patchy={s.params.patchyUnit} far={veinFarSearch(s.params)} two={s.params.twoVeins} />
    </div>
  ); });
}
// the solid's card: volumeM3 the mesh's volume now (an edited or cut solid has no such split any more)
export default function VeinParts({ params, volumeM3 }) {
  const parts = veinParts(params, volumeM3), rows = veinPartRows(parts, params?.barrenHoles, veinAbove(params, volumeM3), params?.endedOnFaults, params?.holesCutTwice, veinWaste(params, volumeM3)).filter(Boolean);
  return <>{rows.length > 0 && <StepNumbers rows={rows} />}<VeinGroups parts={parts} patchy={params?.patchyUnit} far={veinFarSearch(params, volumeM3)} two={params?.twoVeins} /></>;
}
