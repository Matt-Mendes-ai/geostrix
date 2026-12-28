// TASKS.csv #5984 (it was DcipBlockPicture.jsx, #5601, small in the side panel) — a plan and a west-east section through a 3D DC / IP model, with its electrodes. They open on the block that
// stands out most (the lowest resistivity, the highest chargeability) among those inside the sensitivity limit and beside the receivers, and move a block at a time.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { colorForVoxelValue } from "../lib/layers.js";
import { MANY, markScale, rolesOf } from "../lib/dcip3dReadings.js";
import { t as tr } from "../lib/i18n.js";
import { ReachLine } from "./UnmeasuredChoice.jsx";
import { ElectrodeKey, frameOf, MARKS, OffPicture, ScaleBar, useWidth } from "./Dcip3dDraw.jsx";

const levels = (cells, k) => [...new Set(cells.map((c) => Math.round(c[k] * 100) / 100))].sort((a, b) => a - b);
const nearest = (list, v) => list.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(list[b] - v) ? i : b), 0);

export default function Dcip3dSlices({ model, data, all, areaSwitch, low }) {
  const roles = data && rolesOf(data), [d] = [model.cells[0]];
  const zs = useMemo(() => levels(model.cells, "z"), [model.cells]), ys = useMemo(() => levels(model.cells, "y"), [model.cells]);
  const best = useMemo(() => {
    const [x0, x1, y0, y1] = roles?.box || [-Infinity, Infinity, -Infinity, Infinity], in_ = (c) => c.x >= x0 - d.dx && c.x <= x1 + d.dx && c.y >= y0 - d.dy && c.y <= y1 + d.dy, rank = (c) => (c.unmeasured ? 0 : 2) + (in_(c) ? 1 : 0);
    return model.cells.reduce((b, c) => { const q = rank(c) - rank(b); return q > 0 || (q === 0 && (low ? c.value < b.value : c.value > b.value)) ? c : b; }, model.cells[0]);
  }, [model.cells, roles, low]);
  const [z, setZ] = useState(null), [y, setY] = useState(null), iz = z ?? nearest(zs, best.z), iy = y ?? nearest(ys, best.y), atZ = zs[iz], atY = ys[iy];
  const box = useMemo(() => {
    const xs = levels(model.cells, "x"), b = [xs[0] - d.dx / 2, xs.at(-1) + d.dx / 2, ys[0] - d.dy / 2, ys.at(-1) + d.dy / 2];
    if (!roles || (!all && roles.remotes.length)) return roles ? roles.area : b;
    return data.electrodes.reduce((q, [ex, ey]) => [Math.min(q[0], ex - d.dx), Math.max(q[1], ex + d.dx), Math.min(q[2], ey - d.dy), Math.max(q[3], ey + d.dy)], b);
  }, [model.cells, ys, roles, all, data]);
  const wide = (box[1] - box[0]) / (box[3] - box[2]) > 1.35, [pRef, pw] = useWidth(), [sRef, sw] = useWidth();
  // the plan
  const f = frameOf(box, pw, 330), plan = model.cells.filter((c) => Math.abs(c.z - atZ) < c.dz / 2 + 1e-6);
  const inBox = ([x, yy]) => x >= box[0] && x <= box[1] && yy >= box[2] && yy <= box[3], el = (i) => data.electrodes[i], small = data?.electrodes.length > MANY || all ? 0.62 : roles?.shared ? 0.75 : 1, scaled = (s) => markScale(roles?.apart * s, 8, small);
  const marks = !roles ? [] : [...(roles.shared ? [] : roles.currents.map((i) => ["c", i])), ...(roles.shared ? [...new Set([...roles.receivers, ...roles.currents])] : roles.receivers).map((i) => ["r", i]), ...roles.remotes.map((q) => ["m", q.i])];
  // the section: as tall as fits, twice the plan's scale at the most
  const cut = model.cells.filter((c) => Math.abs(c.y - atY) < c.dy / 2 + 1e-6 && c.x > box[0] && c.x < box[1]);
  const z0 = zs[0] - d.dz / 2, z1 = zs.at(-1) + d.dz / 2, sx = sw / (box[1] - box[0]), sz = Math.min(190 / (z1 - z0), 2 * sx), ve = Math.round((sz / sx) * 10) / 10, top = 9;
  const own = Math.abs(sx / f.s - 1) > 0.1; // a tall survey: the plan and the section are not to one scale, so each has its bar
  const scale = <><ScaleBar s={sx} />{ve !== 1 && <span>{tr("section {n}× vertical", { n: ve })}</span>}</>;
  return (
    <div className="tl-card d3-slices" style={{ gridTemplateColumns: wide ? "minmax(0, 11fr) minmax(0, 10fr)" : "minmax(0, 4fr) minmax(0, 5fr)" }}>
      <figure><figcaption><b>{tr("Plan view")}</b><Step name={tr("Elevation")} list={zs} at={iz} onAt={setZ} unit="m" /></figcaption>
        <div ref={pRef}><Picture w={f.w} h={f.h} label={tr("Plan at elevation {z} m", { z: Math.round(atZ).toLocaleString() })} model={model} cells={plan} rect={(c) => [f.x(c.x - c.dx / 2), f.y(c.y + c.dy / 2), c.dx * f.s, c.dy * f.s]}>
          <path className="d3-cut" d={`M0 ${f.y(atY)}h${f.w}`} />{marks.filter(([, i]) => inBox(el(i))).map(([k, i]) => MARKS[k](f.x(el(i)[0]), f.y(el(i)[1]), k === "m" ? 1 : scaled(f.s), `${k}${i}`))}
          {roles && <OffPicture roles={roles} electrodes={data.electrodes} f={f} box={box} />}
        </Picture></div>
        {own && <div className="d3-keys"><ScaleBar s={f.s} /></div>}
      </figure>
      <figure><figcaption><b>{tr("West–east section")}</b><Step name={tr("Northing")} list={ys} at={iy} onAt={setY} unit="N" /></figcaption>
        <div ref={sRef}><Picture w={sw} h={(z1 - z0) * sz + top} label={tr("West–east section, northing {y}", { y: Math.round(atY).toLocaleString() })} model={model} cells={cut} rect={(c) => [(c.x - c.dx / 2 - box[0]) * sx, top + (z1 - c.z - c.dz / 2) * sz, c.dx * sx, c.dz * sz]}>
          <path className="d3-cut" d={`M0 ${top + (z1 - atZ) * sz}h${sw}`} />{marks.filter(([, i]) => inBox(el(i)) && Math.abs(el(i)[1] - atY) <= d.dy).map(([k, i]) => MARKS[k]((el(i)[0] - box[0]) * sx, top + (z1 - el(i)[2]) * sz - 3, scaled(sx), `${k}${i}`))}
        </Picture></div>
        {areaSwitch}
        {roles ? <ElectrodeKey roles={roles} unmeasured={!!model.unmeasured}>{scale}</ElectrodeKey> : <div className="d3-keys">{scale}</div>}
        <ReachLine model={model} />
      </figure>
    </div>
  );
}

