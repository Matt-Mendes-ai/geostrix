// TASKS.csv #5349 — the 3D Modelling sidebar, loaded on use (startup size); #5689 — in parts: the open tool, then what was built. The holes and the messages (holesPart, messagesPart) follow them in ViewerModule
import React, { useState } from "react";
import ModellingToolPart from "./ModellingToolPart.jsx";
import ModellingModelPart from "./ModellingModelPart.jsx";
import SidePanelTabs from "./SidePanelTabs.jsx";
import { useModuleAction } from "../../lib/menuRequests.js";
import { TRIAL_ACTION, setSidePanelTrial, sidePanelTrialOn } from "../../lib/sidePanelTabs.js";

export default function ModellingSidebar(props) {
  const [tabs, setTabs] = useState(sidePanelTrialOn); // #5689 — the three-tab panel, a trial: off unless switched on
  useModuleAction([TRIAL_ACTION], () => { setSidePanelTrial(!tabs); setTabs(!tabs); });
  if (tabs) return <SidePanelTabs {...props} />;
  return <><ModellingToolPart {...props} /><ModellingModelPart {...props} /></>;
}
