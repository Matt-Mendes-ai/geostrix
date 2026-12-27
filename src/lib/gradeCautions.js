// TASKS.csv #5779 — Grade-tonnage's cautions as one short line each, in view beside the curve; the whole sentences (the dialog's own, as before) are behind "In full".
// Same conditions as those sentences: a line here never appears without one there. Pure: tr and fmtNum are handed in.
import { typesText } from "./poolBasis.js";

const pct = (share) => Math.round(share * 100);

// shown: the first cut-off row with blocks; lowSupport: under half of its volume is interpolated; modelUse: { f } when a density model leaves blocks with none; untyped: [[code, blocks]]
export function gradeCautions({ params = {}, unitL = "", shown = null, lowSupport = false, beyondKnown = false, topCut = null, floorKept = [], noMetalFor = [], pooled = null, modelUse = null, untyped = [], tr, fmtNum }) {
  const P = params || {}, out = [], ck = P.estimateCheck, mc = P.metalCarriers;
  if (lowSupport) out.push(tr("{p} % of the volume is not interpolated", { p: 100 - pct(shown.interpolatedShare) }));
  if (P.closedAtSearch) out.push(tr("Partly closed at its search or reach limit: volume depends on it."));
  if (P.capValue != null && P.capAudit) out.push(tr("The {cap} {unit} cap removes {p} % of the metal", { cap: P.capValue, unit: unitL, p: Number(P.capAudit.pctMetalRemoved ?? 0).toFixed(1) }));
  if (topCut?.kind === "uncapped") out.push(tr("No top cut"));
  if (ck?.departPct != null && Math.abs(ck.departPct) >= 10) out.push(tr(ck.departPct > 0 ? "The mean is {p} % above the nearest-neighbour model's" : "The mean is {p} % below the nearest-neighbour model's", { p: Math.round(Math.abs(ck.departPct)) }));
  if (mc?.halfFrom > 0 && mc.composites > 0) out.push(tr("Half of the metal is in {k} of {n} composites", { k: fmtNum(mc.halfFrom), n: fmtNum(mc.composites) }));
  for (const f of floorKept) out.push(f.kind === "flagged" ? tr("{p} % of the {el} results are below detection", { p: f.sharePct, el: f.symbol }) : tr("{p} % of the {el} results are at {floor}", { p: f.sharePct, el: f.symbol, floor: f.floor }));
  if (noMetalFor.length) out.push(tr("No contained metal for {list}", { list: noMetalFor.join(", ") }));
  if (beyondKnown && shown?.beyondShare > 0.1) out.push(tr("{p} % of the metal is beyond the samples", { p: pct(shown.beyondShare) }));
  if (modelUse?.f > 0) out.push(tr("{n} block(s) with no density", { n: fmtNum(modelUse.f) }));
  if (untyped.length) out.push(tr("No density typed for {n} code(s)", { n: untyped.length }));
  if (pooled) {
    const types = pooled.types ? ` (${typesText(pooled.types)})` : "";
    out.push((pooled.domain ? tr("Domain {d}: {n} holes pooled", { d: pooled.domain, n: pooled.holes }) : pooled.volume ? tr("Inside {v}: {n} holes pooled", { v: pooled.volume, n: pooled.holes }) : tr("No domain: {n} holes pooled", { n: pooled.holes })) + types);
  }
  return out;
}
