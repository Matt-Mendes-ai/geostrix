// TASKS.csv #1689 (review #1645, Copley) — the note under an artificially closed body's volume. A grade shell's boundary is where the
// search radius ran out of samples; a unit body (#1340) or an alteration envelope is lithology, not grade, and was told 'it is not a grade
// boundary ... where grades might extend'. Worded per kind of body, as #1340 did for the notices. (Moved out of ViewerModule.jsx.)
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { limitCutText } from "../../lib/shellWithheld.js"; // TASKS.csv #5721

// TASKS.csv #2693 — a grade shell run along a FLAT search (its trend's ellipsoid, params.searchEllipsoidM, thinnest axis a third of the
// longest or less) says what that implies: its top and base are likely real grade boundaries, so doubling the radius grows it in two
// directions (about four times), not three (up to eight). -> [a, b, c] (m, longest first) or null
export function flatSearchAxes(params) {
  const ax = (params?.searchEllipsoidM || []).map(Number).filter((v) => Number.isFinite(v) && v > 0).sort((x, y) => y - x);
  return ax.length === 3 && ax[2] <= ax[0] / 3 && ax[1] > ax[2] * 1.5 ? ax : null;
}

export default function ClosureNote({ type, params = null }) {
  // #5852 — a grade shell held near its composites: that limit is the wall (a fitted plane's: its longest reach), so doubling the search does not grow it
  const limM = params?.reachCut /* #5590 */ ? params.reachLimitM : params?.reachLimit?.fromCompositesAtCutoffM ?? (params?.searchPlanes || []).flatMap((p) => p?.reachM || []).reduce((a, b) => Math.max(a, b), 0);
  const [head, body] = limM > 0
    ? [tr("This body stops at the reach limit."), tr("Its volume depends on that {d} m limit.", { d: +limM.toFixed(1) /* #5726: 37.5 read 38 */ })]
    : params?.closedAtModelEdge // TASKS.csv #5728 — a block model's range as a solid: no search radius
    ? [tr("This shell was closed artificially."), tr("Its volume depends on the block model's edge.")]
    : type === "unit_body"
    ? [tr("This body was closed artificially."), tr("Where the search ran out of intervals, its boundary is not a logged contact with another code. The volume depends on the search radius: read it as possible extent, not a measured volume.")]
    : type === "alteration_envelope"
      ? [tr("This envelope was closed artificially."), tr("Where the search ran out of intervals, its boundary is not a logged alteration boundary. The volume depends on the search radius: read it as possible extent, not a measured volume.")]
      : [tr("This shell was closed artificially."), tr("Where the search ran out of samples, its boundary is not a grade boundary. Doubling the search radius can multiply the volume by up to eight (less where top and base are real grade boundaries): read it as possible extent, not a measured volume.")];
  return (
    <div style={{ fontSize: "var(--font-size-xs)", color: "#a5691f", marginBottom: 6, lineHeight: 1.45 }}>
      <strong>{head}</strong>{" "}{body}{limitCutText(params) && <>{" "}{limitCutText(params)}</>}
      {(() => { const f = type === "unit_body" || type === "alteration_envelope" || limM > 0 ? null : flatSearchAxes(params); return f ? <>{" "}{tr("Along this flat search ({a} × {b} × {c} m), doubling the radius multiplies the volume by about four where top and base are grade boundaries, by up to eight where it closes on every side.", { a: f[0], b: f[1], c: f[2] })}</> : null; })()}
    </div>
  );
}
