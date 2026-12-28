// TASKS.csv #5349 — the 3D Modelling sidebar, loaded on use (startup size); #5689 — in parts: the open tool, then what was built. The holes and the messages (holesPart, messagesPart) follow them in ViewerModule
import React, { useState } from "react";
import ModellingToolPart from "./ModellingToolPart.jsx";
import ModellingModelPart from "./ModellingModelPart.jsx";
import SidePanelTabs from "./SidePanelTabs.jsx";
import { useModuleAction } from "../../lib/menuRequests.js";
import { PANEL_ACTION, oldSidePanel, setOldSidePanel } from "../../lib/sidePanelTabs.js";

export default function ModellingSidebar(props) {
  const [old, setOld] = useState(oldSidePanel); // #5689 — the panel before the three tabs, for one more version
  useModuleAction([PANEL_ACTION], () => { setOldSidePanel(!old); setOld(!old); });
  if (old) return <><ModellingToolPart {...props} /><ModellingModelPart {...props} /></>;
  return <SidePanelTabs {...props} />;
}
