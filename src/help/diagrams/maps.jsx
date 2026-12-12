// TASKS.csv #4371 / #4486 / #4490 / #4491 / #4586 (the manual review, 2026-12-11) — drawn figures for the Maps pages, so the tools stop sharing one picture: the three
// ways to fix a coordinate system (a table), a layer before and after Reproject, the kinds of outline file and how each is placed (a table), the two kinds of web
// service with the dialog's three steps, and a claim card beside claims in three states. Like the other Help diagrams (index.jsx): colours are the page's CSS
// variables, sizes its font tokens, labels are tr() keys of a few words; the spatial ones are SVG in a dir="ltr" box and never mirror. The claim names and numbers are invented.
import React from "react";
import { t as tr } from "../../lib/i18n.js";

const svgText = (size = "sm") => ({ fontSize: `var(--font-size-${size})`, fill: "var(--color-text)" });
const muted = (size = "xs") => ({ fontSize: `var(--font-size-${size})`, fill: "var(--color-text-muted)" });
const ltr = { direction: "ltr" };
const box = { fill: "var(--color-bg-subtle)", stroke: "var(--color-border)" };
const th = { padding: "3px 8px", textAlign: "start", fontWeight: 600, borderBottom: "1px solid var(--color-border)" };
const td = { padding: "3px 8px", verticalAlign: "top" };
const tbl = { borderCollapse: "collapse", fontSize: "var(--font-size-sm)", color: "var(--color-text)" };

function Arrow({ x1, y1, x2, y2, color = "var(--color-text-muted)" }) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, s = 5;
  return <g><line x1={x1} y1={y1} x2={x2} y2={y2} style={{ stroke: color }} strokeWidth={1.4} /><path d={`M${x2} ${y2} L${x2 - ux * s - uy * 3} ${y2 - uy * s + ux * 3} L${x2 - ux * s + uy * 3} ${y2 - uy * s - ux * 3} Z`} style={{ fill: color }} /></g>;
}

// three rows: what is wrong, the button to use, and what it changes
function CrsChoices() {
  const rows = [
    [tr("Nothing has a coordinate system yet, or all of it is mislabelled"), "Project CRS", tr("the project")],
    [tr("One layer landed in the wrong place"), "A layer", tr("that layer only")],
    [tr("I need a converted copy of a file"), "A file", tr("a new file; the project is untouched")],
  ];
  return (
    <div dir="ltr" style={ltr}>
      <table style={tbl}>
        <thead><tr><th style={th}>{tr("What is wrong")}</th><th style={th}>{tr("Use")}</th><th style={th}>{tr("What changes")}</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}><td style={td}>{r[0]}</td><td style={{ ...td, fontWeight: 600, whiteSpace: "nowrap" }}>{r[1]}</td><td style={td}>{r[2]}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

// a layer far from the holes, an arrow, the same layer on them
function CrsBeforeAfter() {
  const holes = [[0, 0], [14, 6], [-12, 8], [6, -12], [-6, -8]];
  const half = (cx, onHoles) => (
    <g>
      <rect x={cx - 100} y={20} width={200} height={130} rx={4} style={box} />
      {holes.map((h, i) => <circle key={i} cx={cx + h[0] - (onHoles ? 0 : 50)} cy={85 + h[1]} r={3.2} style={{ fill: "var(--color-text)" }} />)}
      <rect x={onHoles ? cx - 38 : cx + 28} y={onHoles ? 60 : 38} width={76} height={50} style={{ fill: "var(--color-accent)", opacity: 0.25, stroke: "var(--color-accent)" }} />
    </g>
  );
  return (
    <div dir="ltr" style={ltr}>
      <svg viewBox="0 0 520 190" width="100%" aria-hidden="true">
        {half(120, false)}{half(400, true)}
        <Arrow x1={232} y1={85} x2={288} y2={85} />
        <text x={260} y={72} textAnchor="middle" style={svgText()}>{tr("Reproject")}</text>
        <text x={120} y={170} textAnchor="middle" style={muted()}>{tr("A zone off: far from the holes")}</text>
        <text x={400} y={170} textAnchor="middle" style={muted()}>{tr("Lands on the holes")}</text>
        <text x={30} y={40} style={muted()}>● {tr("holes")}</text>
      </svg>
    </div>
  );
}

// the kinds of outline file: how each is placed and what you get
function OutlineKinds() {
  const rows = [
    [".ply, .dxf", tr("the project's CRS"), tr("one boundary per file or DXF layer")],
    [".shp (.zip), .gpkg", tr("its own CRS, if stated"), tr("one per file or table")],
    [".kml, .kmz, .gpx, .geojson", tr("WGS 84"), tr("lines and polygons only")],
  ];
  return (
    <div dir="ltr" style={ltr}>
      <table style={tbl}>
        <thead><tr><th style={th}>{tr("File")}</th><th style={th}>{tr("Placed by")}</th><th style={th}>{tr("You get")}</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}><td style={{ ...td, fontFamily: "var(--font-mono, monospace)", fontSize: "var(--font-size-xs)", whiteSpace: "nowrap" }}>{r[0]}</td><td style={td}>{r[1]}</td><td style={td}>{r[2]}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

// the two kinds of web service, then the dialog's three steps
function WebServices() {
  const rows = [
    ["WMS", tr("a picture, draped"), tr("no"), "Maps > GeoTIFF / GXF"],
    ["WFS", tr("lines and polygons"), tr("yes, attributes"), "Geological Mapping > Geology map"],
  ];
  const step = (x, n, head, lines) => (
    <g>
      <rect x={x} y={4} width={158} height={96} rx={5} style={box} />
      <text x={x + 10} y={22} style={{ ...svgText(), fontWeight: 600 }}>{n} {head}</text>
      {lines.map((l, i) => <text key={i} x={x + 10} y={40 + i * 14} style={muted()}>{l}</text>)}
    </g>
  );
  return (
    <div dir="ltr" style={ltr}>
      <table style={tbl}>
        <thead><tr><th style={th}>{tr("Service")}</th><th style={th}>{tr("You get")}</th><th style={th}>{tr("Keeps values?")}</th><th style={th}>{tr("Listed under")}</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}><td style={{ ...td, fontWeight: 600 }}>{r[0]}</td><td style={td}>{r[1]}</td><td style={td}>{r[2]}</td><td style={td}>{r[3]}</td></tr>)}</tbody>
      </table>
      <svg viewBox="0 0 520 106" width="100%" aria-hidden="true" style={{ marginTop: 8 }}>
        {step(0, "1", tr("Service"), [tr("Common services"), tr("or a URL"), "Fetch layers"])}
        {step(181, "2", tr("Layer"), [tr("Choose a layer…")])}
        {step(362, "3", tr("Details"), [tr("WMS: Area, Detail"), tr("WFS: Limit to the"), tr("project area"), "Import this layer"])}
        <Arrow x1={160} y1={52} x2={179} y2={52} />
        <Arrow x1={341} y1={52} x2={360} y2={52} />
      </svg>
    </div>
  );
}

