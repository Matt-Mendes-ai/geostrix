// TASKS.csv #4384-#4599 (the user manual review of 3D Modelling, Matt 2026-12-11: "less text and more diagrams and figures") — one drawn figure per
// modelling tool, of that tool's own idea, in the style of ./index.jsx: SVG in a dir="ltr" box (never mirrored), the page's CSS variables, the
// unit colours of the other Help diagrams, labels tr() keys of three words or fewer. Codes such as DAC or AND are made-up log codes, not translated.
// Loaded with the Help pane, never at startup; listed in DIAGRAMS (./index.jsx).
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { WEIGHT, SW, weightOf, sizeVar, roleColour } from "./figureStyle.js"; // TASKS.csv #5207 — colours, weights and label sizes from the figure tokens
import { FitSvg } from "./fitSvg.jsx"; // TASKS.csv #5220 — labels stay inside their figure

export const UNIT = ["#d9b44a", "#7aa95c", "#c0504d", "#8fa7c9", "#b48ac4"]; // the unit colours of index.jsx's BuildModel / SurfaceShellBlock
export const ltr = { direction: "ltr" };
export const txt = (size = "xs") => ({ fontSize: sizeVar(size), fill: "var(--fig-ink)", fontVariantNumeric: "tabular-nums" });
export const mut = (size = "xs") => ({ fontSize: sizeVar(size), fill: "var(--fig-context)", fontVariantNumeric: "tabular-nums" });
export const ink = (w = 1.4, c = "text") => ({ fill: "none", stroke: roleColour(c), strokeWidth: WEIGHT[weightOf(w)], vectorEffect: "non-scaling-stroke" });
export const Box = ({ h = 160, w = 300, children }) => <div dir="ltr" style={ltr}><FitSvg viewBox={`0 0 ${w} ${h}`} width="100%" aria-hidden="true">{children}</FitSvg></div>;
// h: a halo in the page colour, for a label that sits over the drawing
export const T = ({ x, y, children, a = "middle", s = "xs", m = false, w, h = false }) => <text x={x} y={y} textAnchor={a} style={{ ...(m ? mut(s) : txt(s)), ...(h ? { stroke: "var(--fig-surface)", strokeWidth: WEIGHT.focus, vectorEffect: "non-scaling-stroke", paintOrder: "stroke" } : null) }} fontWeight={w}>{children}</text>;
export const hole = (x, y0, y1, k = x, c = "text-muted") => <line key={`h${k}`} x1={x} y1={y0} x2={x} y2={y1} style={{ stroke: roleColour(c) }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />;
export const dot = (x, y, c = "var(--fig-ink)", r = 2.6, k = `${x}-${y}`) => <circle key={k} cx={x} cy={y} r={r} style={{ fill: c }} />;
// a strip log: [[code, colour index, length]] from y, width w
export const log = (x, y, items, w = 14, labels = true, side = "right") => {
  let at = y;
  return items.map(([code, c, len, flag], i) => {
    const y0 = at; at += len;
    return (<g key={`${x}-${i}`}>
      <rect x={x} y={y0} width={w} height={len} style={{ fill: typeof c === "number" ? UNIT[c] : c, stroke: flag ? "var(--color-danger-solid)" : "var(--fig-context)", strokeWidth: WEIGHT[flag ? "boundary" : "context"] }} />
      {labels && code ? <text x={side === "left" ? x - 3 : x + w + 3} y={y0 + len / 2 + 3} textAnchor={side === "left" ? "end" : "start"} style={mut("xs")}>{code}</text> : null}
    </g>);
  });
};

// #4511 — which tool makes what: a surface through contacts, a closed volume around intervals, a block model of cells, with the tools of each
function WhichModel() {
  const holes = (x0) => [0, 26, 52].map((dx) => hole(x0 + dx, 10, 82, `${x0}${dx}`));
  const cols = [
    [60, tr("Surface"), [tr("Implicit surface"), tr("Strat. stack"), tr("Explicit surface"), tr("Model from map"), tr("Faults")]],
    [180, tr("Closed volume"), [tr("Vein / dyke"), tr("Alteration"), tr("Grade shell")]],
    [300, tr("Block model"), [tr("Estimation"), tr("Grade-tonnage"), tr("Block calculator")]],
  ];
  const cells = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const hot = (r === 1 && c > 0 && c < 3) || (r === 2 && c === 1);
    cells.push(<rect key={`${r}${c}`} x={218 + c * 16} y={14 + r * 16} width={16} height={16} style={{ fill: hot ? UNIT[2] : r < 1 ? UNIT[0] : UNIT[1], stroke: "var(--fig-context)" }} opacity={hot ? 0.9 : 0.55} />);
  }
  return (
    <Box w={360} h={196}>
      <g transform="translate(10 0)">{holes(24)}{dot(24, 34)}{dot(50, 42)}{dot(76, 52)}<path d="M10 30 C 34 36, 54 42, 90 56" style={ink(2, "accent")} /></g>
      <g transform="translate(30 0)">{holes(124)}
        {[[124, 36, 18], [150, 30, 26], [176, 40, 14]].map(([x, y, h]) => <rect key={x} x={x - 3} y={y} width={6} height={h} style={{ fill: UNIT[2] }} />)}
        <ellipse cx={150} cy={44} rx={36} ry={20} style={{ ...ink(1.8, "danger-solid"), strokeDasharray: "4 3" }} />
      </g>
      <g transform="translate(50 0)">{cells}</g>
      {cols.map(([x, head, tools]) => (
        <g key={x}>
          <T x={x} y={104} s="sm" w={600}>{head}</T>
          {tools.map((t, i) => <T key={t} x={x} y={120 + i * 14} m>{t}</T>)}
        </g>
      ))}
    </Box>
  );
}

