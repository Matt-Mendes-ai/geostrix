// TASKS.csv #5215 B2 — Help figure for the Strat. stack: the rock layers as a Block Diagram (figure standard #5206): the box, the holes with a filled dot at every measured contact, the
// layer tops between them dashed (inferred) and labelled, the word Schematic. On the figure tokens only; loaded with the Help pane, never at startup.
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { line, marker, label } from "./figureStyle.js";
import { oblique, pointsAttr, layerStack } from "./figureBlock.js";
import { BlockBox, SchematicTag } from "./figureBlock.jsx";
import { FitSvg } from "./fitSvg.jsx";

const S = 1.7; // the geometry is in sketch units; drawn at this scale so the labels (fixed size) stay small against the box
function LayerStackBlock() {
  const g = layerStack(), O = oblique({ x: 14, y: 152, k: 0.5, angle: 35 }), P = ([x, y, z = 0]) => O([x * S, y * S, z * S]);
  const edge = (s) => [P([0, s.y0, 0]), P([g.w, s.y0 + s.slope * g.w, 0])];
  const T = (x, y, t) => <text x={x} y={y} style={label({ fontSize: "var(--fig-note-size)" })}>{t}</text>;
  return (
    <div dir="ltr" style={{ width: "100%" }}>
      <FitSvg viewBox="0 0 400 172" width="100%" aria-hidden="true">
        <BlockBox project={O} w={g.w * S} h={g.h * S} d={g.d * S} />
        {g.surfaces.map((s, i) => <polyline key={`s${i}`} points={pointsAttr(edge(s))} fill="none" style={line.inferred} />)}
        {g.holes.map((hl, i) => <polyline key={`h${i}`} points={pointsAttr([P([hl.x, g.h, hl.z]), P([hl.x, 2, hl.z])])} fill="none" style={line.context} />)}
        {g.contacts.map((c, i) => { const [x, y] = P(c.pt); return <circle key={`c${i}`} cx={x} cy={y} r={3.2} style={marker.in} />; })}
        <circle cx={262} cy={78} r={3.2} style={marker.in} />{T(272, 82, tr("Measured contact"))}
        <line x1={256} y1={100} x2={268} y2={100} style={line.inferred} />{T(272, 104, tr("Inferred"))}
        <SchematicTag x={386} y={16} textAnchor="end" />
      </FitSvg>
    </div>
  );
}
export const LAYERSTACK_DIAGRAMS = { layerStackBlock: LayerStackBlock };
