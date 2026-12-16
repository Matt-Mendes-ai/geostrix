// TASKS.csv #4405 (manual review 2026-12, Geophysics) — each Geophysics tool's own labelled picture, in place of five shared unlabelled icons
// (the depth-of-investigation section stood on six pages, two of them tools with no depth of investigation). Same rules as ./index.jsx:
// loaded with the Help pane, theme colours, sizes from the font tokens, labels tr() keys of three words or fewer; the spatial ones in a
// dir="ltr" box, never mirrored; the tables are HTML and follow the reading direction.
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { WEIGHT, SW, sizeVar, weightOf, roleColour } from "./figureStyle.js"; // TASKS.csv #5207 — line weights from the figure tokens
import { FitSvg } from "./fitSvg.jsx"; // TASKS.csv #5220 — labels stay inside their figure

const svgText = (size = "xs") => ({ fontSize: sizeVar(size), fill: "var(--fig-ink)" });
const muted = (size = "xs") => ({ fontSize: sizeVar(size), fill: "var(--fig-context)" });
const ink = (w = 1.4, c = "text") => ({ stroke: roleColour(c), strokeWidth: WEIGHT[weightOf(w)], vectorEffect: "non-scaling-stroke", fill: "none" });
const fill = (c, o = 1) => ({ fill: roleColour(c), fillOpacity: o });
const ltr = { direction: "ltr" };
const Box = ({ w, h, children }) => <div dir="ltr" style={ltr}><FitSvg viewBox={`0 0 ${w} ${h}`} width="100%" aria-hidden="true">{children}</FitSvg></div>;
const path = (pts) => "M" + pts.map(([x, y]) => `${+x.toFixed(1)} ${+y.toFixed(1)}`).join(" L");
const cell = { padding: "3px 6px", borderBottom: "1px solid var(--fig-context)", verticalAlign: "top" };
const head = { ...cell, fontWeight: 700, color: "var(--fig-context)", textAlign: "start" };
const Table = ({ cols, rows }) => (
  <table style={{ borderCollapse: "collapse", width: "100%", fontSize: "var(--fig-label-size)", color: "var(--fig-ink)" }}>
    <thead><tr>{cols.map((c) => <th key={c} style={head}>{c}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} style={{ ...cell, fontWeight: j === r.length - 1 ? 600 : 400 }}>{c}</td>)}</tr>)}</tbody>
  </table>
);

// G1 (#4407) — which button opens which file: the redirections the pages repeated, once
function WhichButton() {
  return <Table cols={[tr("You have"), tr("Open it with")]} rows={[
    [tr("Readings at points (CSV, .xyz)"), tr("Point survey")],
    [tr("A grid (GeoTIFF, GXF, .grd)"), tr("Maps > GeoTIFF / GXF")],
    [tr("IP line with electrodes"), tr("IP / Resistivity")],
    [tr("TEM lines (a column per gate)"), tr("EM > TEM line data")],
    [tr("Downhole TEM or PEM"), tr("EM > Borehole EM")],
    [tr("DUALEM or GEM-2 soundings"), tr("EM > FDEM 1D")],
    [tr(".edi soundings"), tr("MT / AMT")],
    [tr("A finished 3D model"), tr("Block models")],
    [tr(".omf or .geoh5"), tr("OMF")],
    [tr("A downhole log"), tr("StrixViewer > Add layer")],
  ]} />;
}