// #4514 — Model settings: the model area round four holes, the resolution's cells, the surface detail along a contact, two holes not used
function ModelArea() {
  const xs = [22, 64, 108, 152, 196, 318];
  const cells = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) {
    const y = 34 + r * 18, below = y + 9 > 62 + c * 3.2;
    cells.push(<rect key={`${r}${c}`} x={50 + c * 18} y={y} width={18} height={18} style={{ fill: below ? UNIT[1] : UNIT[0], stroke: "var(--fig-surface)" }} opacity={0.45} />);
  }
  return (
    <Box w={340} h={170}>
      <line x1={6} y1={22} x2={334} y2={22} style={ink(1, "text-muted")} />
      {cells}
      {xs.map((x, i) => hole(x, 22, 130, x, i === 0 || i === 5 ? "border" : "text"))}
      <rect x={46} y={28} width={170} height={100} rx={3} style={{ ...ink(1.4, "info"), strokeDasharray: "5 3" }} />
      <path d="M50 62 C 100 68, 160 80, 212 90" style={ink(2, "accent")} />
      {[60, 78, 96, 114, 132, 150, 168, 186, 204].map((x) => { const y = 62 + ((x - 50) / 162) * 28; return <line key={x} x1={x} y1={y - 3} x2={x} y2={y + 3} style={ink(1, "accent")} />; })}
      <T x={131} y={146} s="sm" w={600}>{tr("Model area")}</T>
      <T x={222} y={112} a="start">{tr("Surface detail")}</T>
      <line x1={226} y1={98} x2={212} y2={92} style={ink(1, "text-muted")} />
      <T x={222} y={44} a="start">{tr("Resolution")}</T>
      <line x1={226} y1={47} x2={206} y2={52} style={ink(1, "text-muted")} />
      <T x={4} y={146} a="start" m>{tr("Not used")}</T>
      <T x={336} y={146} a="end" m>{tr("Not used")}</T>
    </Box>
  );
}

// #4516 — Lithology groups: one hole's logged codes, the two groups they go into, the same hole as two modelled units with one contact
function LithoGroups() {
  const codes = [["CAS", "#9aa3ad", 12], ["OVB", "#c9b28a", 18], ["AND", UNIT[1], 26], ["BAS", "#4f7d4a", 20], ["AND", UNIT[1], 26]];
  const chip = (x, y, code, c) => <g key={`${x}${y}`}><rect x={x} y={y} width={36} height={14} rx={7} style={{ fill: c, stroke: "var(--fig-context)" }} /><text x={x + 18} y={y + 10} textAnchor="middle" style={txt("xs")}>{code}</text></g>;
  const arrow = (x, y) => <g><line x1={x} y1={y} x2={x + 16} y2={y} style={ink(1.4, "text-muted")} /><path d={`M${x + 16} ${y - 4} L${x + 22} ${y} L${x + 16} ${y + 4} Z`} style={{ fill: "var(--fig-context)" }} /></g>;
  return (
    <Box h={150}>
      {log(40, 14, codes)}
      {arrow(84, 64)}
      <rect x={105} y={18} width={92} height={40} rx={6} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} />
      <T x={151} y={30} w={600}>{tr("Cover")}</T>{chip(110, 38, "CAS", "#9aa3ad")}{chip(156, 38, "OVB", "#c9b28a")}
      <rect x={105} y={66} width={92} height={40} rx={6} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} />
      <T x={151} y={78} w={600}>{tr("Volcanics")}</T>{chip(110, 86, "AND", UNIT[1])}{chip(156, 86, "BAS", "#4f7d4a")}
      {arrow(198, 64)}
      <rect x={236} y={14} width={14} height={30} style={{ fill: "#c9b28a", stroke: "var(--fig-context)" }} />
      <rect x={236} y={44} width={14} height={72} style={{ fill: UNIT[1], stroke: "var(--fig-context)" }} />
      {dot(243, 44, "var(--fig-ink)", 3.2)}
      <T x={47} y={134} s="sm">{tr("Logged codes")}</T>
      <T x={151} y={134} s="sm">{tr("Groups")}</T>
      <T x={243} y={134} s="sm">{tr("Modelled units")}</T>
    </Box>
  );
}

// #4518 — Modelling codes: two holes as logged, auto-numbered (hole B misses a flow, so its lower DAC is numbered wrongly), then connected
function AutoNumber() {
  const A = [["DAC", 0, 14], ["TUF", 3, 10], ["DAC", 0, 14], ["TUF", 3, 10], ["DAC", 0, 14]];
  const B = [["DAC", 0, 14], ["TUF", 3, 22], ["DAC", 0, 14]];
  const panel = (x0, title, an, bLast, flag, link) => (
    <g key={x0}>
      {log(x0 + 32, 14, A.map(([c, k, l], i) => [an[i] || c, k, l]), 12, true, "left")}
      {log(x0 + 62, 26, B.map(([c, k, l], i) => [i === 2 ? bLast : (i === 0 ? an[0] || c : c), k, l, i === 2 && flag]), 12, true, "right")}
      {link && <line x1={x0 + 44} y1={69} x2={x0 + 62} y2={69} style={ink(2, "info")} />}
      <T x={x0 + 54} y={110} s="sm">{title}</T>
    </g>
  );
  return (
    <Box h={158} w={360}>
      {panel(0, tr("Logged"), [], "DAC", false, false)}
      {panel(120, tr("Auto-numbered"), ["DAC1", "", "DAC2", "", "DAC3"], "DAC2", true, false)}
      {panel(240, tr("Connected"), ["DAC1", "", "DAC2", "", "DAC3"], "DAC3", false, true)}
      <rect x={138} y={138} width={12} height={10} style={{ fill: UNIT[0], stroke: "var(--color-danger-solid)", strokeWidth: WEIGHT.boundary, vectorEffect: "non-scaling-stroke" }} /><T x={156} y={147} a="start" m>{tr("Missing flow")}</T>
    </Box>
  );
}

