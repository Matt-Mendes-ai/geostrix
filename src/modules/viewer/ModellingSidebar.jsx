// TASKS.csv #5349 — the 3D Modelling sidebar, loaded on use (startup size); #5689 — in parts: the open tool, then what was built. The holes and the messages (holesPart, messagesPart) follow them in ViewerModule
import React from "react";
import ModellingToolPart from "./ModellingToolPart.jsx";
import ModellingModelPart from "./ModellingModelPart.jsx";

export default function ModellingSidebar(props) {
  return <><ModellingToolPart {...props} /><ModellingModelPart {...props} /></>;
}