// G2 (#4410) — the three Station heights choices: the sensor's height comes from the z column, from z plus a height, or from the terrain plus a height
function StationHeights() {
  const ground = (x0) => path([0, 1, 2, 3, 4].map((i) => [x0 + i * 22, 92 - 8 * Math.sin(i * 1.1)]));
  const col = (x0, label, sub, z, drawZ, drawH) => (
    <g>
      <path d={ground(x0)} style={ink(2, "text-muted")} />
      <circle cx={x0 + 44} cy={z} r={4} style={fill("accent")} />
      {drawZ && <line x1={x0 + 88} y1={z} x2={x0 + 88} y2={112} style={{ ...ink(1, "text-muted"), strokeDasharray: "3 2" }} />}
      {drawZ && <text x={x0 + 92} y={(z + 112) / 2} style={muted()}>z</text>}
      {drawH && <line x1={x0 + 44} y1={z + 5} x2={x0 + 44} y2={drawH} style={{ ...ink(1.2, "accent-dark") }} />}
      {drawH && <text x={x0 + 48} y={(z + drawH) / 2 + 3} style={muted()}>{tr("height")}</text>}
      <text x={x0 + 44} y={128} textAnchor="middle" style={svgText()}>{label}</text>
      <text x={x0 + 44} y={141} textAnchor="middle" style={muted()}>{sub}</text>
    </g>
  );
  return (
    <Box w={330} h={146}>
      {col(4, tr("Sensor elevation"), tr("z is the sensor"), 40, true, null)}
      {col(116, tr("Ground + height"), tr("z is the ground"), 60, true, 88)}
      {col(228, tr("Terrain + height"), tr("z ignored"), 62, false, 88)}
      <line x1={0} y1={112} x2={330} y2={112} style={{ ...ink(0.6, "border") }} />
    </Box>
  );
}

// G3 (#4412) — a DC / IP line: the electrodes, the pseudosection of apparent values, the inverted section with its depth of investigation
function DcipLine() {
  const xs = Array.from({ length: 11 }, (_, i) => 30 + i * 26);
  const pseudo = [];
  for (let n = 1; n <= 4; n++) for (let i = 0; i < 11 - n - 1; i++) pseudo.push([xs[i] + (n + 1) * 13, 46 + n * 9, Math.max(0, 1 - Math.abs(xs[i] + (n + 1) * 13 - 170) / 90 - n * 0.05)]);
  const doi = path(xs.map((x) => [x, 150 - 10 * Math.sin(((x - 30) / 260) * Math.PI)]));
  return (
    <Box w={330} h={196}>
      <line x1={20} y1={18} x2={310} y2={18} style={ink(1.4, "text-muted")} />
      {xs.map((x) => <path key={x} d={`M${x - 3} 18 L${x + 3} 18 L${x} 26 Z`} style={fill("text")} />)}
      <text x={20} y={12} style={svgText()}>{tr("Electrodes")}</text>
      {pseudo.map(([x, y, v], i) => <circle key={i} cx={x} cy={y} r={3.2} style={fill("danger-solid", 0.15 + 0.8 * v)} />)}
      <text x={316} y={66} textAnchor="end" style={svgText()}>{tr("Pseudosection")}</text>
      <text x={316} y={78} textAnchor="end" style={muted()}>{tr("apparent values")}</text>
      <rect x={30} y={100} width={260} height={76} style={{ ...fill("bg-subtle"), stroke: "var(--fig-context)" }} />
      <ellipse cx={170} cy={128} rx={36} ry={13} style={fill("danger-solid", 0.75)} />
      <ellipse cx={95} cy={118} rx={22} ry={8} style={fill("info", 0.6)} />
      <path d={`${doi} L290 176 L30 176 Z`} style={fill("bg", 0.75)} />
      <path d={doi} style={{ ...ink(1.4), strokeDasharray: "4 3" }} />
      <text x={34} y={112} style={svgText()}>{tr("Inverted section")}</text>
      <text x={294} y={146} style={muted()}>{tr("DOI")}</text>
      <text x={160} y={172} textAnchor="middle" style={muted()}>{tr("below: not data")}</text>
      <text x={160} y={192} textAnchor="middle" style={muted()}>{tr("distance along the line")}</text>
    </Box>
  );
}