// #4520 — Implicit surface: in section, the unit's top contact taken where it starts below a younger unit; a hole collared in it has no top;
// the surface is firm between the contacts and only extended past them
function ImplicitTop() {
  const H = [[30, 44], [80, 52], [130, 60], [180, 68]];
  const ground = "M4 20 L200 24 L222 88 L296 94";
  const g = (x) => (x <= 200 ? 20 + (x - 4) * 4 / 196 : x <= 222 ? 24 + (x - 200) * 64 / 22 : 88 + (x - 222) * 6 / 74);
  return (
    <Box h={150}>
      <path d={ground} style={ink(1.2, "text-muted")} />
      {H.map(([x, c]) => (<g key={x}>
        <rect x={x - 3} y={g(x)} width={6} height={c - g(x)} style={{ fill: UNIT[0] }} />
        <rect x={x - 3} y={c} width={6} height={124 - c} style={{ fill: UNIT[1] }} />
        {dot(x, c, "var(--fig-ink)", 3)}
      </g>))}
      <rect x={237} y={g(240)} width={6} height={124 - g(240)} style={{ fill: UNIT[1] }} />
      <path d="M30 44 L80 52 L130 60 L180 68" style={ink(2, "accent")} />
      <path d="M4 40 L30 44 M180 68 L214 73" style={{ ...ink(2, "accent"), strokeDasharray: "4 3" }} />
      <T x={4} y={12} a="start">{tr("Top contact")}</T>
      <line x1={40} y1={15} x2={78} y2={49} style={ink(1, "text-muted")} />
      <T x={105} y={80} h>{tr("Between holes")}</T>
      <T x={226} y={58} a="start">{tr("Extended")}</T>
      <T x={292} y={140} a="end" m>{tr("No top here")}</T>
      <rect x={8} y={132} width={10} height={10} style={{ fill: UNIT[0] }} /><T x={22} y={141} a="start" m>{tr("Younger unit")}</T>
      <rect x={100} y={132} width={10} height={10} style={{ fill: UNIT[1] }} /><T x={114} y={141} a="start" m>{tr("Modelled unit")}</T>
    </Box>
  );
}

// #4390 — Stratigraphic stack: the same four holes modelled with Erode (the middle unit pinches out) and Conformable (it is kept everywhere)
function ErodeConformable() {
  const holesAt = [20, 55, 95, 130];
  const panel = (x0, title, erode) => {
    const ab = [[x0 + 4, 40], [x0 + 146, 50]];
    const yAB = (x) => 40 + (x - x0 - 4) * 10 / 142;
    const bc = erode ? `M${x0 + 4} 72 L${x0 + 80} ${yAB(x0 + 80)} L${x0 + 146} 50` : `M${x0 + 4} 64 L${x0 + 146} 58`;
    const B = erode ? `M${x0 + 4} 40 L${x0 + 80} ${yAB(x0 + 80)} L${x0 + 4} 72 Z` : `M${x0 + 4} 40 L${x0 + 146} 50 L${x0 + 146} 58 L${x0 + 4} 64 Z`;
    return (<g key={x0}>
      <rect x={x0 + 4} y={14} width={142} height={96} style={{ fill: UNIT[1] }} opacity={0.5} />
      <path d={`M${x0 + 4} 14 L${x0 + 146} 14 L${ab[1][0]} ${ab[1][1]} L${ab[0][0]} ${ab[0][1]} Z`} style={{ fill: UNIT[0] }} opacity={0.6} />
      <path d={B} style={{ fill: UNIT[3] }} opacity={0.85} />
      <path d={`M${ab[0][0]} ${ab[0][1]} L${ab[1][0]} ${ab[1][1]}`} style={ink(1.2)} />
      <path d={bc} style={ink(1.2)} />
      {holesAt.map((dx) => hole(x0 + dx, 14, 110, `${x0}h${dx}`, "text"))}
      <T x={x0 + 75} y={126} s="sm" w={600}>{title}</T>
    </g>);
  };
  return (
    <Box h={160} w={320}>
      {panel(0, tr("Erode"), true)}
      {panel(166, tr("Conformable"), false)}
      <T x={84} y={146}>{tr("Pinch-out")}</T>
      <line x1={84} y1={137} x2={80} y2={50} style={ink(1, "text-muted")} />
      <T x={316} y={146} a="end">{tr("Modelled, not logged")}</T>
      <line x1={296} y1={137} x2={296} y2={54} style={ink(1, "text-muted")} />
    </Box>
  );
}

