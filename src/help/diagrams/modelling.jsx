// TASKS.csv #4384-#4599 (the user manual review of 3D Modelling, Matt 2026-12-11: "less text and more diagrams and figures") — one drawn figure per
// modelling tool, of that tool's own idea, in the style of ./index.jsx: SVG in a dir="ltr" box (never mirrored), the page's CSS variables, the
// unit colours of the other Help diagrams, labels tr() keys of three words or fewer. Codes such as DAC or AND are made-up log codes, not translated.
// Loaded with the Help pane, never at startup; listed in DIAGRAMS (./index.jsx).
import React from "react";
import { t as tr } from "../../lib/i18n.js";

export const UNIT = ["#d9b44a", "#7aa95c", "#c0504d", "#8fa7c9", "#b48ac4"]; // the unit colours of index.jsx's BuildModel / SurfaceShellBlock
export const ltr = { direction: "ltr" };
export const txt = (size = "xs") => ({ fontSize: `var(--font-size-${size})`, fill: "var(--color-text)" });
export const mut = (size = "xs") => ({ fontSize: `var(--font-size-${size})`, fill: "var(--color-text-muted)" });
export const ink = (w = 1.4, c = "text") => ({ fill: "none", stroke: `var(--color-${c})`, strokeWidth: w });
export const Box = ({ h = 160, w = 300, children }) => <div dir="ltr" style={ltr}><svg viewBox={`0 0 ${w} ${h}`} width="100%" aria-hidden="true">{children}</svg></div>;
export const T = ({ x, y, children, a = "middle", s = "xs", m = false, w }) => <text x={x} y={y} textAnchor={a} style={m ? mut(s) : txt(s)} fontWeight={w}>{children}</text>;
export const hole = (x, y0, y1, k = x, c = "text-muted") => <line key={`h${k}`} x1={x} y1={y0} x2={x} y2={y1} style={{ stroke: `var(--color-${c})` }} strokeWidth={1.3} />;
export const dot = (x, y, c = "var(--color-text)", r = 2.6, k = `${x}-${y}`) => <circle key={k} cx={x} cy={y} r={r} style={{ fill: c }} />;
// a strip log: [[code, colour index, length]] from y, width w
export const log = (x, y, items, w = 14, labels = true, side = "right") => {
  let at = y;
  return items.map(([code, c, len, flag], i) => {
    const y0 = at; at += len;
    return (<g key={`${x}-${i}`}>
      <rect x={x} y={y0} width={w} height={len} style={{ fill: typeof c === "number" ? UNIT[c] : c, stroke: flag ? "var(--color-danger-solid)" : "var(--color-border)", strokeWidth: flag ? 2 : 1 }} />
      {labels && code ? <text x={side === "left" ? x - 3 : x + w + 3} y={y0 + len / 2 + 3} textAnchor={side === "left" ? "end" : "start"} style={mut("xs")}>{code}</text> : null}
    </g>);
  });
};

