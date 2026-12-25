// The density and tonnage block under a closed surface's volume (moved out of ViewerModule.jsx for TASKS.csv #1690).
// TASKS.csv #264 — no silent 2.7 prefill: a bold tonnage the user never authorized a density for is the number that gets quoted.
// TASKS.csv #1690 (review #1645, Copley) — the box said "there is no default" while the project held 256 measured SG values. With a
// Specific gravity layer it now offers, one click each, the mean of the SG intervals inside this solid and #1216's mean of the whole
// layer; the choice is stamped on the surface (densityFrom) and named beside the tonnage. Typing a value clears the stamp.
import React, { useMemo } from "react";
import { t as tr } from "../../lib/i18n.js";
import { computeTonnage } from "../../lib/volumetrics.js";
import { sgSummary } from "../../lib/gradeTonnage.js";
import { densityRangeOf } from "../../lib/densityRange.js"; // TASKS.csv #3587
import { useStore } from "../../lib/store.jsx";
import { shellTonnes } from "../../lib/shellTonnes.js"; // TASKS.csv #5756
import { sgInsideSolid } from "../../lib/sgInSolid.js";
import { sgMethodsText } from "../../lib/sgMethodsText.js"; // TASKS.csv #3595
import NumberInput from "../../components/NumberInput.jsx"; // TASKS.csv #3926
import MoreFold from "../../components/MoreFold.jsx"; // TASKS.csv #4090
import { bigFigure } from "../../lib/viewer/surfaceCard.js"; // TASKS.csv #5689

// TASKS.csv #2068 (review #2013, Woodjam) — sgSummary's min / max are the raw logged values (1.766666666666667): two decimals here
const r2 = (v) => String(+Number(v).toFixed(2));
const range = (s) => `${r2(s.min)}–${r2(s.max)}`;

