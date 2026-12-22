// TASKS.csv #5344 — one line on the card of a geoML P90 - P10 model or P10 / P90 shell made before the range was fixed (lib/geomlRange.js)
import React from "react";
import { t as tr } from "../lib/i18n.js";
import { isNarrowRange } from "../lib/geomlRange.js";

export default function NarrowRangeNote({ of }) {
  return isNarrowRange(of) ? <div role="note" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", margin: "2px 0" }}>{tr("Range too narrow. Run again.")}</div> : null;
}
