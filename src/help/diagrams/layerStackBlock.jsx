// TASKS.csv #5215 B2 — Help figure for the Strat. stack: the rock layers as a Block Diagram (figure standard #5206): the box, the holes with a filled dot at every measured contact, the
// layer tops between them dashed (inferred) and labelled, the word Schematic. On the figure tokens only; loaded with the Help pane, never at startup.
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { line, marker, label } from "./figureStyle.js";
import { oblique, pointsAttr, layerStack } from "./figureBlock.js";
import { BlockBox, SchematicTag } from "./figureBlock.jsx";
import { FitSvg } from "./fitSvg.jsx";

function LayerStackBlock() {
  const g = layerStack(), P = oblique({ x: 14, y: 96, k: 0.5, angle: 35 });
  const edge = (s, z) => [P([0, s.y0, z]), P([g.w, s.y0 + s.slope * g.w, z])];
  return (
    <div dir="ltr" style={{ width: "100%" }}>
      <FitSvg viewBox="0 0 230 124" width="100%" aria-hidden="true">
        <BlockBox project={P} w={g.w} h={g.h} d={g.d} />
        {g.surfaces.map((s, i) => <polyline key={`s${i}`} points={pointsAttr(edge(s, 0))} fill="none" style={line.inferred} />)}
        {g.holes.map((hl, i) => <polyline key={`h${i}`} points={pointsAttr([P([hl.x, g.h, hl.z]), P([hl.x, 2, hl.z])])} fill="none" style={line.context} />)}
        {g.contacts.map((c, i) => { const [x, y] = P(c.pt); return <circle key={`c${i}`} cx={x} cy={y} r={3.2} style={marker.in} />; })}
        <circle cx={150} cy={100} r={3.2} style={marker.in} /><text x={158} y={104} style={label({ fontSize: "var(--fig-note-size)" })}>{tr("Measured contact")}</text>
        <line x1={144} y1={114} x2={156} y2={114} style={line.inferred} /><text x={158} y={118} style={label({ fontSize: "var(--fig-note-size)" })}>{tr("Inferred")}</text>
        <SchematicTag x={214} y={14} textAnchor="end" />
      </FitSvg>
    </div>
  );
}
export const LAYERSTACK_DIAGRAMS = { layerStackBlock: LayerStackBlock };
