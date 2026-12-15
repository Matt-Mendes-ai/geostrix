// TASKS.csv #5206 — the Block Diagram pieces for a Help figure, on the shared tokens (figureStyle.js): an oblique box, a plane through it (the chosen range: fill + its boundary line), traces
// (filled dots in, open out) and the word Schematic. A block figure still comes with the scaled plan that measures it (docs/figure-standard.md).
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { FIG, line, band, panel, note, marker } from "./figureStyle.js";
import { blockFaces, planeQuad, pointsAttr } from "./figureBlock.js";

const poly = (pts) => pointsAttr([...pts, pts[0]]);
// the box: a front face, a tinted top and side (the context), edges at the context weight
export function BlockBox({ project, w, h, d }) {
  const f = blockFaces(project, { w, h, d });
  return (
    <g>
      <polygon points={poly(f.side)} style={{ ...panel, fill: FIG.context, fillOpacity: 0.18 }} />
      <polygon points={poly(f.top)} style={{ ...panel, fill: FIG.context, fillOpacity: 0.1 }} />
      <polygon points={poly(f.front)} style={panel} />
    </g>
  );
}
// a plane across the box: the chosen range, with its boundary
export const BlockPlane = ({ project, ...q }) => <polygon points={poly(planeQuad(project, q))} style={band} />;
// a trace through the box, `inside` or not; its end is a filled or an open marker
export function BlockTrace({ project, pts, inside = true }) {
  const P = pts.map((p) => project(p)), end = P[P.length - 1];
  return (
    <g>
      <polyline points={pointsAttr(P)} fill="none" style={inside ? line.include : line.context} />
      <circle cx={end[0]} cy={end[1]} r={4} style={inside ? marker.in : marker.out} />
    </g>
  );
}
// the label every oblique sketch carries
export const SchematicTag = ({ x, y, textAnchor = "start", children }) => <text x={x} y={y} textAnchor={textAnchor} style={note({ fontStyle: "italic" })}>{children ?? tr("Schematic")}</text>;
