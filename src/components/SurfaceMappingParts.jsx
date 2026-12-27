// TASKS.csv #5779 (Matt, 2026-12-26: "Build both") — the Geology map panel's own small parts in style A: a layer's mark in its colours, the pictures of what a layer
// lies on and of a line's width, a few symbols icons.js has not (that file is loaded at startup), and Export's formats. The shared parts are tileParts.jsx's.
import React, { useId } from "react";
import { PictureChoice } from "./tileParts.jsx";
import { EXPORT_FORMATS } from "../lib/exportFormats.js";
import { LINE_WIDTHS, lineWidthChoice } from "../lib/lineWidth.js";
import { t as tr } from "../lib/i18n.js";

const icon = (body) => function Icon({ size = 20, strokeWidth = 1.8 }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{body}</svg>; };
export const OutlineIcon = icon(<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />);
export const ZoomToIcon = icon(<><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" /><circle cx="12" cy="12" r="3" /><path d="m16 16-1.9-1.9" /></>);
export const DrillIcon = icon(<path d="M14 9c0 .6-.4 1-1 1H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9c.6 0 1 .4 1 1ZM18 6h4M14 4h3a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-3M5 10l-2 8M12 10v3c0 .6-.4 1-1 1H8M7 18l2-8M5 22c-1.7 0-3-1.3-3-3 0-.6.4-1 1-1h7c.6 0 1 .4 1 1v2c0 .6-.4 1-1 1Z" />);

// up to four of a layer's colours: a square in stripes for areas, short lines for lines, dots for points
export function LayerMark({ layer }) {
  const clip = useId(), colours = (layer.categories?.length ? layer.categories.map((c) => c.color) : [layer.color || "#e2a63c"]).slice(0, 4), n = colours.length, w = 20 / n, at = (i) => (20 / (n + 1)) * (i + 1);
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" style={{ flexShrink: 0 }} aria-hidden="true">
      {layer.geomType === "polygon" ? <><clipPath id={clip}><rect width="20" height="20" rx="4" /></clipPath><g clipPath={`url(#${clip})`}>{colours.map((c, i) => <rect key={i} x={i * w} width={w + 0.2} height="20" fill={c} />)}</g></>
        : layer.geomType === "polyline" ? colours.map((c, i) => <path key={i} d={`M2 ${at(i) + 1.5}L18 ${at(i) - 1.5}`} stroke={c} strokeWidth="2.4" strokeLinecap="round" />)
          : colours.map((c, i) => <circle key={i} cx={n === 1 ? 10 : i % 2 ? 14 : 6} cy={n <= 2 ? 10 : i < 2 ? 6 : 14} r="3" fill={c} />)}
    </svg>
  );
}

const ink = "#2f6b55", ground = "#dfeae5"; // --color-tile-icon and a tint of it: an SVG attribute takes no var()
const Picture = ({ h = 22, children }) => <svg width="44" height={h} viewBox={`0 0 44 ${h}`} fill="none" stroke={ink} strokeLinecap="round" aria-hidden="true">{children}</svg>;
const lower = <path d="M2 18C8 11 13 10 19 14S30 18 34 13L42 10V21H2Z" fill={ground} stroke="none" />;
const onGround = <Picture><path d="M2 17C8 6 13 5 19 11S30 16 34 9L42 5V21H2Z" fill={ground} stroke="none" /><path d="M2 17C8 6 13 5 19 11S30 16 34 9L42 5" strokeWidth="2.4" /></Picture>;
const flat = <Picture>{lower}<path d="M2 6H42" strokeWidth="2.4" /></Picture>;
const own = <Picture>{lower}<path d="M2 9L12 5L22 10L32 4L42 7" strokeWidth="2" />{[[2, 9], [12, 5], [22, 10], [32, 4], [42, 7]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2" fill={ink} stroke="none" />)}</Picture>;

// what a layer lies on. value: "terrain" | "flat" | "file"; ground: "terrain", "collars" (none loaded: the surface through the collars) or null (nothing to lie on); fileZ: the file has elevations
export function LiesOn({ value, ground: on, fileZ, polygon, onChange }) {
  return <PictureChoice label={tr("Lies on")} value={value} onChange={(v) => { if (v !== value) onChange(v); }} options={[
    ["terrain", on === "collars" ? tr("Collars") : tr("Terrain"), on ? undefined : tr("Drape on terrain{v}", { v: tr(" (make one in Maps > Terrain first)") }) /* #1606 / #1824 */, onGround, !on],
    ["flat", tr("Flat"), tr("Flat at one RL instead"), flat],
    fileZ && ["file", tr("File's own"), polygon ? tr("Outlines at the file's own elevations") : tr("At the file's own elevations"), own], // TASKS.csv #1601 - a polygon: outlines only (a drape is a flat picture)
  ].filter(Boolean)} />;
}

// TASKS.csv #5230 — a line layer's width, the four of LineWidthSelect
export function LineWidthPictures({ value, onChange }) {
  const label = { thin: tr("Thin"), normal: tr("Normal"), thick: tr("Thick"), heavier: tr("Heavier") }, w = { thin: 1, normal: 2, thick: 3.4, heavier: 5 };
  return <PictureChoice label={tr("Width")} value={lineWidthChoice({ lineWidth: value })} onChange={(k) => onChange(LINE_WIDTHS.find((x) => x[0] === k)[1])}
    options={LINE_WIDTHS.map(([k]) => [k, label[k], undefined, <Picture key={k} h={14}><path d="M3 10C14 2 26 13 41 4" strokeWidth={w[k]} /></Picture>])} />;
}

// TASKS.csv #5246 — the formats under the Export square; run(format) writes the file
export const ExportFormats = ({ run }) => <div role="group" aria-label={tr("Export")} data-export-formats="" style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>{EXPORT_FORMATS.map(([k, n]) => <button key={k} type="button" className="gs-btn gs-btn--sm" onClick={() => run(k)}>{n}</button>)}</div>;
