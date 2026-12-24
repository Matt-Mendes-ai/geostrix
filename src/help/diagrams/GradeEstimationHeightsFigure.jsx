// TASKS.csv #5543 — Grade estimation's 'Heights from': one bending body searched level and searched along its own top. The level search leaves the body and picks up barren
// samples; the other stays in it. Drawn like the other modelling figures (./modelling.jsx); schematic, not a measured case.
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { SW, roleColour } from "./figureStyle.js";
import { Box, T, UNIT, ink, hole } from "./modelling.jsx";

const TOP = (dx) => 72 - 17 * Math.cos((2 * Math.PI * dx) / 112), THICK = 13, REACH = 56, HOLES = [-48, -17, 17, 48];
const line = (cx, from, to, y, step = 4) => { const p = []; for (let d = from; step > 0 ? d <= to : d >= to; d += step) p.push(`${cx + d} ${y(d).toFixed(1)}`); return p.join(" L"); };
const band = (cx, reach, pad) => `M${line(cx, -reach, reach, (d) => TOP(d) - pad)} L${line(cx, reach, -reach, (d) => TOP(d) + THICK + pad, -4)} Z`;
const mark = (x, y, filled) => <circle key={`${x}-${y}`} cx={x} cy={y} r={3.2} style={{ fill: filled ? "var(--fig-ink)" : "var(--fig-surface)", stroke: roleColour("text") }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />;

export function HeightsFrom() {
  const mid = TOP(0) + THICK / 2;
  const panel = (cx, along, label) => (
    <g key={cx}>
      <line x1={cx - 72} y1={20} x2={cx + 72} y2={20} style={ink(1.2, "text")} />
      <path d={band(cx, 72, 0)} style={{ fill: UNIT[0] }} fillOpacity={0.55} />
      {HOLES.map((d) => hole(cx + d, 20, 112))}
      <path d={along ? band(cx, REACH, 2) : `M${cx - REACH} ${mid - 7} H${cx + REACH} V${mid + 7} H${cx - REACH} Z`} style={{ ...ink(1.6, "info"), strokeDasharray: "4 3" }} />
      {HOLES.map((d) => { const y = along ? TOP(d) + THICK / 2 : mid; return mark(cx + d, y, y >= TOP(d) && y <= TOP(d) + THICK); })}
      <T x={cx} y={130} w={600}>{label}</T>
    </g>);
  return (
    <Box h={156} w={330}>
      {panel(82, false, tr("Sea level"))}{panel(248, true, tr("Body's top"))}
      {mark(118, 146, true)}<T x={126} y={150} a="start" m>{tr("Ore")}</T>{mark(176, 146, false)}<T x={184} y={150} a="start" m>{tr("Barren")}</T>
    </Box>
  );
}