function Step({ name, list, at, onAt, unit }) {
  const b = (dir, sign) => <button type="button" data-btn-own="" disabled={!(at + dir >= 0 && at + dir < list.length)} aria-label={`${name} ${sign}`} onClick={() => onAt(at + dir)}>{sign}</button>;
  return <div className="tl-box tl-box--step d3-step" role="group" aria-label={name} dir="ltr">{b(-1, "−")}<output aria-live="polite">{Math.round(list[at]).toLocaleString()} <i>{unit}</i></output>{b(1, "+")}</div>;
}

// the blocks on a canvas (a slice of a large survey has tens of thousands), what is drawn over them as shapes
function Picture({ w, h, label, model, cells, rect, children }) {
  const ref = useRef(null), px = typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1);
  useEffect(() => {
    const g = ref.current?.getContext?.("2d");
    if (!g) return;
    ref.current.width = Math.round(w * px); ref.current.height = Math.round(h * px); // clears it
    for (const c of cells) {
      const fill = c.unmeasured && model.unmeasured === "hide" ? null : colorForVoxelValue(model, c.value, c);
      if (!fill) continue;
      const [x, y, cw, ch] = rect(c), x0 = Math.round(x * px), y0 = Math.round(y * px); // whole pixels: no seams between blocks
      g.fillStyle = fill; g.fillRect(x0, y0, Math.round((x + cw) * px) - x0, Math.round((y + ch) * px) - y0);
    }
  });
  return <div className="d3-picture" dir="ltr" role="img" aria-label={label} style={{ width: w, height: h }}><canvas ref={ref} /><svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>{children}</svg></div>;
}