// #4523 — Explicit surface: the surface passes through every pick and the section line, a wrong pick too; past the inputs it is extended
function ExplicitPicks() {
  const picks = [[90, 74], [200, 64], [110, 102], [170, 98], [226, 94]];
  return (
    <Box w={392} h={170}>
      <path d="M28 54 L252 40 L288 120 L58 134 Z" style={{ fill: UNIT[1], stroke: "var(--fig-context)" }} opacity={0.75} />
      <path d="M62 66 L226 54 L254 108 L90 120 Z" style={{ fill: UNIT[1] }} opacity={0.35} />
      <path d="M62 66 L226 54 L254 108 L90 120 Z" style={{ fill: "var(--fig-surface)" }} opacity={0.55} />
      <path d="M128 72 Q150 46 172 68" style={ink(1.6, "accent")} />
      <path d="M100 22 L180 16 L180 100 L100 106 Z" style={{ ...ink(1, "info"), strokeDasharray: "4 3" }} />
      <path d="M100 86 L180 80" style={ink(2.4, "info")} />
      {picks.map(([x, y]) => <g key={x}>{hole(x, 30, y, `p${x}`, "text")}{dot(x, y, "var(--fig-ink)", 3)}</g>)}
      {hole(150, 30, 54, "p150", "text")}{dot(150, 54, "var(--color-danger-solid)", 3.4)}
      <T x={60} y={20} a="start">{tr("Pick")}</T>
      <line x1={70} y1={23} x2={88} y2={70} style={ink(1, "text-muted")} />
      <T x={186} y={18} a="start">{tr("Wrong pick, kept")}</T>
      <line x1={190} y1={22} x2={154} y2={51} style={ink(1, "text-muted")} />
      <T x={96} y={158} a="start">{tr("Section line")}</T>
      <line x1={118} y1={148} x2={128} y2={84} style={ink(1, "text-muted")} />
      <T x={292} y={150} a="end" m>{tr("Extended")}</T>
      <line x1={270} y1={142} x2={262} y2={122} style={ink(1, "text-muted")} />
    </Box>
  );
}

// #4539 — Model from map: mapped contacts and dips on the ground, extended down below it; the model is the surface data, nothing observed below
function MapBlock() {
  const top = [["M20 50 L80 50 L150 14 L90 14 Z", 1], ["M80 50 L140 50 L210 14 L150 14 Z", 3], ["M140 50 L200 50 L270 14 L210 14 Z", 0]];
  const dip = (x, y) => <g key={`d${x}`}><path d={`M${x - 10} ${y + 5} L${x + 10} ${y - 5}`} style={ink(1.8)} /><path d={`M${x} ${y} L${x + 7} ${y}`} style={ink(1.8)} /></g>;
  return (
    <Box h={180} w={384}>
      {top.map(([d, c]) => <path key={d} d={d} style={{ fill: UNIT[c], stroke: "var(--fig-context)" }} opacity={0.8} />)}
      <path d="M80 50 L150 14 M140 50 L210 14" style={ink(1.8)} />
      <path d="M20 50 L200 50 L200 150 L20 150 Z M200 50 L270 14 L270 114 L200 150" style={ink(1, "text-muted")} />
      <path d="M80 50 L115 150 M140 50 L175 150" style={{ ...ink(1.6, "text"), strokeDasharray: "5 4" }} />
      {dip(60, 38)}{dip(118, 32)}
      <T x={288} y={104} a="start">{tr("Mapped contact")}</T>
      <line x1={284} y1={98} x2={178} y2={33} style={ink(1, "text-muted")} />
      <T x={14} y={14} a="start">{tr("Dip")}</T>
      <line x1={38} y1={19} x2={52} y2={41} style={ink(1, "text-muted")} />
      <T x={26} y={170} a="start" h>{tr("Extended down")}</T>
      <line x1={70} y1={158} x2={99} y2={106} style={ink(1, "text-muted")} />
      {[0, 3, 1].map((c, i) => <rect key={c} x={284} y={20 + i * 16} width={12} height={12} style={{ fill: UNIT[c], stroke: "var(--fig-context)" }} />)}
      <T x={300} y={30} a="start" m>{tr("Youngest")}</T>
      <T x={300} y={62} a="start" m>{tr("Oldest")}</T>
    </Box>
  );
}

// #4525 — Structural modelling: one cluster of poles makes one surface; a scatter makes none
function StereoCluster() {
  const pts1 = [[6, 10], [10, 14], [4, 16], [12, 8], [8, 12], [2, 11], [9, 18]];
  const pts2 = [[-20, -12], [14, -18], [22, 6], [-8, 20], [-24, 10], [4, -4], [18, 18], [-14, -2], [0, 24]];
  const net = (cx, pts) => <g><circle cx={cx} cy={46} r={30} style={ink(1.2, "text-muted")} />{pts.map(([dx, dy], i) => dot(cx + dx, 46 + dy, "var(--color-info)", 2.4, `${cx}-${i}`))}</g>;
  const sec = (x0, ticks, ok) => (<g>
    {[0, 16, 32, 48].map((dx) => hole(x0 + dx, 16, 82, `${x0}s${dx}`))}
    {ticks.map(([dx, y, a], i) => { const r = (a * Math.PI) / 180; return <line key={i} x1={x0 + dx - 7 * Math.cos(r)} y1={y - 7 * Math.sin(r)} x2={x0 + dx + 7 * Math.cos(r)} y2={y + 7 * Math.sin(r)} style={ink(2.2)} />; })}
    {ok ? <path d={`M${x0 - 8} 30 L${x0 + 56} 66`} style={{ ...ink(1.6, "accent"), strokeDasharray: "4 3" }} />
      : <path d={`M${x0 - 4} 34 L${x0 + 52} 70 M${x0 - 4} 70 L${x0 + 52} 34`} style={ink(1.6, "danger-solid")} />}
  </g>);
  const arrow = (x) => <path d={`M${x} 46 L${x + 16} 46 M${x + 11} 42 L${x + 16} 46 L${x + 11} 50`} style={ink(1.4, "text-muted")} />;
  return (
    <Box h={124} w={350}>
      <g transform="translate(10 0)">
      {net(36, pts1)}{arrow(72)}{sec(100, [[0, 37, 29], [16, 46, 29], [32, 55, 29], [48, 64, 29]], true)}
      {net(198, pts2)}{arrow(234)}{sec(262, [[0, 40, -40], [16, 60, 70], [32, 36, 10], [48, 58, -15]], false)}
      <T x={36} y={98}>{tr("One cluster")}</T><T x={124} y={98}>{tr("One surface")}</T>
      <T x={198} y={98}>{tr("Scatter")}</T><T x={286} y={98}>{tr("No surface")}</T>
      </g>
    </Box>
  );
}

