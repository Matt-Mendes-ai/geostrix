// TASKS.csv #5352 — one line on the card of a filtered grid or an Euler survey made in feet by an earlier version (lib/feetGrids.js)
import React, { useEffect, useState } from "react";
import { t as tr } from "../lib/i18n.js";
import { madeInFeet } from "../lib/feetGrids.js";
import { onEpsgRegistry } from "../lib/crsDefs.js";

export default function FeetGridNote({ of, project }) {
  const [, setTick] = useState(0);
  useEffect(() => onEpsgRegistry(() => setTick((n) => n + 1)), []); // a CRS in feet is known once the EPSG table is read
  return madeInFeet(of, project) ? <div role="note" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", margin: "4px 0" }}>{tr("Made in feet: values may be wrong. Run again.")}</div> : null;
}
