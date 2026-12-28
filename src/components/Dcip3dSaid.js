// TASKS.csv #5980 to #5982 — what the two 3D DC / IP tools (several lines, an electrode array) say when a run ends, in the same words: the fits, then what in the model needs a
// look, a line each. The same goes into the models' records in English (lib/dcip3d.js voxel3dModels, lib/inversion.js ipFitRecord).
import { ipFitOf, ipNoSignal, ipTarget } from "../lib/inversion.js";
import { minutes } from "./Dcip3dParts.jsx";
import { t as tr } from "../lib/i18n.js";

const sig3 = (v) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : String(+v.toPrecision(3)));

// result: the engine's; phase: the IP is a frequency-domain phase; cells: Dcip3dPanel.jsx addedText
export function doneText(result, { phase = false, cells }) {
  const v = result.ip && (result.ip.phi_d / ipTarget(result)).toFixed(2); // #5978
  const ip = !result.ip ? "" : ipFitOf(result).dcUnfitted // the #682 rule, on both tools since #5982
    ? (phase ? tr(", IP phase {v}x (resistivity model unfitted: unfinished)", { v }) : tr(", chargeability {v}x but computed on a resistivity model that did not fit, so treat it as unfinished too", { v }))
    : (phase ? tr(", IP phase {v}x", { v }) : tr(", chargeability {v}x", { v }));
  return tr("3D inversion done in {t}: resistivity misfit {fit}x the target{ip}; added {cells}.", { t: minutes(result.seconds), fit: (result.phi_d / result.target).toFixed(2), ip, cells });
}

// made: voxel3dModels'; ip: the engine's -> { notes: [one line each], more: what goes under Details, or "" }
export function doneNotes(made, { phase = false, unit = "mV/V", ip = null } = {}) {
  const none = ipNoSignal(ip), notes = none ? [none.shown] : []; // #5986
  let more = "";
  for (const { field, away, range } of made) {
    const dc = field === "resistivity", u = dc ? "ohm·m" : unit;
    for (const a of away) notes.push(tr("{what} {v}: {d} m from a current electrode, outside the receivers. Inside them: {w}.", { // #5980
      what: a.low ? tr("Lowest resistivity") : dc ? tr("Highest resistivity") : phase ? tr("Highest IP phase") : tr("Highest chargeability"), v: `${sig3(a.value)} ${u}`, d: Math.round(a.electrodeM), w: a.inside == null ? "–" : `${sig3(a.inside)} ${u}` }));
    if (range) { // #5981
      notes.push(tr("{k} of {n} resistivity blocks lie far outside the readings ({a}–{b} ohm·m).", { k: (range.below + range.above).toLocaleString(), n: range.n.toLocaleString(), a: sig3(range.dataMin), b: sig3(range.dataMax) }));
      more = tr("Below 1/{f} or above {f}× the readings; the model runs {lo}–{hi}. Check electrode positions, the return electrode and poorly fitted readings.", { f: range.factor, lo: sig3(range.lo), hi: sig3(range.hi) });
    }
  }
  return { notes, more };
}