// a claim card (invented), beside claims in three states with holes inside the active one
function ClaimBox() {
  const rows = [[tr("Name"), "Blue Jay 3"], [tr("Tenure #"), "100001"], [tr("Status"), tr("Active")], [tr("Expiry"), "2027-04-30"], [tr("Area (ha)"), "412.6"]];
  const claim = (x, w, c, label) => (
    <g>
      <rect x={x} y={34} width={w} height={96} style={{ fill: c, opacity: 0.22, stroke: c }} strokeWidth={1.5} />
      <text x={x + w / 2} y={150} textAnchor="middle" style={muted()}>{label}</text>
    </g>
  );
  return (
    <div dir="ltr" style={ltr}>
      <svg viewBox="0 0 520 170" width="100%" aria-hidden="true">
        <rect x={0} y={8} width={190} height={146} rx={5} style={box} />
        {rows.map((r, i) => (
          <g key={i}>
            <text x={10} y={30 + i * 22} style={muted("sm")}>{r[0]}</text>
            <text x={90} y={30 + i * 22} style={svgText()}>{r[1]}</text>
          </g>
        ))}
        <text x={10} y={146} style={muted()}>☑ {tr("Drape on terrain")}</text>
        {claim(230, 110, "var(--color-success-solid, #2e9e5b)", tr("Active"))}
        {claim(340, 80, "var(--color-warning-solid, #e8901a)", tr("Pending"))}
        {claim(420, 90, "var(--color-danger-solid)", tr("Expired"))}
        {[[260, 66], [290, 90], [318, 62], [276, 112]].map((h, i) => <circle key={i} cx={h[0]} cy={h[1]} r={3.2} style={{ fill: "var(--color-text)" }} />)}
      </svg>
    </div>
  );
}

export const MAPS_DIAGRAMS = { crsChoices: CrsChoices, crsBeforeAfter: CrsBeforeAfter, outlineKinds: OutlineKinds, webServices: WebServices, claimBox: ClaimBox };