export default function SurfaceTonnage({ s, volumeM3, sgRows, traces, geometry, onDensity, smallSel, card = false /* #5689 — the few lines of a surface's card */ }) {
  const { project, voxelModels } = useStore(), dRange = densityRangeOf(project); // TASKS.csv #3587 — the project's density range
  const whole = useMemo(() => sgSummary(sgRows, dRange), [sgRows, dRange.min, dRange.max]);
  const inside = useMemo(() => (whole ? sgInsideSolid(sgRows, traces, geometry?.attributes?.position?.array, geometry?.index?.array, dRange) : null), [whole, sgRows, traces, geometry, dRange.min, dRange.max]);
  // TASKS.csv #5756 — a range shell of a model with a density per block: its blocks' own tonnes, as Grade-tonnage's, until a density is entered for the shell
  const own = useMemo(() => shellTonnes(s, voxelModels), [s, voxelModels]), typed = Number(s.density), ownMean = own && r2(own.mean);
  const tonnage = typed > 0 ? computeTonnage(volumeM3, typed) : own?.tonnes ?? null;
  const from = s.densityFrom && Number(s.density) === s.densityFrom.mean ? s.densityFrom : null;
  const muted = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45 };
  const useSg = whole && <>
    {inside && <button type="button" className="gs-btn gs-btn--sm" onClick={() => onDensity(inside.mean, { kind: "inside", ...inside })}
      title={tr("The length-weighted mean of the {n} Specific gravity intervals whose midpoints fall inside this solid ({range}).", { n: inside.n, range: range(inside) })}>{tr("Use the SG inside this solid ({v}, {n} intervals)", { v: inside.mean, n: inside.n })}</button>}
    <button type="button" className="gs-btn gs-btn--sm" onClick={() => onDensity(whole.mean, { kind: "layer", ...whole })}
      title={tr("The length-weighted mean of the Specific gravity layer: {n} rows, {min} to {max}. One value for every block.", { n: whole.n, min: r2(whole.min), max: r2(whole.max) })}>{tr("Use the SG layer's mean ({v})", { v: whole.mean })}</button>
  </>;
  const ownLine = own && tonnage != null && <div style={muted} data-shell-density="">{typed > 0 ? tr("Your density, not the blocks'.") : tr("Block densities {range}, mean {v}.", { range: range(own), v: ownMean })}{!(typed > 0) && own.none > 0 ? " " + tr("{n} without one left out.", { n: own.none.toLocaleString() }) : ""}</div>;
  if (card) return <>
    <label className="sp-kv"><span>{tr("Density")}</span><span><NumberInput allowEmpty min={0} step={0.01} placeholder={ownMean || undefined} value={s.density ?? ""} onChange={(v) => onDensity(v == null ? "" : v, null)} style={{ ...smallSel, width: 62 }} /> t/m³</span></label>
    {tonnage != null ? <>
      <div className="sp-kv"><span>{tr("Tonnes")}</span><b dir="ltr" title={`${Math.round(tonnage).toLocaleString()} t`}>{bigFigure(tonnage, "t")}</b></div>
      <div className="sp-warn">{tr("Exploration target volume only — not a Mineral Resource.")}</div>{/* #269: permanent, beside the figure */}
      {ownLine}
    </> : useSg && <div className="sp-sg">{useSg}</div>}
  </>;
  return (
    <>
      <label style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
        <span style={{ flexShrink: 0 }}>{tr("Density (t/m³ or g/cm³)")}</span>
        <NumberInput allowEmpty min={0} step={0.01} placeholder={ownMean || tr("required")} value={s.density ?? ""} onChange={(v) => onDensity(v == null ? "" : v, null)} style={{ ...smallSel, width: 70 }} />
      </label>
      {whole && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 6 }}>
          {useSg}
          {!inside && <span style={muted}>{tr("No Specific gravity interval has its midpoint inside this solid.")}</span>}
        </div>
      )}
      {tonnage != null ? (
        <>
          <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text)" }}>{tr("Tonnage:")}{" "}<strong title={`${Math.round(tonnage).toLocaleString()} t`}>{Number(tonnage.toPrecision(3)).toLocaleString()} t</strong>{/* TASKS.csv #3284 — 3 significant figures, exact on hover (as Grade-tonnage) */}</div>
          {ownLine}
          {from?.left > 0 && <div style={muted}>{tr("{n} density value(s) outside {min}–{max} t/m³ left out of this mean (the range is set in Data QC).", { n: from.left.toLocaleString(), min: from.range.min, max: from.range.max })}</div> /* TASKS.csv #3587 */}
          {from && <div style={muted}>{from.kind === "inside"
            ? (from.methods ? tr("Density: the length-weighted mean of {n} SG intervals inside this solid ({range}).", { n: from.n, range: range(from) }) : tr("Density: the length-weighted mean of {n} measured SG intervals inside this solid ({range}).", { n: from.n, range: range(from) }))
            : tr("Density: the length-weighted mean of the whole Specific gravity layer, {n} intervals ({range}), not only those inside this solid.", { n: from.n, range: range(from) })}{from.methods ? " " + sgMethodsText(from.methods) : ""}</div>}{/* #3595: what the densities are, by the file's method column */}
          {/* TASKS.csv #269 — permanent, beside the figure, not buried in helper text. */}
          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 5, padding: "6px 7px", marginTop: 5, lineHeight: 1.45 }}>
            <strong>{tr("Exploration target volume only — not a Mineral Resource.")}</strong>{" "}{tr("Public disclosure of a tonnage requires an estimate prepared by a Qualified Person.")}
            {/* TASKS.csv #4090 — the caution in view; what the tonnes include behind More */}
            <MoreFold>{tr("In-situ, dry, undiluted tonnes. No mining dilution, mining recovery, metallurgical recovery or moisture is applied.")}{own && !(typed > 0) ? "" : ` ${from ? tr("The density is one mean for the whole body.") : tr("The density is one assumed value, not measured.")} ${tr("A real estimate models measured SG by domain.")}`}</MoreFold></div>
        </>
      ) : (
        <div style={muted}>{whole
          ? tr("Enter a density, or use the SG above. There is no default.")
          : tr("Enter a density for the tonnage. There is no default.")}</div>
      )}
    </>
  );
}
