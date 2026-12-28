// TASKS.csv #4611 (manual review 2026-12, 3D Modelling tools that had no Help page: Cover and weathering, Domains, Contact picks) — one drawn figure
// for each, of that tool's own idea, in the style of ./modelling.jsx (its helpers are reused): SVG in a dir="ltr" box (never mirrored), the page's CSS
// variables, labels tr() keys of three words or fewer. Loaded with the Help pane, never at startup; listed in DIAGRAMS (./index.jsx).
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { WEIGHT } from "./figureStyle.js"; // TASKS.csv #5207 — line weights from the figure tokens
import { Box, T, ink, hole, dot, UNIT } from "./modelling.jsx";
import { HeightsFrom } from "./GradeEstimationHeightsFigure.jsx"; // TASKS.csv #5543

// #4611 — Cover and weathering: the ground, the blanket under it, the rock below, and the base of the cover as the surface through the point where each hole leaves it
function CoverBase() {
  const gx = [10, 90, 170, 250, 320], gy = [30, 26, 32, 28, 31], by = [54, 46, 62, 50, 56];
  const at = (xs, ys, x) => { for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]); return ys[ys.length - 1]; };
  const line = (ys) => gx.map((x, i) => `${i ? "L" : "M"}${x} ${ys[i]}`).join(" ");
  const rev = (ys) => gx.map((x, i) => `L${gx[gx.length - 1 - i]} ${ys[ys.length - 1 - i]}`).join(" ");
  const holes = [48, 128, 208, 288];
  return (
    <Box h={124} w={330}>
      <path d={`${line(by)} L320 104 L10 104 Z`} style={{ fill: "var(--fig-surface)", stroke: "none" }} />
      <path d={`${line(gy)} ${rev(by)} Z`} style={{ fill: "var(--color-terrain)", fillOpacity: 0.45, stroke: "none" }} />
      <path d={line(gy)} style={ink(1.8, "text")} />
      <path d={line(by)} style={{ ...ink(1.8, "accent"), strokeDasharray: "5 3" }} />
      {holes.map((x) => hole(x, at(gx, gy, x), 100, `c${x}`))}
      {holes.map((x) => dot(x, at(gx, by, x), "var(--fig-include)", 3.2, `d${x}`))}
      <T x={14} y={20} a="start" m>{tr("Ground")}</T>
      <T x={178} y={47} a="start">{tr("Cover")}</T>
      <T x={14} y={88} a="start" m>{tr("Rock")}</T>
      <T x={316} y={96} a="end" m>{tr("Base of the cover")}</T>
      <T x={165} y={118} m>{tr("Where each hole leaves the cover")}</T>
    </Box>
  );
}

