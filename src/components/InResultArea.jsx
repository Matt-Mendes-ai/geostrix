// TASKS.csv #1199 — a geophysics result belongs in the main area, at a size a section can be read: the sidebar kept it 320 px wide beside 1,100 empty ones.
// slot: the main area's element (null when the panel is embedded elsewhere, which keeps the result in place). The panel stays the owner: closing it clears the area.
import React, { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Segmented } from "./toolParts.jsx";
import { useStore } from "../lib/store.jsx";
import { useKeptState, scopeOf } from "../lib/keptState.js";
import { t as tr } from "../lib/i18n.js";

// wide (#5779): the views on cards take the whole width
// view (#5779, group 14; Matt's yes of 2026-12-27): what this area shows, translated ("Plots"). Given, "Plots | 3D view" stands over the area; 3D view brings the live scene back, the results stay
//   mounted. A project with nothing to draw in 3D has no switch (app.css).
//   id: the pane, whose choice is kept while the project is open; of: what the results are of (a run, a file set): another one brings the results back; head: what stands beside the switch, in both views
//   scene: a count the pane raises when it has just put something in the 3D view and wants it seen ("Show the points in 3D"): each new number turns the switch there; 0, or the one it mounts with, does not
export default function InResultArea({ slot, wide = false, view = null, id = view, of = true, head = null, scene = 0, children }) {
  const width = { width: "100%", maxWidth: wide ? 1500 : 1000, boxSizing: "border-box", padding: wide ? "0 14px 12px" : "0 20px 16px" };
  return slot ? createPortal(view ? <Switched key={id} {...{ slot, view, id, of, head, scene, width }}>{children}</Switched> : <div style={width}>{children}</div>, slot) : <>{head && <div className="cp-bar">{head}</div>}{children}</>;
}

function Switched({ slot, view, id, of, head, scene, width, children }) {
  const [left, setLeft] = useKeptState(scopeOf(useStore().getProjectToken()), `geophysics.scene.${id}`, null); // what was on screen when 3D view was chosen
  const seen = useRef(scene);
  useLayoutEffect(() => { if (scene === seen.current) return; seen.current = scene; if (scene) setLeft(of); }, [scene, of, setLeft]);
  const at = left != null && left === of ? "3d" : "plots";
  useLayoutEffect(() => { slot.dataset.view = at; return () => { delete slot.dataset.view; }; }, [slot, at]); // GeophysicsModule reads it: the scene is shown or not
  return (
    <div className="ge-view" style={width}>
      <div className="cp-bar ge-view-bar">{head}<i /><div className="ge-view-switch"><Segmented label={null} name={tr("View")} options={[["plots", view], ["3d", tr("3D view")]]} value={at} onChange={(v) => setLeft(v === "3d" ? of : null)} /></div></div>
      <div className="ge-view-plots">{children}</div>
    </div>
  );
}