// G4 (#4415) — a surface model (Copernicus) against the bare earth: over forest it reads the canopy; over ground mined since, the old surface
function TerrainCanopy() {
  const bare = [[0, 96], [60, 92], [120, 98], [170, 100], [200, 130], [250, 132], [280, 102], [330, 98]];
  const model = [[0, 96], [60, 92], [70, 72], [120, 76], [130, 98], [170, 100], [200, 100], [250, 100], [280, 102], [330, 98]];
  return (
    <Box w={330} h={160}>
      {[78, 92, 106, 118].map((x) => <g key={x}><line x1={x} y1={98} x2={x} y2={84} style={ink(2, "text-muted")} /><circle cx={x} cy={78} r={8} style={fill("tier-basic", 0.55)} /></g>)}
      <path d={path(bare) + " L330 150 L0 150 Z"} style={fill("bg-subtle")} />
      <path d={path(bare)} style={ink(2, "text")} />
      <path d={path(model)} style={{ ...ink(2, "danger-solid"), strokeDasharray: "5 3" }} />
      <line x1={100} y1={97} x2={100} y2={110} style={ink(3, "accent-dark")} />
      <line x1={225} y1={131} x2={225} y2={145} style={ink(3, "accent-dark")} />
      <text x={98} y={58} textAnchor="middle" style={svgText()}>{tr("Forest: canopy top")}</text>
      <text x={225} y={92} textAnchor="middle" style={svgText()}>{tr("Mined since")}</text>
      <text x={225} y={122} textAnchor="middle" style={muted()}>{tr("collar below it")}</text>
      <text x={4} y={14} style={{ ...svgText(), fill: "var(--color-danger-solid)" }}>{tr("Surface model")}</text>
      <text x={4} y={28} style={svgText()}>{tr("Bare earth")}</text>
      <line x1={70} y1={10} x2={92} y2={10} style={{ ...ink(2, "danger-solid"), strokeDasharray: "5 3" }} />
      <line x1={70} y1={24} x2={92} y2={24} style={ink(2, "text")} />
    </Box>
  );
}

// G5 (#4417) — one TEM decay on log axes: the gates, the noise floor, the late part the decay constant (tau) is fitted to
function TemDecay() {
  const X = (t) => 40 + t * 26, Y = (v) => 20 + v * 22; // t: gate 0..10; v: log-decade from the top
  const pts = Array.from({ length: 11 }, (_, i) => [X(i), Y(Math.min(5.1, 0.3 + i * 0.42 + (i > 5 ? (i - 5) * 0.08 : 0)))]);
  return (
    <Box w={330} h={182}>
      <line x1={40} y1={14} x2={40} y2={140} style={ink(1, "text-muted")} />
      <line x1={40} y1={140} x2={310} y2={140} style={ink(1, "text-muted")} />
      {pts.map(([x], i) => <line key={i} x1={x} y1={136} x2={x} y2={144} style={ink(1, "text-muted")} />)}
      <line x1={40} y1={130} x2={310} y2={130} style={{ ...ink(1.2, "danger-solid"), strokeDasharray: "4 3" }} />
      <text x={308} y={126} textAnchor="end" style={{ ...muted(), fill: "var(--color-danger-solid)" }}>{tr("noise floor")}</text>
      <path d={path(pts)} style={ink(1.4, "text-muted")} />
      {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3.2} style={fill(i >= 5 ? "accent" : "text")} />)}
      <line x1={pts[5][0] - 10} y1={pts[5][1] - 8} x2={pts[10][0] + 8} y2={pts[10][1] + 8} style={ink(2, "accent-dark")} />
      <text x={pts[7][0] + 6} y={pts[7][1] - 12} style={svgText()}>{tr("tau: late fit")}</text>
      <text x={46} y={24} style={svgText()}>{tr("Decay")}</text>
      <text x={175} y={160} textAnchor="middle" style={muted()}>{tr("gates (time, log)")}</text>
      <text x={16} y={90} transform="rotate(-90 16 90)" textAnchor="middle" style={muted()}>{tr("signal (log)")}</text>
    </Box>
  );
}

