// TASKS.csv #4103 — the words of a line traced over the relief: where its heights come from, the most telling problem with its dip, the button that swaps in the map / default dip, and the small
// Details with an order 2 / 3 surface's residuals and cautions (it opens by itself once one is asked for). Drawn by TraceFitColumn (panes/), shared by the Vein / dyke pane and, since #5949, the
// Faults builder. `fit` is traceFit.tracedEvidence's fit; `sel` the choices made.
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import MoreFold from "../../components/MoreFold.jsx";
import { metresBlock } from "../../lib/metresBlock.js"; // TASKS.csv #5367

export const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 };
export const warn = { ...note, color: "var(--color-warn-text)" };
const points = (n) => (n === 1 ? tr("{n} point", { n }) : tr("{n} points", { n }));
export const r1 = (v) => Math.round(v * 10) / 10;

export const sourceWord = (src) => (src === "line" ? tr("line altitudes") : src === "mixed" ? tr("line altitudes, terrain") : tr("terrain"));
// the most telling problem first: no plane at all, then the ground itself, then a dip known only roughly
const PROBLEM_ORDER = ["straight", "level", "little-relief"];
export const problemOf = (pl) => PROBLEM_ORDER.find((c) => (pl.problems || []).includes(c));
export const problemWord = (code, f) => (code === "straight" ? tr("Near-straight trace: any plane fits, so the dip is unknown.")
  : code === "level" ? tr("Level ground: the plane is the ground, not a fault.")
  : tr("Little relief: the dip is known only to ± {err}°.", { err: Math.round(f.plane?.dipErrorDeg ?? 0) }));

// the small Details: the order 2 / 3 surface's own numbers and cautions, and the points left out
export function SurfaceFold({ f, order }) { const surf = f.surface; return (
      <MoreFold open={order > 1} data-more-surface="" style={{ marginTop: 4, marginBottom: 0 }} summary={tr("Details")}>
        {f.dropped > 0 && <div>{tr("Points off the terrain, left out: {n}.", { n: f.dropped })}</div>}
        {order > 1 && !surf && <div style={warn}>{tr("Too few points for an order {n} surface: the plane is used.", { n: order })}</div>}
        {surf && !metresBlock() && <div>{tr("Residuals: {rms} m typical, {worst} m worst, {terms} coefficients from {points}.", { rms: r1(surf.rms), worst: r1(surf.worst), terms: surf.terms, points: points(surf.n) })}</div>}
        {surf?.caution.includes("overfit") && <div style={warn}>{tr("Few points for this order: the surface may follow noise rather than the fault.")}</div>}
        {surf?.caution.includes("line") && <div style={warn}>{tr("The points lie along one line, so the surface across it is not fixed by them.")}</div>}
        {surf?.caution.includes("extrapolates") && <div style={warn}>{tr("A higher order bends where there are no points: do not trust it beyond the line.")}</div>}
      </MoreFold>); }
export const mapDipWords = (f) => { const v = { dip: Math.round(f.dip), dipDir: Math.round(f.dipDir) }; return f.mapSource === "map" ? tr("Dip {dip}° → {dipDir}°, from the line's attributes.", v) : tr("Dip {dip}° → {dipDir}°, the default (not measured).", v); };
export const dipButtons = (pl, problem, sel, setSel) => <>
        {pl.ok && problem && !sel.mapDip && <button type="button" className="gs-btn gs-btn--sm" onClick={() => setSel({ mapDip: true })}>{tr("Use the map or default dip")}</button>}
        {pl.ok && sel.mapDip && <button type="button" className="gs-btn gs-btn--sm" onClick={() => setSel({ mapDip: false })}>{tr("Use the fitted dip")}</button>}
      </>;

// why a chosen line gave no fit (traceFit.tracedEvidence's `why`): one sentence
export const traceFailureWord = (why, name) => (why === "few" ? tr("{name}: fewer than three points to fit.", { name })
  : why === "degrees" ? tr("{name}: the line is in degrees: set the project's CRS and import it again.", { name })
  : tr("{name}: no height: no altitudes on the line and no terrain.", { name }));
