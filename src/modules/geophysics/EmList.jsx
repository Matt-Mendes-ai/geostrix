// TASKS.csv #3400, #5947 — EM: which kind of EM survey, a card each: its name, what it is for, and ? for its Help page.
import React from "react";
import { Radio } from "../../components/icons.js";
import { RightMark } from "../../components/foldMarks.jsx";
import { TaskPaneHeader } from "../../components/Ribbon.jsx";
import { openHelp } from "../../lib/help.js";
import { t as tr } from "../../lib/i18n.js";

// open(kind): "tem" | "bhem" | "fdem" | "points" (one TEM channel, as a point survey)
export default function EmList({ open, onClose }) {
  const kinds = [
    ["tem", tr("TEM line data: channels, decays, decay constant…"), tr("Along lines (SkyTEM, Workbench, .xyz, CSV): decays and decay constant."), "tem-lines"], // #1986 step 1
    ["bhem", tr("Borehole EM…"), tr("Channels down a hole and the decay at a depth."), "borehole-em"], // #4064
    ["fdem", tr("FDEM 1D: ground loop-loop (DUALEM, GEM-2)…"), tr("Conductivity with depth under each sounding (1D)."), "fdem-1d"],
    ["points", tr("TEM: one channel as points…"), tr("One channel in a table, as a point survey."), "point-survey"],
  ];
  return <>
    <TaskPaneHeader title="Electromagnetic surveys (EM)" icon={Radio} tone="data" onClose={onClose} />
    <div className="cp" data-tiles="" data-step-pane="em" role="group" aria-label={tr("Which kind of EM survey?")}>
      <div className="cp-note">{tr("Which kind of EM survey?")}</div>
      {kinds.map(([kind, name, what, help]) => (
        <div key={kind} className="tl-card" data-em-kind={kind} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <button type="button" data-btn-own="" className="cp-head" style={{ flex: 1, minWidth: 0 }} onClick={() => open(kind)}><span><b style={{ whiteSpace: "normal" }}>{name}</b><small>{what}</small></span><RightMark /></button>
          <button data-btn-own="" type="button" className="ge-pane-close ge-pane-help" onClick={() => openHelp(help)} aria-label={tr("Help: {name}", { name })} title={tr("Help for this tool (F1, works offline)")}>?</button>
        </div>
      ))}
    </div>
  </>;
}