// G6 (#4418) — borehole EM: a hole passing a conductor, and the cross-component profile down the hole: a slow decay and a change of sign
function BoreholeEm() {
  const prof = Array.from({ length: 29 }, (_, i) => { const d = i * 4.4; const s = (d - 64) / 14; return [250 + (-40 * s) / (1 + s * s), 18 + d]; });
  return (
    <Box w={345} h={168}>
      <line x1={10} y1={16} x2={170} y2={16} style={ink(1.6, "text-muted")} />
      <line x1={70} y1={16} x2={98} y2={146} style={ink(3, "accent-dark")} />
      <circle cx={70} cy={16} r={3.5} style={fill("text")} />
      <ellipse cx={128} cy={82} rx={12} ry={34} transform="rotate(12 128 82)" style={fill("danger-solid", 0.7)} />
      <text x={146} y={70} style={svgText()}>{tr("Conductor")}</text>
      <text x={20} y={150} style={svgText()}>{tr("The hole")}</text>
      <line x1={250} y1={18} x2={250} y2={146} style={ink(1, "text-muted")} />
      <path d={path(prof)} style={ink(2, "info")} />
      <text x={250} y={12} textAnchor="middle" style={svgText()}>{tr("Cross component")}</text>
      <text x={342} y={106} textAnchor="end" data-max={84} style={muted()}>{tr("sign changes")}</text>
      <text x={196} y={162} style={muted()}>{tr("depth down hole")}</text>
    </Box>
  );
}

// G7 (#4551) — MT: what the tool shows, left to right: the pseudosection, one station's curves, the depth points under the stations
function MtViews() {
  const shade = (i, j) => Math.max(0, 1 - Math.hypot(i - 3, j - 3.2) / 3.4);
  return (
    <Box w={330} h={130}>
      {Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => <rect key={`${i}${j}`} x={8 + i * 14} y={22 + j * 12} width={14} height={12} style={fill("danger-solid", 0.12 + 0.8 * shade(i, j))} />))}
      <rect x={50} y={22} width={14} height={72} style={ink(1.6, "accent-dark")} />
      <text x={50} y={14} textAnchor="middle" style={svgText()}>{tr("Pseudosection")}</text>
      <text x={50} y={110} textAnchor="middle" style={muted()}>{tr("period down")}</text>
      <path d="M100 58 L120 58" style={ink(1.4, "text-muted")} /><path d="M116 54 L122 58 L116 62" style={ink(1.4, "text-muted")} />
      <rect x={128} y={22} width={84} height={72} style={{ ...fill("bg-subtle"), stroke: "var(--fig-context)" }} />
      <path d={path([[132, 40], [150, 44], [168, 56], [186, 70], [208, 76]])} style={ink(1.6, "info")} />
      <path d={path([[132, 46], [150, 52], [168, 60], [186, 66], [208, 68]])} style={ink(1.6, "danger-solid")} />
      <text x={170} y={14} textAnchor="middle" style={svgText()}>{tr("Station curves")}</text>
      <text x={170} y={110} textAnchor="middle" style={muted()}>{tr("xy, yx apart: 3D")}</text>
      <path d="M218 58 L238 58" style={ink(1.4, "text-muted")} /><path d="M234 54 L240 58 L234 62" style={ink(1.4, "text-muted")} />
      <line x1={246} y1={24} x2={324} y2={24} style={ink(1.4, "text-muted")} />
      {[256, 274, 292, 310].map((x, k) => [0, 1, 2, 3, 4].map((d) => <circle key={`${x}${d}`} cx={x} cy={32 + d * 13} r={3} style={fill("danger-solid", 0.2 + 0.7 * shade(k + 1, d + 1))} />))}
      <text x={285} y={14} textAnchor="middle" style={svgText()}>{tr("Depth points")}</text>
      <text x={285} y={110} textAnchor="middle" style={muted()}>{tr("1D: a first look")}</text>
    </Box>
  );
}