// #4526 — Faults: the three extents of one fault in section, with the same four evidence points
function FaultExtents() {
  const y = (x0, x) => 20 + (x - x0) * 0.9;
  const ev = (x0) => [36, 46, 56, 66].map((dx) => dot(x0 + dx, y(x0, x0 + dx), "var(--fig-ink)", 2.6, `${x0}e${dx}`));
  const panel = (x0, title, body) => (<g key={x0}>
    <rect x={x0 + 4} y={14} width={96} height={86} style={ink(1, "text-muted")} />
    {body}{ev(x0)}
    <T x={x0 + 52} y={116} s="xs" w={600}>{title}</T>
  </g>);
  return (
    <Box h={150} w={330}>
      {panel(0, tr("Through the box"), <g>
        <path d={`M${10} ${y(0, 10)} L${94} ${y(0, 94)}`} style={{ ...ink(2, "danger-solid"), strokeDasharray: "3 3" }} />
        <path d={`M${30} ${y(0, 30)} L${72} ${y(0, 72)}`} style={ink(2.4, "danger-solid")} />
      </g>)}
      {panel(110, tr("Finite"), <g>
        <path d={`M${140} ${y(110, 140)} L${182} ${y(110, 182)}`} style={ink(2.4, "danger-solid")} />
        <path d={`M${128} ${y(110, 128)} L${140} ${y(110, 140)} M${182} ${y(110, 182)} L${194} ${y(110, 194)}`} style={ink(2.4, "danger-solid")} opacity={0.45} />
      </g>)}
      {panel(220, tr("Until another fault"), <g>
        <path d={`M${306} 14 L${290} 100`} style={ink(2, "text")} />
        <path d={`M${240} ${y(220, 240)} L${293} ${y(220, 293)}`} style={ink(2.4, "danger-solid")} />
      </g>)}
      <T x={14} y={140} a="start" m>{tr("Extrapolated")}</T>
      <line x1={30} y1={132} x2={18} y2={30} style={ink(1, "text-muted")} />
      <T x={196} y={140} a="end" m>{tr("Margin")}</T>
      <line x1={190} y1={132} x2={190} y2={94} style={ink(1, "text-muted")} />
    </Box>
  );
}

