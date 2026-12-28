// TASKS.csv #3431 (side session 2's note, from #3324) — the 3D slice's slab placed by a hole or a typed coordinate, beside the 0-1 slider (which
// spans the whole extent: one step is metres on a big property). Lazy: loaded when the 3D slice pane opens.
import React, { useState } from "react";
import { t as tr } from "../lib/i18n.js";
import { slabPosThrough } from "../lib/viewer/slicePlace.js";
import { sortHoleIds } from "../lib/holeIdList.js";
import { useHoleVisibility } from "../lib/holeVisibilityShare.js"; // TASKS.csv #3775 (9) — the checked holes (#3605)
import { RowPick, UnitBox } from "./tileParts.jsx"; // its boxes read '0,05' and '0.05' (#3926)

export default function SlicePlaceRow({ slice3d, setSlice3d, ext, origin, collars }) {
  const [e, setE] = useState(""), [n, setN] = useState(""), [rl, setRl] = useState(""), [msg, setMsg] = useState(null);
  const horizontal = slice3d.mode === "horizontal";
  const place = (pe, pn, prl, what) => {
    const r = slabPosThrough(ext, slice3d, origin, pe, pn, prl);
    if (!r) { setMsg(tr("Nothing to place the slice by here: load drillholes first, or type a number.")); return; }
    setSlice3d((s) => ({ ...s, pos: r.pos }));
    setMsg(r.outside ? tr("{what} is beyond the slice range: the slab is at its edge.", { what }) : null);
  };
  // TASKS.csv #3775 (9) — the holes listed are the checked ones, as every other tool follows the hole list (84 listed when 33 were checked); a note says how many are left out
  const shown = useHoleVisibility();
  const all = sortHoleIds((collars || []).map((c) => c.hole_id)), ids = all.filter((id) => shown?.[id] !== false);
  return (
    <>
      <RowPick value="" onChange={(ev) => { const c = (collars || []).find((q) => q.hole_id === ev.target.value); if (c) place(c.x, c.y, c.z, c.hole_id); }} aria-label={tr("Place the slice through a hole")}>
        {[["", horizontal ? tr("Place at a hole's collar elevation…") : tr("Place through a hole's collar…")], ...ids.map((id) => [id, id])].map(([v, name]) => <option key={v} value={v}>{name}</option>)}
      </RowPick>
      {ids.length < all.length && <small>{tr("The {n} checked holes of {all}.", { n: ids.length, all: all.length })}</small>}
      <div className="lr-place">
        {horizontal ? (
          <UnitBox label={tr("RL (m)")} aria-label={tr("Slice elevation (m RL)")} value={rl === "" ? null : rl} onChange={(v) => setRl(v == null ? "" : String(v))} />
        ) : (<>
          <UnitBox label="E" aria-label={tr("Slice through E")} value={e === "" ? null : e} onChange={(v) => setE(v == null ? "" : String(v))} />
          <UnitBox label="N" aria-label={tr("Slice through N")} value={n === "" ? null : n} onChange={(v) => setN(v == null ? "" : String(v))} />
        </>)}
        <button className="gs-btn" type="button" disabled={horizontal ? rl === "" : e === "" || n === ""} onClick={() => (horizontal ? place(NaN, NaN, Number(rl), tr("That elevation")) : place(Number(e), Number(n), NaN, tr("That point")))}>{tr("Place")}</button>
      </div>
      {msg && <div role="status" className="cp-warn">{msg}</div>}
    </>
  );
}
