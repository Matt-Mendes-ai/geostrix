// TASKS.csv #4006 (Matt, 2026-11-22: a user asked for a fault tool because he could not find the one GeoStrix has) — ONE place for every fault tool.
// TASKS.csv #4070, #5949 — the pane is the builder in one column (FaultBuilder: Evidence, Faults, Shape, Build, then the built faults).
// The ribbon's own fault tools are named in one line, and the two tools the ribbon has not (Guided fault, Interpretation lines) are square buttons in the closed fold,
// with Domains said in a line. Nothing is moved: each tool stays where it was. Loaded with the pane (a lazy chunk of ModellingPanes).
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { requestModuleAction } from "../../lib/menuRequests.js";
import { useStore } from "../../lib/store.jsx";
import FaultBuilder from "./FaultBuilder.jsx"; // the builder, in this pane's chunk
import MoreFold from "../../components/MoreFold.jsx";
import { RightMark } from "../../components/foldMarks.jsx";
import { Squares } from "../../components/tileParts.jsx";
import { Compass, Pencil } from "../../components/icons.js";
import { muted } from "./panes/paneParts.jsx";

// the fault tools the 3D Modelling ribbon has: named in a line, opened there (a test pins that the ribbon still carries each)
export const RIBBON_FAULT_TOOLS = ["Strat. stack", "Explicit surface", "Structures", "Model from map", "Stereonet", "Downhole plot", "Core orient."];
// the ones the ribbon has not: a button each (open(ctx) opens the tool where it lives)
export function faultTools() {
  return [
    { id: "guided", name: tr("Guided fault"), Icon: Compass, open: () => requestModuleAction("guided-open", { tool: "faults" }) },
    { id: "interpret", name: tr("Interpretation lines"), Icon: Pencil, open: () => requestModuleAction("interpret-lines", {}) },
  ];
}

export default function FaultsPanel(props) {
  const { activeTabId } = useStore() || {}; // the builder's choices are this project tab's (the pane outlives a tab switch)
  const other = (
    <div className="tl-card">
      <MoreFold className="tl-more" summary={<><RightMark /><span>{tr("Other fault tools…").replace(/\s*…$/, "")}</span></>} data-fault-tools="">
        <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 6 }}>
          <Squares items={faultTools().map((r) => ({ id: r.id, Icon: r.Icon, label: r.name, onClick: () => r.open(props) }))} />
          <div data-fault-ribbon="" style={muted}>{tr("In the ribbon: {tools}.", { tools: RIBBON_FAULT_TOOLS.map((n) => tr(n)).join(", ").replace(/\.$/, "") /* #4224 (8): 'Core orient..' */ })}</div>
          <div style={muted}>{tr("Fault blocks: the Domains list, below the panes.")}</div>
        </div>
      </MoreFold>
    </div>
  );
  return (
    <div data-faults-pane="" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <FaultBuilder key={activeTabId} {...props} fineTune={<div style={muted}>{tr("From a few points, a fault is a guess.") /* shortened (#4221 words) */}</div>} />{/* every kind of evidence at once; its choices are this project tab's (the pane outlives a tab switch) */}
      {other}
    </div>
  );
}