// #4528 — Vein / dyke: in section, the vein intervals' upper and lower ends make the hangingwall and footwall, the midplane between; past the
// last hole the solid runs on, as thick, over the search distance (it was drawn tapering, which the tool does not do: #5585)
function VeinWalls() {
  const hw = (x) => 40 + 0.3 * (x - 20), th = (x) => 18 - 0.03 * (x - 20), fw = (x) => hw(x) + th(x);
  const cut = (x0, f) => { let x = x0; for (let i = 0; i < 30; i++) x = x0 - 0.3 * (f(x) - 8); return [x, f(x)]; }; // where an inclined hole meets a wall
  const holes = [70, 130, 190];
  const band = [];
  for (let x = 20; x <= 210; x += 10) band.push([x, hw(x)]);
  const back = []; for (let x = 210; x >= 20; x -= 10) back.push([x, fw(x)]);
  const P = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  return (
    <Box w={400} h={160}>
      <g transform="translate(96 0)">
      <path d={`M210 ${hw(210)} L270 ${hw(270)} L270 ${fw(270)} L210 ${fw(210)} Z`} style={{ fill: UNIT[4] }} opacity={0.18} />
      <path d={`${P(band)} ${P(back).replace("M", "L")} Z`} style={{ fill: UNIT[4] }} opacity={0.5} />
      <path d={P(band)} style={ink(1.6)} /><path d={P(back.slice().reverse())} style={ink(1.6)} />
      <path d={P(band.map(([x]) => [x, hw(x) + th(x) / 2]))} style={{ ...ink(1.2, "text"), strokeDasharray: "4 3" }} />
      <path d={`M210 ${hw(210)} L270 ${hw(270)} L270 ${fw(270)} L210 ${fw(210)}`} style={{ ...ink(1, "text-muted"), strokeDasharray: "3 3" }} />
      {holes.map((x0) => { const [xa, ya] = cut(x0, hw), [xb, yb] = cut(x0, fw), xe = x0 - 0.3 * (140 - 8); return (<g key={x0}>
        <line x1={x0} y1={8} x2={xe} y2={140} style={{ stroke: "var(--fig-context)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />
        <line x1={xa} y1={ya} x2={xb} y2={yb} style={{ stroke: UNIT[4] }} strokeWidth={SW.focus} vectorEffect="non-scaling-stroke" />
        {dot(xa, ya, "var(--fig-ink)", 2.6, `a${x0}`)}{dot(xb, yb, "var(--fig-ink)", 2.6, `b${x0}`)}
      </g>); })}
            <T x={236} y={70} a="start">{tr("Midplane")}</T>
      <line x1={234} y1={68} x2={206} y2={hw(206) + th(206) / 2} style={ink(1, "text-muted")} />
      <T x={150} y={128} h>{tr("Solid")}</T>
      <line x1={150} y1={120} x2={160} y2={hw(160) + th(160) - 3} style={ink(1, "text-muted")} />
      <T x={296} y={140} a="end" m>{tr("Search")}</T>
      <line x1={280} y1={131} x2={256} y2={hw(256) + 8} style={ink(1, "text-muted")} />
      </g>
      <T x={4} y={44} a="start">{tr("Hangingwall")}</T>
      <T x={4} y={76} a="start">{tr("Footwall")}</T>
    </Box>
  );
}

// #4531 — Alteration: altered, unaltered and not-logged intervals; the halo closes half-way to unaltered rock, and balloons where nothing
// unaltered is logged
function AlterationHalo() {
  const iv = (x, a, b, kind, k) => kind === "alt" ? <rect key={k} x={x - 4} y={a} width={8} height={b - a} style={{ fill: UNIT[4] }} />
    : kind === "un" ? <rect key={k} x={x - 4} y={a} width={8} height={b - a} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} />
      : <line key={k} x1={x} y1={a} x2={x} y2={b} style={{ stroke: "var(--fig-context)", strokeDasharray: "2 3" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />;
  const H = [[40, [[14, 40, "un"], [40, 110, "un"]]], [95, [[14, 34, "un"], [34, 76, "alt"], [76, 110, "un"]]], [150, [[14, 40, "un"], [40, 88, "alt"], [88, 110, "un"]]], [205, [[14, 60, "un"], [60, 110, "un"]]], [262, [[14, 44, "gap"], [44, 70, "alt"], [70, 110, "gap"]]]];
  return (
    <Box h={156}>
      <path d="M66 54 C 70 26, 130 24, 176 44 C 186 62, 178 98, 150 100 C 120 104, 74 92, 66 54 Z" style={{ ...ink(1.8, "accent") }} />
      <circle cx={262} cy={57} r={34} style={{ ...ink(1.6, "accent"), strokeDasharray: "4 3" }} />
      {H.map(([x, ivs]) => <g key={x}>{ivs.map(([a, b, k], i) => iv(x, a, b, k, `${x}-${i}`))}</g>)}
      <T x={298} y={112} a="end" m>{tr("Nothing to stop it")}</T>
      <rect x={8} y={132} width={8} height={10} style={{ fill: UNIT[4] }} /><T x={20} y={141} a="start" m>{tr("Altered")}</T>
      <rect x={82} y={132} width={8} height={10} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} /><T x={94} y={141} a="start" m>{tr("Unaltered")}</T>
      <line x1={172} y1={132} x2={172} y2={142} style={{ stroke: "var(--fig-context)", strokeDasharray: "2 3" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" /><T x={178} y={141} a="start" m>{tr("Not logged")}</T>
    </Box>
  );
}

// #4596 — geoML: the body's P90 / P50 / P10 outlines, close near the holes and apart between them; a held-back hole scores the model
function GeomlBand() {
  const holes = [40, 100, 160, 220, 270];
  const body = (k) => `M${40 - 6 * k} 60 C 60 ${48 - 2 * k}, 80 ${40 - 10 * k}, 100 ${52 - 2 * k} C 120 ${40 - 12 * k}, 140 ${44 - 12 * k}, 160 ${54 - 2 * k} C 180 ${44 - 12 * k}, 210 ${46 - 4 * k}, 222 ${58} C ${226 + 4 * k} ${70 + 4 * k}, 200 ${80 + 12 * k}, 160 ${70 + 2 * k} C 140 ${82 + 12 * k}, 120 ${80 + 12 * k}, 100 ${70 + 2 * k} C 80 ${82 + 10 * k}, 50 ${76 + 4 * k}, ${40 - 6 * k} 60 Z`;
  return (
    <Box h={150}>
      {[2, 1, 0].map((k) => <path key={k} d={body(k)} style={{ fill: UNIT[2], stroke: UNIT[2], strokeWidth: WEIGHT.context, vectorEffect: "non-scaling-stroke" }} fillOpacity={0.12 + (2 - k) * 0.12} />)}
      {holes.map((x) => <line key={x} x1={x} y1={10} x2={x} y2={112} style={{ stroke: "var(--fig-context)", strokeDasharray: x === 220 ? "4 3" : undefined }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />)}
      <rect x={218} y={48} width={4} height={18} style={{ fill: "var(--fig-ink)" }} /><rect x={218} y={90} width={4} height={12} style={{ fill: "var(--fig-ink)" }} />
      <path d="M228 58 L232 63 L240 52" style={ink(2.2, "accent")} />
      <path d="M229 91 L239 101 M239 91 L229 101" style={ink(2.2, "danger-solid")} />
      <T x={220} y={124}>{tr("Held back")}</T>
      <T x={130} y={20} h>{tr("Less sure")}</T>
      <line x1={130} y1={24} x2={130} y2={44} style={ink(1, "text-muted")} />
      <T x={8} y={140} a="start" m>{tr("P10 · P50 · P90")}</T>
    </Box>
  );
}

// #4398 — Grade estimation: in plan, which blocks a search radius estimates from two holes or more, from one hole, or not at all
function EstimationSearch() {
  const C = 20, R = 46, holes = [[64, 46], [86, 34], [80, 70], [178, 104]];
  const cells = [];
  for (let r = 0; r < 6; r++) for (let c = 0; c < 9; c++) {
    const x = 12 + c * C, y = 10 + r * C, cx = x + C / 2, cy = y + C / 2;
    const n = holes.filter(([hx, hy]) => Math.hypot(hx - cx, hy - cy) <= R).length;
    cells.push(<rect key={`${r}-${c}`} x={x} y={y} width={C} height={C} style={{ fill: n >= 2 ? UNIT[0] : n === 1 ? UNIT[0] : "var(--fig-surface)", stroke: "var(--fig-context)" }} fillOpacity={n >= 2 ? 0.9 : n === 1 ? 0.3 : 1} />);
  }
  return (
    <Box h={150} w={330}>
      {cells}
      {holes.map(([x, y]) => dot(x, y, "var(--fig-ink)", 3.2))}
      <circle cx={62} cy={60} r={R} style={{ ...ink(1.4, "info"), strokeDasharray: "4 3" }} />
      {dot(62, 60, "var(--color-info)", 2)}
      <line x1={62} y1={60} x2={62 - R * 0.7} y2={60 + R * 0.7} style={ink(1.2, "info")} />
      <T x={12} y={144} a="start" h>{tr("Search radius")}</T>
      <rect x={202} y={20} width={14} height={14} style={{ fill: UNIT[0], stroke: "var(--fig-context)" }} fillOpacity={0.9} /><T x={221} y={31} a="start" m>{tr("Two holes or more")}</T>
      <rect x={202} y={42} width={14} height={14} style={{ fill: UNIT[0], stroke: "var(--fig-context)" }} fillOpacity={0.3} /><T x={221} y={53} a="start" m>{tr("One hole")}</T>
      <rect x={202} y={64} width={14} height={14} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} /><T x={221} y={75} a="start" m>{tr("Not estimated")}</T>
      {dot(209, 94, "var(--fig-ink)", 3.2)}<T x={221} y={98} a="start" m>{tr("Drillhole")}</T>
    </Box>
  );
}

// #4534 — Grade × thickness: Plan for a flat body (a circle per hole sized by GT), Long section for a steep one (pierce points on a vertical plane)
function GtPlanLong() {
  const plan = [[34, 74, 8], [62, 66, 11], [92, 80, 6], [50, 100, 9], [84, 108, 0], [118, 96, 0], [30, 120, 5]];
  return (
    <Box h={170} w={330}>
      <rect x={14} y={14} width={124} height={10} style={{ fill: UNIT[0] }} opacity={0.7} />
      {[30, 60, 90, 120].map((x) => hole(x, 6, 36, `pv${x}`))}
      <rect x={14} y={50} width={124} height={84} style={ink(1, "border")} />
      <path d="M22 86 C 30 58, 82 52, 100 74 C 110 92, 70 116, 40 112 C 26 108, 18 98, 22 86 Z" style={{ ...ink(1.4, "accent"), strokeDasharray: "4 3" }} />
      {plan.map(([x, y, r]) => r ? <circle key={`${x}${y}`} cx={x} cy={y} r={r} style={{ fill: UNIT[2] }} opacity={0.75} /> : <circle key={`${x}${y}`} cx={x} cy={y} r={5} style={ink(1.4, "text")} />)}
      <T x={76} y={152} s="sm" w={600}>{tr("Plan")}</T>
      <T x={146} y={128} a="start" m>{tr("No intercept")}</T>
      <line x1={144} y1={124} x2={123} y2={99} style={ink(1, "text-muted")} />
      <T x={146} y={60} a="start" m>{tr("GT cut-off")}</T>
      <line x1={144} y1={57} x2={100} y2={70} style={ink(1, "text-muted")} />
      <path d="M214 14 L230 14 L250 124 L234 124 Z" style={{ fill: UNIT[2] }} opacity={0.55} />
      {[[196, 60], [204, 84], [214, 104]].map(([x, y], i) => <line key={i} x1={x - 20} y1={y - 50} x2={x + 46} y2={y + 14} style={{ stroke: "var(--fig-context)" }} strokeWidth={SW.context} vectorEffect="non-scaling-stroke" />)}
      <rect x={258} y={14} width={64} height={110} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} />
      <path d="M266 50 C 280 36, 306 40, 314 60 C 318 84, 290 96, 272 84 C 262 76, 262 60, 266 50 Z" style={{ ...ink(1.4, "accent"), strokeDasharray: "4 3" }} />
      {[[276, 56], [296, 66], [286, 82], [306, 100]].map(([x, y]) => dot(x, y, "var(--fig-ink)", 3))}
      <T x={262} y={152} s="sm" w={600}>{tr("Long section")}</T>
      <T x={322} y={140} a="end" m>{tr("Pierce point")}</T>
      <line x1={306} y1={132} x2={306} y2={104} style={ink(1, "text-muted")} />
    </Box>
  );
}

// #4542 — Block calculator: two block models and a formula make a third; a block missing an input is left out, not zeroed
function BlockCalc() {
  const grid = (x0, title, gaps, out) => {
    const cells = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      const g = gaps.includes(`${r}${c}`);
      cells.push(<rect key={`${r}${c}`} x={x0 + c * 16} y={20 + r * 16} width={16} height={16} style={{ fill: g ? "var(--fig-surface)" : UNIT[out ? 2 : title === "Zn" ? 1 : 3], stroke: g && out ? "var(--color-danger-solid)" : "var(--fig-context)", strokeWidth: WEIGHT[g && out ? "boundary" : "context"], vectorEffect: "non-scaling-stroke" }} opacity={g ? 1 : 0.8} />);
    }
    return <g key={x0}>{cells}<T x={x0 + 32} y={14} s="sm" w={600}>{title}</T></g>;
  };
  return (
    <Box h={130} w={330}>
      {grid(14, "Zn", [], false)}<T x={96} y={50} s="lg">+</T>
      {grid(114, "Pb", ["11", "22"], false)}<T x={196} y={50} s="lg">=</T>
      {grid(214, "ZnEq", ["11", "22"], true)}
      <T x={322} y={88} a="end" m>{tr("Left out")}</T>
      <line x1={300} y1={80} x2={278} y2={64} style={ink(1, "text-muted")} />
      <text x={165} y={108} textAnchor="middle" style={{ ...txt("sm"), fontFamily: "monospace" }}>Zn + k * Pb</text>
      <T x={165} y={124} m>{tr("Formula")}</T>
      <T x={240} y={124} a="start" m>{tr("k: your factor")}</T>
    </Box>
  );
}

// #6117 — Newer holes: the model's blocks along a newer hole, and the two means of each bench beside each other
function NewerHoles() {
  const rows = [[3, 78, 60], [2, 52, 50], [1, 30, 38]];
  return (
    <Box h={130} w={330}>
      {rows.map(([g, hole, model], r) => <g key={r}>
        {[0, 1, 2, 3, 4].map((c) => <rect key={c} x={14 + c * 24} y={14 + r * 30} width={24} height={30} style={{ fill: UNIT[c === 2 ? g : Math.max(0, g - 1)], stroke: "var(--fig-context)", strokeWidth: 0.6 }} />)}
        <circle cx={190 + hole} cy={29 + r * 30} r={4} style={{ fill: "var(--color-text-secondary)" }} /><rect x={186 + model} y={25 + r * 30} width={8} height={8} style={{ fill: "var(--color-danger-solid)" }} />
        <line x1={186} x2={316} y1={44 + r * 30} y2={44 + r * 30} style={ink(0.6, "border-light")} />
      </g>)}
      <line x1={74} y1={6} x2={74} y2={104} style={ink(2.4, "text")} /><line x1={186} y1={14} x2={186} y2={104} style={ink(1, "text-muted")} />
      <circle cx={150} cy={118} r={4} style={{ fill: "var(--color-text-secondary)" }} /><T x={158} y={122} a="start" m>{tr("Newer holes")}</T>
      <rect x={250} y={114} width={8} height={8} style={{ fill: "var(--color-danger-solid)" }} /><T x={262} y={122} a="start" m>{tr("Model")}</T>
    </Box>
  );
}

// #4544 — Unsampled metres: one hole read three ways; as logged, barren, not known (the neighbours' grade carried in) and from a log
function UnsampledThree() {
  const col = (x0, title, mode) => {
    const bar = (y, h, w, k, extra) => <rect key={k} x={x0 + 18} y={y} width={w} height={h} style={{ fill: UNIT[0] }} {...extra} />;
    return (<g key={x0}>
      <rect x={x0} y={14} width={10} height={96} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} />
      <rect x={x0} y={24} width={10} height={20} style={{ fill: UNIT[2] }} /><rect x={x0} y={80} width={10} height={20} style={{ fill: UNIT[2] }} />
      {mode === "logged" && <path d={`M${x0} 50 L${x0 + 10} 60 M${x0} 60 L${x0 + 10} 70 M${x0} 66 L${x0 + 6} 74`} style={ink(1, "text-muted")} />}
      {bar(24, 20, 40, "a")}{bar(80, 20, 36, "b")}
      {mode === "barren" && bar(44, 36, 3, "c")}
      {mode === "unknown" && <rect x={x0 + 18} y={44} width={38} height={36} style={{ ...ink(1.4, "danger-solid"), strokeDasharray: "3 2" }} />}
      {mode === "log" && <path d={`M${x0 + 18} 46 C ${x0 + 30} 52, ${x0 + 22} 64, ${x0 + 34} 70 S ${x0 + 24} 78, ${x0 + 28} 80`} style={{ ...ink(1.6, "accent"), strokeDasharray: "2 2" }} />}
      <T x={x0 + 28} y={126} s="xs" w={600}>{title}</T>
    </g>);
  };
  return (
    <Box h={150} w={330}>
      {col(8, tr("As logged"), "logged")}{col(88, tr("Barren"), "barren")}{col(168, tr("Not known"), "unknown")}{col(248, tr("From a log"), "log")}
      <T x={12} y={144} a="start" m>{tr("Not assayed")}</T>
      <T x={232} y={144} a="end" m>{tr("Grade carried in")}</T>
      <line x1={222} y1={136} x2={214} y2={80} style={ink(1, "text-muted")} />
    </Box>
  );
}

// #4506 — Variogram: how different two samples are against the distance between them; it levels off at the range, the distance to carry into a
// search radius; the nugget is the difference at no distance
function VariogramCurve() {
  const pts = [[30, 92], [52, 78], [74, 64], [96, 52], [118, 46], [140, 40], [162, 38], [184, 39], [206, 37], [228, 38]];
  return (
    <Box h={150}>
      <path d="M24 16 L24 112 L270 112" style={ink(1.2, "text-muted")} />
      <path d="M24 98 C 60 70, 110 44, 150 39 L262 38" style={ink(2, "accent")} />
      {pts.map(([x, y]) => dot(x, y, "var(--color-info)", 2.6))}
      <path d="M150 38 L150 112" style={{ ...ink(1.2, "text"), strokeDasharray: "4 3" }} />
      <path d="M24 38 L262 38" style={{ ...ink(1, "text-muted"), strokeDasharray: "2 3" }} />
      <T x={150} y={126}>{tr("Range")}</T>
      <T x={266} y={32} a="end" m>{tr("Sill")}</T>
      <T x={30} y={104} a="start" m>{tr("Nugget")}</T>
      <T x={270} y={142} a="end" m>{tr("Distance between samples")}</T>
      <T x={30} y={12} a="start" m>{tr("Difference")}</T>
    </Box>
  );
}

export const MODELLING_DIAGRAMS = { WhichModel, ModelArea, LithoGroups, AutoNumber, ImplicitTop, ErodeConformable, ExplicitPicks, MapBlock,
  StereoCluster, FaultExtents, VeinWalls, AlterationHalo, GeomlBand, EstimationSearch, GtPlanLong, BlockCalc, NewerHoles, UnsampledThree, VariogramCurve };
