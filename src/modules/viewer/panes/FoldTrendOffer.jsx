// TASKS.csv #5251 (Matt's decision, 2026-12-19) — the fold trend on offer under the Strat. stack's result, after a run found folded layers with
// a bedding girdle (lib/viewer/foldOffer.js). One button with the axis; the axial plane's dip (vertical by default) and side; Use adds it as a trend and
// makes it the geology models' trend, on that click only; the stereonet draws the axis and the plane. The detail is in Help.
import NumberInput from "../../../components/NumberInput.jsx";
import { Milestone } from "../../../components/icons.js";
import { foldTrend } from "../../../lib/foldTrend.js";
import { useFoldOffer, setFoldOffer } from "../../../lib/viewer/foldOffer.js";
import { notice } from "../../../lib/notices.js";
import { t as tr } from "../../../lib/i18n.js";

export default function FoldTrendOffer({ stackUnits, structuralTrends, setStructuralTrends, setStereonetOpen, setNotices }) {
  const offer = useFoldOffer();
  // shown until a fold trend is the geology models' trend: removed or swapped for another in Model settings, it is offered again
  const inUse = (structuralTrends?.trends || []).find((t) => t.id === structuralTrends?.use?.implicit);
  if (!offer || inUse?.fold || offer.key !== `stack:${[...(stackUnits || [])].sort().join("|")}`) return null;
  const { axis, axialDip, side } = offer, vertical = !(axialDip < 90);
  const azOf = (s) => Math.round(foldTrend(axis, { axialDip: vertical ? 60 : axialDip, side: s }).dipAzimuth);
  const use = () => {
    const t = { ...foldTrend(axis, { axialDip, side }), id: `trend_${Date.now().toString(36)}` };
    setStructuralTrends((s) => ({ ...s, trends: [...(s.trends || []), t], use: { ...(s.use || {}), implicit: t.id } }));
    setNotices((p) => [...p, notice("\"{name}\" ✓", { name: t.name })]);
  };
  return (
    <div data-fold-offer style={{ marginTop: 8, padding: "6px 8px", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-sm)", lineHeight: 1.4 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 4 }} title={tr("The axial plane's dip: 90° (vertical) unless you know it from the hinges, a section or the map.")}>{tr("Axial plane")}
          <NumberInput min={0} max={90} value={axialDip} onChange={(v) => setFoldOffer((o) => o && { ...o, axialDip: Number.isFinite(Number(v)) ? Math.min(90, Math.max(0, Number(v))) : 90 })} style={{ width: 52 }} />°
        </label>
        <select title={tr("Axial plane dips towards")} value={side} disabled={vertical} onChange={(e) => setFoldOffer((o) => o && { ...o, side: Number(e.target.value) })}>
          <option value={1}>→ {azOf(1)}°</option>
          <option value={-1}>→ {azOf(-1)}°</option>
        </select>
        <button type="button" className="gs-btn" onClick={use}>{tr("Use fold trend {plunge}° → {trend}°", { plunge: Math.round(axis.plunge), trend: Math.round(axis.trend) % 360 })}</button>
        <button type="button" className="gs-btn" onClick={() => setStereonetOpen(true)} title={tr("The axis and the axial plane on the stereonet")}><Milestone size={14} /></button>
      </div>
    </div>
  );
}
