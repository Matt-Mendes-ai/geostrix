// TASKS.csv #5984 — what the pictures of a 3D DC / IP result share: the electrodes' marks and their key, the scale, the frame of a map, and a remote that lies off it.
import React, { useLayoutEffect, useRef, useState } from "react";
import { t as tr } from "../lib/i18n.js";

// told apart by shape, not by colour alone: a circle receives, a triangle sends, a red diamond is a remote
export const MARKS = {
  r: (x, y, s = 1, key) => <circle key={key} cx={x} cy={y} r={3.4 * s} fill="#fff" stroke="#1a2028" strokeWidth={Math.min(1.4, 2.3 * s)} />,
  c: (x, y, s = 1, key) => <path key={key} d={`M${x - 4.6 * s} ${y - 3.6 * s}h${9.2 * s}l${-4.6 * s} ${8 * s}z`} fill="#1a2028" stroke="#fff" strokeWidth={Math.min(1, 1.7 * s)} />,
  m: (x, y, s = 1, key) => <path key={key} d={`M${x} ${y - 6.5 * s}l${6.5 * s} ${6.5 * s}l${-6.5 * s} ${6.5 * s}l${-6.5 * s} ${-6.5 * s}z`} fill="#c23b22" stroke="#fff" strokeWidth="1.3" />,
};
export const Mark = ({ of }) => <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">{MARKS[of](7, 7)}</svg>;
export const MarkKey = ({ of }) => <span><Mark of={of} />{of === "r" ? tr("Receivers") : tr("Current electrodes")}</span>;
export function ElectrodeKey({ roles, unmeasured, children }) {
  return (<div className="d3-keys">{children}
    {roles.shared ? <span><Mark of="r" />{tr("Electrodes")}</span> : <><MarkKey of="r" /><MarkKey of="c" /></>}
    {roles.remotes.length > 0 && <span><Mark of="m" />{tr("Remote")}</span>}
    {unmeasured && <span><i className="d3-grey" />{tr("Extrapolated")}</span>}
  </div>);
}

export function useWidth(from = 480) {
  const ref = useRef(null), [w, setW] = useState(from);
  useLayoutEffect(() => {
    if (!ref.current || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => { const n = Math.floor(e.contentRect.width); if (n > 0) setW(n); });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}
export const km = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
// a box of the ground in a picture w x h at the most -> its scale and the two axes
export function frameOf([x0, x1, y0, y1], w, h) { const s = Math.min(w / (x1 - x0), h / (y1 - y0)); return { s, w: (x1 - x0) * s, h: (y1 - y0) * s, x: (v) => (v - x0) * s, y: (v) => (y1 - v) * s }; }
export function ScaleBar({ s }) { const c = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].filter((v) => v * s < 95).pop() || 1, l = c * s; return <span dir="ltr"><svg width={l} height="8" aria-hidden="true"><path d={`M1 0v7M${l - 1} 0v7M0 4h${l}`} stroke="currentColor" strokeWidth="2" /></svg>{c >= 1000 ? `${c / 1000} km` : `${c} m`}</span>; }
// a remote off the picture: an arrow at its edge, with how far outside the receivers it stands
export function OffPicture({ roles, electrodes, f, box }) {
  return roles.remotes.filter(({ i }) => { const [x, y] = electrodes[i]; return x < box[0] || x > box[1] || y < box[2] || y > box[3]; }).map(({ i, m }) => {
    const cx = f.w / 2, cy = f.h / 2, dx = f.x(electrodes[i][0]) - cx, dy = f.y(electrodes[i][1]) - cy, k = Math.min((cx - 16) / Math.abs(dx || 1e-9), (cy - 16) / Math.abs(dy || 1e-9)), x = cx + dx * k, y = cy + dy * k, left = x > f.w - 80;
    return <g key={i} transform={`translate(${x} ${y})`}><path transform={`rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`} d="M13 0l-9 -6v12z" fill="#c23b22" stroke="#fff" />{MARKS.m(0, 0, 0.8)}<text className="d3-tag" x={left ? -12 : 12} y={y > 20 ? -8 : 20} textAnchor={left ? "end" : "start"}>{km(m)}</text></g>;
  });
}
