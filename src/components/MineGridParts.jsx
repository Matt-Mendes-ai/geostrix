// TASKS.csv #5779 (group 11, style A; Matt's yes 2026-12-26) — what the two grid ties share, the local grid's (LocalGridPanel, #2288) and the mine grid's (MineGridPanel, #2586): the small
// pictures for the ways to tie, the box of points, and the fit as figures with the lines that show only when they apply. The numbers are lib/localGridTie.js's own.
import React from "react";
import { PencilMark } from "./foldMarks.jsx";
import { t as tr } from "../lib/i18n.js";

const Picture = ({ children }) => <svg width="40" height="24" viewBox="0 0 40 24" fill="none" aria-hidden="true">{children}</svg>;
const LINE = "var(--color-text-caption)", GOLD = "var(--btn-primary-bg)", EDGE = "var(--color-accent-dark)";
export const PointsPicture = () => <Picture><path d="M8 19L32 13M8 19L13 4" stroke={LINE} strokeWidth="1.3" strokeDasharray="3 2" />{[[8, 19], [32, 13], [13, 4]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.4" fill={GOLD} stroke={EDGE} />)}</Picture>;
export const OriginPicture = () => <Picture><path d="M10 20H34M10 20V3" stroke="var(--color-border-light)" strokeWidth="1.4" /><path d="M10 20L32 11M10 20L4 5" stroke={EDGE} strokeWidth="1.7" /><path d="M27 20a17 17 0 0 0-1.5-6.5" stroke={GOLD} strokeWidth="1.8" /><circle cx="10" cy="20" r="3" fill={GOLD} stroke={EDGE} /></Picture>;
export const ColumnsPicture = () => <Picture><rect x="15" y="3" width="20" height="18" fill={GOLD} opacity="0.35" /><path d="M5 5a2 2 0 0 1 2-2H33a2 2 0 0 1 2 2V19a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2ZM5 9H35M5 15H35M15 3V21M25 3V21" stroke="var(--color-text-faint)" strokeWidth="1.2" /></Picture>;
const Chain = ({ d }) => <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
export const LinkMark = () => <Chain d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.700 1.700M14 11a5 5 0 0 0-7.500-.5l-3 3a5 5 0 0 0 7 7l1.700-1.700" />;
export const UnlinkMark = () => <Chain d="M18.800 12.300l1.700-1.800a5 5 0 0 0-7-7l-1.800 1.700M5.200 11.700l-1.700 1.800a5 5 0 0 0 7 7l1.800-1.700M8 2v3M2 8h3M16 19v3M19 16h3" />;

export const line = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45 }, amber = { ...line, color: "var(--color-warn-text)" };

// a name in a box as wide as the card
export const NameBox = ({ label, ...input }) => <label className="tl-field"><span>{label}</span><div className="tl-box"><input {...input} /></div></label>;

// one point per line
export const PointsBox = ({ label, name, value, onChange, placeholder }) => (
  <label className="tl-field"><span>{label}</span><textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} wrap="off" spellCheck={false} placeholder={placeholder} aria-label={name} dir="ltr"
    style={{ width: "100%", minHeight: 62, boxSizing: "border-box", padding: "5px 8px", border: "1px solid var(--color-border-light)", borderRadius: 8, background: "var(--color-bg)", color: "var(--color-text)", fontFamily: "monospace", fontSize: "var(--font-size-xs)", resize: "vertical" }} /></label>
);

// what is tied, in one line; the pencil opens what is behind it
export const TieLine = ({ name, code, end, open, onEdit }) => (
  <div className="tl-tie"><span><b><bdi dir="auto">{name}</bdi></b>{code && <small> <bdi dir="ltr">{code}</bdi></small>}</span>{end && <small>{end}</small>}
    <button type="button" data-btn-own="" className="sp-row-icon" aria-label={`${tr("Change")}: ${name}`} title={tr("Change")} aria-expanded={open} onClick={onEdit}><PencilMark /></button></div>
);

export function TieFigures({ tie }) {
  const each = (d) => tie.residuals.map((r) => r.toFixed(d)).join(" · "), off = Math.abs(tie.scale - 1);
  const figures = [[tr("Rotation"), `${tie.rotationDeg.toFixed(4)}°`], [tr("Scale"), tie.scale.toFixed(6)], tie.rmsM != null && ["RMS", `${tie.rmsM.toFixed(3)} m`, tr("{rms} m RMS over {n} point(s)", { rms: tie.rmsM.toFixed(3), n: tie.n })]].filter(Boolean);
  return (<>
    <div className="tl-three">{figures.map(([name, value, tip]) => <div key={name} title={tip}><span>{name}</span><b><bdi dir="ltr">{value}</bdi></b></div>)}</div>
    {tie.residuals?.length > 0 && <div className="tl-line" title={`${each(3)} m`} style={{ fontSize: "var(--font-size-sm)" }}><span>{tr("Error of each point")}</span><b><bdi dir="ltr">{each(2)} m</bdi></b></div>}
    {tie.n === 2 && tie.mode === "points" && <div style={line}>{tr("Two points fit exactly: a third shows whether the tie is right.")}</div>}
    {off > 0.01 && <div style={amber}>{tr("The scale is {pct}% off 1: a unit (feet?) or a wrong point.", { pct: (off * 100).toFixed(1) })}</div>}
  </>);
}