// G8 (#4553) — FDEM 1D: the carried instrument and its height, each sounding's misfit against 1, the layered section, the depth of investigation, pale below it
function FdemSection() {
  const xs = Array.from({ length: 8 }, (_, i) => 70 + i * 30);
  const doi = xs.map((x, i) => [x + 15, 104 - 12 * Math.sin(i * 0.8)]);
  return (
    <Box w={330} h={160}>
      <rect x={14} y={26} width={36} height={6} rx={2} style={fill("text")} />
      <circle cx={18} cy={29} r={4} style={fill("accent")} /><circle cx={46} cy={29} r={4} style={fill("accent")} />
      <line x1={32} y1={36} x2={32} y2={58} style={ink(1.2, "accent-dark")} />
      <text x={4} y={16} style={svgText()}>{tr("Sensor height")}</text>
      <line x1={70} y1={44} x2={310} y2={44} style={{ ...ink(1, "text-muted"), strokeDasharray: "3 2" }} />
      {xs.map((x, i) => <circle key={`m${i}`} cx={x + 15} cy={i === 5 ? 30 : 44 + (i % 3) - 1} r={3} style={fill(i === 5 ? "danger-solid" : "text")} />)}
      <text x={314} y={47} style={muted()}>1</text>
      <text x={190} y={22} textAnchor="middle" style={svgText()}>{tr("Misfit")}</text>
      <line x1={4} y1={60} x2={326} y2={60} style={ink(2, "text")} />
      {xs.map((x, i) => [0, 1, 2, 3, 4].map((l) => <rect key={`${i}${l}`} x={x} y={60 + l * 16} width={30} height={16} style={fill("danger-solid", 0.1 + 0.16 * ((l + i) % 5))} />))}
      <path d={`${path(doi)} L325 140 L70 140 Z`} style={fill("bg", 0.7)} />
      <path d={path(doi)} style={ink(1.6)} />
      <text x={66} y={78} textAnchor="end" style={svgText()}>{tr("Layers")}</text>
      <text x={66} y={110} textAnchor="end" style={svgText()}>{tr("DOI")}</text>
      <text x={196} y={154} textAnchor="middle" style={muted()}>{tr("below: not data")}</text>
    </Box>
  );
}

// G9 (#4564) — the cell budget: a model as in the file, merged 2 x 2 x 2 into one for the 3D view; the same volume
function CellMerge() {
  const cube = (x0, n, label, sub) => {
    const s = 72 / n, out = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out.push(<rect key={`${i}${j}`} x={x0 + i * s} y={24 + j * s} width={s} height={s} style={{ ...fill("info", 0.25 + 0.6 * (((i * 7 + j * 3) % n) / n)), stroke: "var(--fig-surface)", strokeWidth: WEIGHT.context, vectorEffect: "non-scaling-stroke" }} />);
    return <g>{out}<path d={`M${x0} 24 L${x0 + 14} 12 L${x0 + 86} 12 L${x0 + 72} 24 Z M${x0 + 72} 24 L${x0 + 86} 12 L${x0 + 86} 84 L${x0 + 72} 96 Z`} style={{ ...fill("bg-subtle"), stroke: "var(--fig-context)" }} />
      <text x={x0 + 40} y={114} textAnchor="middle" style={svgText()}>{label}</text><text x={x0 + 40} y={128} textAnchor="middle" style={muted()}>{sub}</text></g>;
  };
  return (
    <Box w={330} h={134}>
      {cube(30, 8, tr("As in the file"), tr("many small cells"))}
      <path d="M140 60 L188 60" style={ink(1.6, "text-muted")} /><path d="M182 55 L190 60 L182 65" style={ink(1.6, "text-muted")} />
      <text x={164} y={50} textAnchor="middle" style={muted()}>{tr("2×2×2 into one")}</text>
      {cube(210, 4, tr("In the 3D view"), tr("same volume"))}
    </Box>
  );
}

// G10 (#4566) — OMF: what each kind of object in a v1 file becomes, and what is skipped
function OmfRoutes() {
  const rows = [[tr("Points"), tr("3D view")], [tr("Lines"), tr("3D view")], [tr("Surfaces"), tr("3D view")], [tr("Volumes"), tr("Block models")], [tr("Grid surfaces, v2"), tr("Skipped")]];
  return (
    <Box w={330} h={150}>
      <path d="M10 40 L44 40 L54 50 L54 110 L10 110 Z" style={{ ...fill("bg-subtle"), stroke: "var(--fig-context)" }} />
      <text x={32} y={80} textAnchor="middle" style={svgText()}>.omf</text>
      <text x={32} y={128} textAnchor="middle" style={muted()}>v1</text>
      {rows.map(([a, b], i) => { const y = 18 + i * 28, skip = i === 4; return (
        <g key={i}>
          <path d={`M56 75 L130 ${y}`} style={{ ...ink(1.2, skip ? "border" : "text-muted"), strokeDasharray: skip ? "4 3" : undefined }} />
          <text x={136} y={y + 4} style={svgText()}>{a}</text>
          <text x={324} y={y + 4} textAnchor="end" style={skip ? muted() : { ...svgText(), fontWeight: 700 }}>{b}</text>
        </g>); })}
    </Box>
  );
}