// #4511 — which tool makes what: a surface through contacts, a closed volume around intervals, a block model of cells, with the tools of each
function WhichModel() {
  const holes = (x0) => [0, 26, 52].map((dx) => hole(x0 + dx, 10, 82, `${x0}${dx}`));
  const cols = [
    [50, tr("Surface"), [tr("Implicit surface"), tr("Strat. stack"), tr("Explicit surface"), tr("Model from map"), tr("Faults")]],
    [150, tr("Closed volume"), [tr("Vein / dyke"), tr("Alteration"), tr("Grade shell")]],
    [250, tr("Block model"), [tr("Estimation"), tr("Grade-tonnage"), tr("Block calculator")]],
  ];
  const cells = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const hot = (r === 1 && c > 0 && c < 3) || (r === 2 && c === 1);
    cells.push(<rect key={`${r}${c}`} x={218 + c * 16} y={14 + r * 16} width={16} height={16} style={{ fill: hot ? UNIT[2] : r < 1 ? UNIT[0] : UNIT[1], stroke: "var(--color-border)" }} opacity={hot ? 0.9 : 0.55} />);
  }
  return (
    <Box h={196}>
      <g>{holes(24)}{dot(24, 34)}{dot(50, 42)}{dot(76, 52)}<path d="M10 30 C 34 36, 54 42, 90 56" style={ink(2, "accent")} /></g>
      <g>{holes(124)}
        {[[124, 36, 18], [150, 30, 26], [176, 40, 14]].map(([x, y, h]) => <rect key={x} x={x - 3} y={y} width={6} height={h} style={{ fill: UNIT[2] }} />)}
        <ellipse cx={150} cy={44} rx={36} ry={20} style={{ ...ink(1.8, "danger-solid"), strokeDasharray: "4 3" }} />
      </g>
      <g>{cells}</g>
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
  const xs = [22, 64, 108, 152, 196, 272];
  const cells = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) {
    const y = 34 + r * 18, below = y + 9 > 62 + c * 3.2;
    cells.push(<rect key={`${r}${c}`} x={50 + c * 18} y={y} width={18} height={18} style={{ fill: below ? UNIT[1] : UNIT[0], stroke: "var(--color-bg)" }} opacity={0.45} />);
  }
  return (
    <Box h={170}>
      <line x1={6} y1={22} x2={294} y2={22} style={ink(1, "text-muted")} />
      {cells}
      {xs.map((x, i) => hole(x, 22, 130, x, i === 0 || i === 5 ? "border" : "text"))}
      <rect x={46} y={28} width={170} height={100} rx={3} style={{ ...ink(1.4, "info"), strokeDasharray: "5 3" }} />
      <path d="M50 62 C 100 68, 160 80, 212 90" style={ink(2, "accent")} />
      {[60, 78, 96, 114, 132, 150, 168, 186, 204].map((x) => { const y = 62 + ((x - 50) / 162) * 28; return <line key={x} x1={x} y1={y - 3} x2={x} y2={y + 3} style={ink(1, "accent")} />; })}
      <T x={131} y={146} s="sm" w={600}>{tr("Model area")}</T>
      <T x={222} y={112} a="start">{tr("Surface detail")}</T>
      <line x1={226} y1={104} x2={212} y2={92} style={ink(1, "text-muted")} />
      <T x={222} y={44} a="start">{tr("Resolution")}</T>
      <line x1={226} y1={47} x2={206} y2={52} style={ink(1, "text-muted")} />
      <T x={4} y={146} a="start" m>{tr("Not used")}</T>
      <T x={296} y={146} a="end" m>{tr("Not used")}</T>
    </Box>
  );
}

// #4516 — Lithology groups: one hole's logged codes, the two groups they go into, the same hole as two modelled units with one contact
function LithoGroups() {
  const codes = [["CAS", "#9aa3ad", 12], ["OVB", "#c9b28a", 18], ["AND", UNIT[1], 26], ["BAS", "#4f7d4a", 20], ["AND", UNIT[1], 26]];
  const chip = (x, y, code, c) => <g key={`${x}${y}`}><rect x={x} y={y} width={30} height={14} rx={7} style={{ fill: c, stroke: "var(--color-border)" }} /><text x={x + 15} y={y + 10} textAnchor="middle" style={txt("xs")}>{code}</text></g>;
  const arrow = (x, y) => <g><line x1={x} y1={y} x2={x + 16} y2={y} style={ink(1.4, "text-muted")} /><path d={`M${x + 16} ${y - 4} L${x + 22} ${y} L${x + 16} ${y + 4} Z`} style={{ fill: "var(--color-text-muted)" }} /></g>;
  return (
    <Box h={150}>
      {log(40, 14, codes)}
      {arrow(84, 64)}
      <rect x={112} y={18} width={78} height={40} rx={6} style={{ fill: "var(--color-bg-subtle)", stroke: "var(--color-border)" }} />
      <T x={151} y={30} w={600}>{tr("Cover")}</T>{chip(116, 38, "CAS", "#9aa3ad")}{chip(156, 38, "OVB", "#c9b28a")}
      <rect x={112} y={66} width={78} height={40} rx={6} style={{ fill: "var(--color-bg-subtle)", stroke: "var(--color-border)" }} />
      <T x={151} y={78} w={600}>{tr("Volcanics")}</T>{chip(116, 86, "AND", UNIT[1])}{chip(156, 86, "BAS", "#4f7d4a")}
      {arrow(198, 64)}
      <rect x={236} y={14} width={14} height={30} style={{ fill: "#c9b28a", stroke: "var(--color-border)" }} />
      <rect x={236} y={44} width={14} height={72} style={{ fill: UNIT[1], stroke: "var(--color-border)" }} />
      {dot(243, 44, "var(--color-text)", 3.2)}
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
    <Box h={140} w={360}>
      {panel(0, tr("Logged"), [], "DAC", false, false)}
      {panel(120, tr("Auto-numbered"), ["DAC1", "", "DAC2", "", "DAC3"], "DAC2", true, false)}
      {panel(240, tr("Connected"), ["DAC1", "", "DAC2", "", "DAC3"], "DAC3", false, true)}
      <rect x={138} y={120} width={12} height={10} style={{ fill: UNIT[0], stroke: "var(--color-danger-solid)", strokeWidth: 2 }} /><T x={156} y={129} a="start" m>{tr("Missing flow")}</T>
    </Box>
  );
}

export const MODELLING_DIAGRAMS = { WhichModel, ModelArea, LithoGroups, AutoNumber };
