// TASKS.csv #5987 — the hole-out check kept with an estimate (its params.holeOutCheck, lib/crossValRows.js holeOutRecord), in one line: on the model's card
// and in Grade-tonnage. The error is marked as in the window when it is not under the plain average. Nothing when no check was run.
import React from "react";
import { t as tr } from "../lib/i18n.js";
import { FIT_ALL, FIT_EACH, noBetter, sigText, SURFACE_ALL } from "../lib/crossValRows.js";
import { gradeUnitLabel } from "../lib/geochemColumns.js";

export const noBetterTip = () => tr("Should be under the plain average (the other holes' mean)."); // the window's too
export default function CheckRecord({ params }) {
  const k = params?.holeOutCheck;
  if (!k) return null;
  const u = gradeUnitLabel(k.element || "", k.unit), withU = (v) => <bdi dir="ltr">{sigText(v)}{u ? ` ${u}` : ""}</bdi>, weak = noBetter(k), [before, after] = tr("plain average: {v}").split("{v}");
  return (
    <div data-hole-out-record="" style={{ fontSize: "var(--font-size-sm)", lineHeight: 1.45, color: "var(--color-text-secondary)" }}>
      {tr("Hole-out check")}: {tr(k.holesScored === 1 ? "{n} hole" : "{n} holes", { n: k.holesScored.toLocaleString() })}
      {" · "}<span title={weak ? noBetterTip() : undefined} style={weak ? { color: "var(--color-warn-text-strong)", fontWeight: 700 } : undefined}>{tr("Typical error (RMSE)")} {withU(k.rmse)}</span>
      {" · "}{before}{withU(k.averageRmse)}{after}
      {" · "}<bdi dir="ltr">r {sigText(k.correlation)}</bdi>
      {k.by && <>{" · "}{tr("Inverse distance")}: {tr(k.by.idw === 1 ? "{n} composite" : "{n} composites", { n: k.by.idw.toLocaleString() })}</>}{/* #6128 */}
      {(k.variogram === FIT_ALL || k.variogram === FIT_EACH) && <>{" · "}{tr("Per-hole refit")}: {k.variogram === FIT_EACH ? tr("yes") : tr("no")}</>}
      {k.holesKeptFullFit > 0 && <>{" · "}{tr("Full fit kept")}: {tr(k.holesKeptFullFit === 1 ? "{n} hole" : "{n} holes", { n: k.holesKeptFullFit })}</>}
      {k.surface === SURFACE_ALL && <>{" · "}{tr("The surface used every hole: error reads low.")}</>}{/* #5990 */}
    </div>
  );
}
