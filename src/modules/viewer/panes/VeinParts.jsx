// TASKS.csv #5585 / #5586 — what the holes say about a vein solid, for the Vein pane's result and the solid's card: its volume between the holes and past
// them, the holes that go through it and logged no vein, and a warning when the walls miss the logged vein by more than its own thickness
import { t as tr } from "../../../lib/i18n.js";
import { fig } from "../../../lib/metreUnits.js";
import { veinParts } from "../../../lib/paneSteps.js";
import { StepNumbers } from "../../../components/StepPane.jsx";

const m3 = (v) => Number(v.toPrecision(3)).toLocaleString();
export const veinPartRows = (parts, barren) => [
  parts && !parts.groups && { label: tr("Between / past the holes"), value: `${fig(`${m3(parts.between)} / ${m3(parts.past)}`)} m³` },
  barren?.length > 0 && { label: tr("Barren holes inside"), value: barren.length.toLocaleString(), level: "some", title: barren.join(", ") },
];
// holes in fans or apart: what stands in place of the split
export function VeinGroups({ parts }) {
  return parts?.groups ? <div data-vein-groups="" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 4 }}>{tr("{n} hole groups apart: Search {m} m joins them.", { n: parts.groups, m: parts.joinM })}</div> : null;
}
export function VeinMiss({ missM }) {
  return missM == null ? null : <div role="alert" data-vein-miss="" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 5, padding: "4px 6px", marginBottom: 6, lineHeight: 1.4 }}>{tr("The walls miss the vein by {m} m: a fault, two veins, or a rolling vein?", { m: missM.toFixed(1) })}</div>;
}
// the solid's card: volumeM3 the mesh's volume now (an edited or cut solid has no such split any more)
export default function VeinParts({ params, volumeM3 }) {
  const parts = veinParts(params, volumeM3), rows = veinPartRows(parts, params?.barrenHoles).filter(Boolean);
  return <>{rows.length > 0 && <StepNumbers rows={rows} />}<VeinGroups parts={parts} /></>;
}
