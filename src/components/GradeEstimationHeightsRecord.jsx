// TASKS.csv #5543 — what an estimate's heights were measured from (its params.heightsFrom): beside the volume, in the estimate's result and in Grade-tonnage,
// with the blocks missing for want of a height; and a small tag on the model's row once that surface has changed. Nothing for sea level.
import React from "react";
import { useStore } from "../lib/store.jsx";
import { t as tr } from "../lib/i18n.js";
import { heightsStale } from "../lib/heightsPrint.js";

// the record in one line, with what it could not place; stale: that surface has changed since
export function heightsText(r, stale = false) {
  const lost = r.blocksWithoutHeight / r.blocksInReach;
  return [tr("Heights from \"{name}\".", { name: r.name }),
    lost > 0 && tr("No height for {p}% of the blocks: volume too small.", { p: lost < 0.01 ? "<1" : Math.round(100 * lost) }),
    r.samplesLeftOut > 0 && tr("No height for {k} of {n} samples: left out.", { k: r.samplesLeftOut.toLocaleString(), n: r.samples.toLocaleString() }),
    r.samplesUnderAFold > 0 && tr("{k} where it folds over itself.", { k: r.samplesUnderAFold.toLocaleString() }),
    r.steeperThan45 >= 0.005 && tr("{p}% is steeper than 45°.", { p: Math.round(100 * r.steeperThan45) }),
    stale && tr("\"{name}\" has changed: run again.", { name: r.name })].filter(Boolean).join(" ");
}

export default function HeightsRecord({ params, tag = false }) {
  const { generatedSurfaces, terrain } = useStore() || {}, r = params?.heightsFrom;
  if (!r) return null;
  const stale = heightsStale(r, { surfaces: generatedSurfaces, terrain });
  if (tag) return stale ? <span style={{ flexShrink: 0, fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", border: "1px solid var(--color-border)", borderRadius: 4, padding: "1px 4px" }} title={tr("\"{name}\" has changed: run again.", { name: r.name })}>{tr("surface changed")}</span> : null;
  return <div data-heights-record="" style={{ fontSize: "var(--font-size-sm)", lineHeight: 1.45, color: stale || r.blocksWithoutHeight > 0 || r.samplesLeftOut ? "var(--color-warn-text)" : "var(--color-text-secondary)" }}>{heightsText(r, stale)}</div>;
}
