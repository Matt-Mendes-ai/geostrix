// TASKS.csv #5288 — the one line the Interpret and Unit polygons panes both say under a layer (#3381: the Map layers cards have no export), said once.
import React from "react";
import { t as tr } from "../lib/i18n.js";

export default function UnitPolygonNote({ style }) {
  return <div style={style}>{tr("Show, hide or remove the whole layer under Map layers; export it from its right-click menu in StrixViewer's layer list (Map layers).")}</div>;
}