// G11 (#4603) — Profile of a line: the chosen line among its neighbours, a spike (noise) and a step (levelling)
function MagProfile() {
  const X = (i) => 30 + i * 9.5;
  const base = (i) => 96 - 40 * Math.exp(-(((i - 15) / 5) ** 2));
  const line = Array.from({ length: 31 }, (_, i) => [X(i), base(i) - (i === 24 ? 34 : 0)]);
  return (
    <Box w={330} h={150}>
      <line x1={30} y1={12} x2={30} y2={120} style={ink(1, "text-muted")} />
      <line x1={30} y1={120} x2={320} y2={120} style={ink(1, "text-muted")} />
      <path d={path(Array.from({ length: 31 }, (_, i) => [X(i), base(i) + 10]))} style={ink(1, "border")} />
      <path d={path(Array.from({ length: 31 }, (_, i) => [X(i), base(i) - 28]))} style={{ ...ink(1, "border"), strokeDasharray: "3 2" }} />
      <path d={path(line)} style={ink(2.2, "accent-dark")} />
      <text x={X(15)} y={44} textAnchor="middle" style={svgText()}>{tr("The chosen line")}</text>
      <text x={X(24) + 6} y={56} style={svgText()}>{tr("Spike: noise")}</text>
      <text x={X(3)} y={60} style={muted()}>{tr("Step: levelling")}</text>
      <text x={X(3)} y={112} style={muted()}>{tr("Neighbours")}</text>
      <text x={175} y={140} textAnchor="middle" style={muted()}>{tr("distance along the line")}</text>
      <text x={16} y={66} transform="rotate(-90 16 66)" textAnchor="middle" style={muted()}>nT</text>
    </Box>
  );
}

// G12 (#4607) — radiometrics: the signal comes from the top few tens of centimetres; cover weakens it, water stops it
function RadioCover() {
  const wave = (x, y0, n) => Array.from({ length: n }, (_, k) => <path key={k} d={`M${x + k * 12} ${y0} q 3 -6 0 -12 q -3 -6 0 -12 q 3 -6 0 -12`} style={ink(1.4, "danger-solid")} />);
  return (
    <Box w={330} h={386}>
      <rect x={4} y={86} width={322} height={44} style={fill("bg-subtle")} />
      {Array.from({ length: 27 }, (_, k) => <line key={k} x1={8 + k * 12} y1={128} x2={20 + k * 12} y2={90} style={ink(0.6, "border")} />)}
      <rect x={114} y={74} width={104} height={12} style={fill("tier-basic", 0.5)} />
      <rect x={222} y={70} width={104} height={16} style={fill("info", 0.45)} />
      {wave(30, 82, 3)}{wave(160, 70, 1)}
      <text x={56} y={18} textAnchor="middle" style={svgText()}>{tr("Outcrop: strong")}</text>
      <text x={166} y={18} textAnchor="middle" style={svgText()}>{tr("Cover: weak")}</text>
      <text x={274} y={18} textAnchor="middle" style={svgText()}>{tr("Water: none")}</text>
      <text x={165} y={145} textAnchor="middle" style={muted()}>{tr("only the top 30 cm")}</text>
      {/* TASKS.csv #4606 — then the K-eTh-eU ternary image the page ends on (Maps): red K, green eTh, blue eU, as RasterModule's makeTernary paints it.
          The fills are the image's own colours, not theme colours, so they are literal. */}
      {ternaryCells(8).map(({ d, rgb }, k) => <path key={`t${k}`} d={d} fill={rgb} stroke={rgb} strokeWidth={SW.context} vectorEffect="non-scaling-stroke" />)}
      <path d="M75 172 L20 262 L130 262 Z" style={ink(1)} />
      <text x={75} y={168} textAnchor="middle" style={svgText()}>K</text>
      <text x={14} y={274} style={svgText()}>eTh</text>
      <text x={124} y={274} style={svgText()}>eU</text>
      {[["rgb(230,40,40)", tr("Red: K, potassic alteration")], ["rgb(40,190,60)", tr("Green: eTh")], ["rgb(50,90,230)", tr("Blue: eU")], ["rgb(255,255,255)", tr("White: all three high")], ["rgb(40,40,40)", tr("Dark: cover or water")]].map(([c, label], k) => (
        <g key={`k${k}`}><rect x={26} y={290 + k * 18} width={10} height={10} fill={c} style={{ stroke: "var(--fig-context)" }} /><text x={42} y={299 + k * 18} style={svgText()}>{label}</text></g>
      ))}
    </Box>
  );
}
// #4606 — the triangle cut into n² small triangles, each the colour of its centre: K at the top, eTh bottom left, eU bottom right, scaled so the
// brightest channel is full (the centre, equal parts, is white)
function ternaryCells(n) {
  const A = [75, 172], B = [20, 262], C = [130, 262], out = [];
  const at = (i, j) => { const a = 1 - (i + j) / n, b = i / n, c = j / n; return [a * A[0] + b * B[0] + c * C[0], a * A[1] + b * B[1] + c * C[1]]; };
  const colour = (pts) => { const w = pts.reduce((s, [i, j]) => [s[0] + 1 - (i + j) / n, s[1] + i / n, s[2] + j / n], [0, 0, 0]); const m = Math.max(w[0], w[1], w[2]); return `rgb(${w.map((v) => Math.round(255 * v / m)).join(",")})`; };
  for (let i = 0; i < n; i++) for (let j = 0; i + j < n; j++) {
    const up = [[i, j], [i + 1, j], [i, j + 1]];
    out.push({ d: path(up.map(([p, q]) => at(p, q))) + " Z", rgb: colour(up) });
    if (i + j < n - 1) { const dn = [[i + 1, j], [i + 1, j + 1], [i, j + 1]]; out.push({ d: path(dn.map(([p, q]) => at(p, q))) + " Z", rgb: colour(dn) }); }
  }
  return out;
}

