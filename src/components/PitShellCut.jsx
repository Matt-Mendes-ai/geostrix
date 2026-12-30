// TASKS.csv #6067 — the one line that says a pit is cut off by its grid, for the Pit shell, the Nested pits (runs: their revenue factors) and a Pit design
// made from such a shell (of: "Pit shell")
import React from "react";
import { t as tr } from "../lib/i18n.js";

export function PitCutNote({ of = null, style }) {
  return <div style={style}>{of ? `${of}: ` : ""}{tr("The pit is cut off at the edge of the grid.")}</div>;
}
