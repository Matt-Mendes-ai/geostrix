// TASKS.csv #6084 — under a result's fit: the cells around the model are counted in it and are not drawn. Magnetic and gravity runs say how much they add at a station
// (the mean size; lib/outerCells.js), DC / IP only that they are there: a reading there is not a sum over cells.
import React from "react";
import { outerPart, outerFigure } from "../lib/outerCells.js";
import { t as tr } from "../lib/i18n.js";

export default function OuterCells({ values, unit = null, className = undefined }) {
  const o = unit ? outerPart(values) : null;
  if (unit && !o) return null; // an engine from before it was told, or no such cells
  return <div data-outer="" className={className}>{o ? tr("Includes {v} {unit} from outer cells, not shown.", { v: outerFigure(o.mean), unit }) : tr("Includes outer cells, not shown.")}</div>;
}