// G13 (#4405) — the EM chooser; #4608 — each button, the data it takes and what you get (the page's chips link each button's page)
function EmChooser() {
  return <Table cols={[tr("Button"), tr("Your EM data"), tr("You get")]} rows={[
    [tr("TEM line data"), tr("Ground or airborne TEM lines"), tr("Decays, tau map, 1D models")],
    [tr("Borehole EM"), tr("Downhole TEM or PEM"), tr("Profiles down each hole")],
    [tr("FDEM 1D"), tr("DUALEM or GEM-2 soundings"), tr("Conductivity with depth")],
    [tr("TEM: one channel as points…"), tr("One TEM channel in a table"), tr("A point survey to grid")],
  ]} />;
}

// TASKS.csv #4568 — what each point-survey method maps, printed once (on Gravity; Magnetics and Radiometrics link to it): cells of 1-3 words, units as read
function Methods() {
  return <Table cols={[tr("Method"), tr("Measures"), tr("Highs"), tr("Lows"), tr("Units")]} rows={[
    [tr("Magnetics"), tr("Magnetite, pyrrhotite"), tr("Intrusions, iron formation"), tr("Magnetite-destroying alteration"), "nT"],
    [tr("Gravity"), tr("Rock density"), tr("Massive sulphide, mafics"), tr("Felsic intrusions, cover"), "mGal"],
    [tr("Radiometrics"), tr("Surface K, eTh, eU"), tr("Potassic alteration"), tr("Water, thick cover"), "%, ppm"],
  ]} />;
}

export const GEO_DIAGRAMS = { geoWhichButton: WhichButton, geoStationHeights: StationHeights, geoDcipLine: DcipLine, geoTerrainCanopy: TerrainCanopy, geoTemDecay: TemDecay, geoBoreholeEm: BoreholeEm,
  geoMtViews: MtViews, geoFdemSection: FdemSection, geoCellMerge: CellMerge, geoOmfRoutes: OmfRoutes, geoMagProfile: MagProfile, geoRadioCover: RadioCover, geoEmChooser: EmChooser,
  geoMethods: Methods };