// #4611 — Domains: two faults cut the property into blocks; a domain is the block between them (side B of the first fault, side A of the second), and the collars inside it are the ones counted
function DomainBlocks() {
  const f1 = (y) => 112 - (y - 14) * 0.16, f2 = (y) => 222 + (y - 14) * 0.16;
  const holes = [34, 68, 148, 180, 262, 296];
  return (
    <Box h={124} w={330}>
      <path d={`M${f1(14)} 14 L${f2(14)} 14 L${f2(104)} 104 L${f1(104)} 104 Z`} style={{ fill: "var(--fig-active-fill)", stroke: "var(--fig-active-line)", strokeWidth: WEIGHT.boundary, vectorEffect: "non-scaling-stroke", fillOpacity: 0.75 }} />
      <path d={`M${f1(14)} 14 L${f1(104)} 104`} style={ink(2, "danger-solid")} />
      <path d={`M${f2(14)} 14 L${f2(104)} 104`} style={ink(2, "danger-solid")} />
      {holes.map((x) => hole(x, 14, 14 + 40 + (x % 7) * 3, `h${x}`))}
      {holes.map((x) => { const inside = x > 120 && x < 220; return inside ? dot(x, 14, "var(--fig-include)", 3.4, `d${x}`) : <circle key={`d${x}`} cx={x} cy={14} r={3} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)", strokeWidth: WEIGHT.context, vectorEffect: "non-scaling-stroke" }} />; })}
      <T x={f1(14) + 4} y={116} a="start" m>{tr("Fault 1")}</T>
      <T x={f2(14) - 4} y={116} a="end" m>{tr("Fault 2")}</T>
      <T x={166} y={101} h>{tr("Domain")}</T>
      <T x={f1(60) + 8} y={85} a="start" m>{tr("Side B")}</T>
      <T x={f2(60) - 8} y={85} a="end" m>{tr("Side A")}</T>
    </Box>
  );
}

// #4611 — Contact picks: the top of every interval along three holes, one pick left out and one made soft
function ContactPicksFig() {
  const cols = [[40, [[0, 22, 0], [22, 38, 1], [60, 30, 2], [90, 18, 0]]], [100, [[0, 30, 0], [30, 24, 1], [54, 36, 2], [90, 18, 1]]], [160, [[0, 18, 0], [18, 40, 1], [58, 28, 2], [86, 22, 0]]]];
  const y0 = 12;
  const bands = cols.flatMap(([x, items]) => items.map(([off, len, c], i) => <rect key={`${x}-${i}`} x={x} y={y0 + off} width={22} height={len} style={{ fill: UNIT[c], fillOpacity: 0.5, stroke: "var(--fig-context)" }} />));
  const tops = cols.flatMap(([x, items]) => items.slice(1).map(([off], i) => ({ x: x + 11, y: y0 + off, k: `${x}-${i}` })));
  const out = tops[3], soft = tops[1];
  return (
    <Box h={124} w={330}>
      {bands}
      {tops.map((p) => (p === out
        ? <g key={p.k}><circle cx={p.x} cy={p.y} r={4} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)", strokeWidth: WEIGHT.context, vectorEffect: "non-scaling-stroke" }} /><path d={`M${p.x - 2.6} ${p.y - 2.6} L${p.x + 2.6} ${p.y + 2.6} M${p.x - 2.6} ${p.y + 2.6} L${p.x + 2.6} ${p.y - 2.6}`} style={ink(1.2, "text-muted")} /></g>
        : p === soft
          ? <g key={p.k}>{dot(p.x, p.y, "var(--fig-include)", 3, `s${p.k}`)}<circle cx={p.x} cy={p.y} r={6.5} style={{ ...ink(1.2, "accent"), strokeDasharray: "2 2" }} /></g>
          : dot(p.x, p.y, "var(--fig-include)", 3.2, p.k)))}
      {dot(204, 28, "var(--fig-include)", 3.2, "l1")}<T x={214} y={31} a="start">{tr("Top of an interval")}</T>
      <circle cx={204} cy={54} r={4} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)", strokeWidth: WEIGHT.context, vectorEffect: "non-scaling-stroke" }} /><T x={214} y={57} a="start">{tr("Left out")}</T>
      {dot(204, 80, "var(--fig-include)", 3, "l3")}<circle cx={204} cy={80} r={6.5} style={{ ...ink(1.2, "accent"), strokeDasharray: "2 2" }} /><T x={214} y={83} a="start">{tr("Soft")}</T>
    </Box>
  );
}

// #5689 — 3D Modelling's side panel: the three tabs, one surface open as a card, Add and Check at the foot
function SideTabs() {
  const tabs = [["Tool", 58], ["Model", 142], ["Holes", 226]], line = (y) => <path key={y} d={`M34 ${y} H250`} style={ink(1, "border")} />;
  return (
    <Box h={150} w={330}>
      <rect x={24} y={6} width={236} height={138} rx={4} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)", strokeWidth: WEIGHT.context }} />
      {tabs.map(([t, x]) => <T key={t} x={x} y={22} h={t === "Model"} m={t !== "Model"}>{tr(t)}</T>)}
      <path d="M24 30 H260" style={ink(1, "border")} /><path d="M104 30 H180" style={ink(2.6, "accent")} />
      <rect x={32} y={40} width={220} height={46} rx={4} style={{ fill: "var(--fig-active-fill)", stroke: "var(--fig-active-line)", strokeWidth: WEIGHT.boundary }} />
      <T x={40} y={54} a="start">{tr("Surface")}</T><T x={40} y={76} a="start" m>{tr("Volume")}</T>
      {[150, 170, 190, 210, 230].map((x) => <rect key={x} x={x} y={64} width={14} height={14} rx={2} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)", strokeWidth: WEIGHT.context }} />)}
      {line(102)}{line(118)}
      <T x={64} y={136}>{tr("Add")}</T><T x={124} y={136}>{tr("Check")}</T>
    </Box>
  );
}

export const MODELLINGB_DIAGRAMS = { sideTabs: SideTabs,  coverBase: CoverBase, domainBlocks: DomainBlocks, contactPicks: ContactPicksFig, heightsFrom: HeightsFrom };
