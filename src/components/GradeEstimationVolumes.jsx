// TASKS.csv #5613 — an estimate's result: the volume at or above the grade shell's cut-off, in the whole grid and inside the shell, whichever way it ran
// (the run is read by the estimate's MCP tool too), and for an unlimited one the share farther than one hole spacing from any sample.
import { t as tr } from "../lib/i18n.js";
import { fig, mapUnit } from "../lib/metreUnits.js";
import { volumeText } from "../lib/estimateVolumes.js";

export default function EstimateVolumes({ v, element, unit }) {
  if (!v) return null;
  const m3 = (x) => fig(volumeText(x)), head = { cutoff: v.cutoff, unit, el: element };
  const far = v.farShare == null ? null : { pct: Math.round(100 * v.farShare), d: Math.round(v.spacingM * 10) / 10, u: mapUnit() };
  return (
    <div role="note">
      {v.cutoff != null && <div style={{ fontWeight: 600 }}>{v.limitedTo
        ? v.wholeM3 != null
          ? tr("≥ {cutoff} {unit} {el}: {a} limited, {b} unlimited.", { ...head, a: m3(v.insideM3), b: m3(v.wholeM3) })
          : tr("≥ {cutoff} {unit} {el}: {a} limited. Unlimited: not computed.", { ...head, a: m3(v.insideM3) })
        : v.insideM3 != null
          ? tr("≥ {cutoff} {unit} {el}: {b} total, {a} in shell.", { ...head, a: m3(v.insideM3), b: m3(v.wholeM3) })
          : tr("≥ {cutoff} {unit} {el}: {b}.", { ...head, b: m3(v.wholeM3) })}</div>}
      {far && <div style={far.pct > 0 ? { color: "var(--color-warn-text)" } : undefined}>{v.cutoff != null ? tr("{pct}% of the total over a hole spacing ({d} {u}) from samples.", far) : tr("{pct}% of blocks over a hole spacing ({d} {u}) from samples.", far) /* #5726 — of what: the volume in the line above, else every block */}</div>}
    </div>
  );
}
