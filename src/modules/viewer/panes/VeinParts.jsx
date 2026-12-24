// TASKS.csv #5585 / #5586 — what the holes say about a vein solid, for the Vein pane's result and the solid's card: its volume between the holes and past
// them, the holes that go through it and logged no vein, and a warning when the walls miss the logged vein by more than its own thickness
import { t as tr } from "../../../lib/i18n.js";
import { fig } from "../../../lib/metreUnits.js";
import { veinAbove, veinParts, veinMissM } from "../../../lib/paneSteps.js";
import { StepNumbers } from "../../../components/StepPane.jsx";

const m3 = (v) => Number(v.toPrecision(3)).toLocaleString();
export const veinPartRows = (parts, barren, above) => [
  parts && !parts.groups && { label: tr("Between / past the holes"), value: `${fig(`${m3(parts.between)} / ${m3(parts.past)}`)} m³` },
  barren?.length > 0 && { label: tr("Barren holes inside"), value: barren.length.toLocaleString(), level: "some", title: barren.join(", ") },
  above && { label: tr("Above ground"), value: `${Math.round(above.percent)} %`, level: "some", title: tr("Up to about {m} m", { m: fig(Math.round(above.upToM)) }) }, // TASKS.csv #5591
];
// holes in fans or apart: what stands in place of the split. A patchy unit (#5621) says that instead, the groups in its tooltip: they are apart because holes
// between miss it
export function VeinGroups({ parts, patchy }) {
  const groups = parts?.groups ? tr("{n} hole groups apart: Search {m} m joins them.", { n: parts.groups, m: parts.joinM }) : null, small = { fontSize: "var(--font-size-xs)", marginTop: 4 };
  if (patchy) return <div data-vein-patchy="" title={groups || undefined} style={{ ...small, color: "var(--color-warn-text)" }}>{tr("Patchy unit: many nearby holes miss it.")}</div>;
  return groups && <div data-vein-groups="" style={{ ...small, color: "var(--color-text-muted)" }}>{groups}</div>;
}
export function VeinMiss({ missM }) {
  return missM == null ? null : <div role="alert" data-vein-miss="" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 5, padding: "4px 6px", marginBottom: 6, lineHeight: 1.4 }}>{tr("The walls miss the vein by {m} m: a fault, two veins, or a rolling vein?", { m: missM.toFixed(1) })}</div>;
}
// the guided card (#5585): each solid it built, with the pane's own two volumes, barren holes and misfit warning
export function VeinCardResult({ made }) {
  const solids = (made || []).filter((s) => s.params?.part === "solid");
  return solids.map((s) => { const rows = veinPartRows(veinParts(s.params), s.params.barrenHoles, veinAbove(s.params)).filter(Boolean); return (
    <div key={s.id} data-vein-card="" style={{ marginTop: 6 }}>
      {solids.length > 1 && <div style={{ fontWeight: 600 }}>{s.name}</div>}
      <VeinMiss missM={veinMissM(s.params)} />
      {rows.length > 0 && <StepNumbers rows={rows} />}
      <VeinGroups parts={veinParts(s.params)} patchy={s.params.patchyUnit} />
    </div>
  ); });
}
// the solid's card: volumeM3 the mesh's volume now (an edited or cut solid has no such split any more)
export default function VeinParts({ params, volumeM3 }) {
  const parts = veinParts(params, volumeM3), rows = veinPartRows(parts, params?.barrenHoles, veinAbove(params, volumeM3)).filter(Boolean);
  return <>{rows.length > 0 && <StepNumbers rows={rows} />}<VeinGroups parts={parts} patchy={params?.patchyUnit} /></>;
}
