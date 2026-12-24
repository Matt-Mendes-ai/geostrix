// TASKS.csv #5543 — what an estimate's heights were measured from (its params.heightsFrom): beside the volume, in the estimate's result and in Grade-tonnage,
// with the blocks missing for want of a height; and a small tag on the model's row once that surface has changed. Nothing for sea level.
import React from "react";
import { useStore } from "../lib/store.jsx";
import { t as tr } from "../lib/i18n.js";
import { heightsStale } from "../lib/heightsPrint.js";

export default function HeightsRecord({ params, tag = false }) {
  const { generatedSurfaces, terrain, collars } = useStore() || {}, r = params?.heightsFrom;
  if (!r) return null;
  const stale = heightsStale(r, { surfaces: generatedSurfaces, terrain, collars });
  const old = tr("\"{name}\" has changed: run again.", { name: r.name });
  if (tag) return stale ? <span style={{ flexShrink: 0, fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", border: "1px solid var(--color-border)", borderRadius: 4, padding: "1px 4px" }} title={old}>{tr("surface changed")}</span> : null;
  const lost = r.blocksWithoutHeight / r.blocksInReach;
  return (
    <div data-heights-record="" style={{ fontSize: "var(--font-size-sm)", lineHeight: 1.45, color: stale || lost > 0 || r.samplesLeftOut ? "var(--color-warn-text)" : "var(--color-text-secondary)" }}>
      {tr("Heights from \"{name}\".", { name: r.name })}
      {lost > 0 && " " + tr("{p}% of the blocks have no height: the volume is too small.", { p: lost < 0.01 ? "<1" : Math.round(100 * lost) })}
      {r.samplesLeftOut > 0 && " " + tr("No height for {k} of {n} samples: left out.", { k: r.samplesLeftOut.toLocaleString(), n: r.samples.toLocaleString() })}
      {r.samplesUnderAFold > 0 && " " + tr("{k} where it folds over itself.", { k: r.samplesUnderAFold.toLocaleString() })}
      {r.steeperThan45 >= 0.005 && " " + tr("{p}% is steeper than 45°.", { p: Math.round(100 * r.steeperThan45) })}
      {stale && " " + old}
    </div>
  );
}
