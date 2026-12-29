// TASKS.csv #2586 (review #2486, WA lithium) — Maps > Project CRS on a project WITH a CRS: a named mine grid beside it. The tie (mine grid ->
// the project CRS, lib/localGridTie.js) is fitted from 2+ control points, or from collars that carry both pairs of coordinates (GBMG_East /
// GBMG_North beside MGA: every collar a control point, scale / rotation / RMS shown). A file with no CRS whose coordinates lie on that grid
// is then read on it (lib/mineGrid.js readsAsMineGrid). project.localGrid (no CRS, #2180 / #2288) is not touched.
import { failedNotice } from "../lib/failedNotice.js"; // TASKS.csv #5288
import PaneMsg from "./PaneMsg.jsx"; // TASKS.csv #5288
import React, { useMemo, useState } from "react";
import { useStore } from "../lib/store.jsx";
import { tieFromControlPoints } from "../lib/localGridTie.js";
import { mineGridOf, collarCoordinateFields, collarControlText } from "../lib/mineGrid.js";
import { crsName } from "../lib/reproject.js";
import { requestModuleAction, useModuleAction } from "../lib/menuRequests.js";
import { t as tr } from "../lib/i18n.js";
import DialogHelpCard from "./DialogHelpCard.jsx";
import { DownMark } from "./foldMarks.jsx";
import { Grid3x3 } from "./icons.js";
import { PickBox, PictureChoice } from "./tileParts.jsx"; // TASKS.csv #5779 (group 11), style A
import { amber, ColumnsPicture, line, LinkMark, NameBox, PointsBox, PointsPicture, TieFigures, TieLine, UnlinkMark } from "./MineGridParts.jsx";

export default function MineGridPanel() {
  const { project, collars = [], setMineGrid } = useStore();
  const saved = mineGridOf(project);
  const [name, setName] = useState(project.mineGrid?.name || "");
  const fields = useMemo(() => collarCoordinateFields(collars), [collars]);
  const [eField, setEField] = useState(() => fields.find((f) => /east|_e$|^e$|x$/i.test(f) && !/mga|utm/i.test(f)) || "");
  const [nField, setNField] = useState(() => fields.find((f) => /north|_n$|^n$|y$/i.test(f) && !/mga|utm/i.test(f)) || "");
  const [mode, setMode] = useState(fields.length >= 2 ? "collars" : "points");
  const [text, setText] = useState(saved?.tie?.mode === "points" && saved.tie.from !== "collars" ? saved.tie.controlText || "" : "");
  const [msg, setMsg] = useState(null);
  const [edit, setEdit] = useState(false), [open, setOpen] = useState(false), [help, setHelp] = useState(false), folded = !!saved && !edit; // a saved grid is folded behind its pencil
  useModuleAction(["mine-grid-tie"], () => { setOpen(true); setEdit(true); }); // TASKS.csv #5304 — "Check the tie"
  const fit = useMemo(() => {
    try {
      const src = mode === "collars" ? (eField && nField && eField !== nField ? collarControlText(collars, eField, nField) : "") : text;
      if (!src.trim()) return null;
      const tie = tieFromControlPoints(src, project.epsg);
      return { tie: mode === "collars" ? { ...tie, from: "collars", fields: [eField, nField], controlText: "", residuals: [] } : tie };
    } catch (e) { return { error: failedNotice(tr("Couldn't fit the grid tie."), e) }; }
  }, [mode, eField, nField, text, collars, project.epsg]);
  const save = () => {
    if (!fit?.tie) return;
    setMineGrid({ name: name.trim(), tie: fit.tie }); setEdit(false);
    setMsg(tr("Saved."));
  };
  const shown = folded ? saved.tie : fit?.tie, title = tr("Mine grid beside this CRS"), columns = [["", "—"], ...fields.map((f) => [f, f])];
  return (
    <div className="tl-foldhead">
      <details data-more-minegrid="" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="ge-pane-header" aria-label={title} aria-describedby="mine-grid-tied">
          <Grid3x3 size={16} strokeWidth={1.8} aria-hidden="true" />
          <span className="ge-pane-title">{title}<small id="mine-grid-tied" data-level={saved ? "ok" : undefined}>{saved ? tr("Tied to {crs}", { crs: crsName(saved.tie.epsg) || `EPSG:${saved.tie.epsg}` }) : tr("Not tied yet")}</small></span>
          <DownMark />
        </summary>
        <div data-tiles="" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {help && <div className="tl-card" role="note"><DialogHelpCard page="coordinates" lines={[tr("Optional: a local mine grid the plans, pit designs and pick-ups are drawn on. Files with no coordinate system whose coordinates lie on it are then read on it instead of being taken as this CRS.")]} /></div>}
          <div className="tl-card">
            {folded ? <TieLine name={saved.name || tr("Mine grid")} end={tr("{n} points", { n: saved.tie.n.toLocaleString() })} open={false} onEdit={() => setEdit(true)} /> : <>
              <NameBox label={tr("Name")} value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("e.g. Wallaby mine grid")} aria-label={tr("Mine grid name")} />
              <PictureChoice label={tr("Tie from")} value={mode} onChange={setMode} options={[
                ["points", tr("2-3 points"), tr("2-3 control points (least squares)"), <PointsPicture key="p" />],
                ["collars", tr("Collar columns"), fields.length >= 2 ? tr("The collars' mine-grid columns") : tr("The collars have no such columns."), <ColumnsPicture key="c" />, fields.length < 2]]} />
              {mode === "collars" ? <div className="tl-two">
                <PickBox label={tr("Easting")} name={tr("Mine grid easting column")} value={eField} onChange={setEField} options={columns} />
                <PickBox label={tr("Northing")} name={tr("Mine grid northing column")} value={nField} onChange={setNField} options={columns} />
              </div> : <PointsBox label={tr("A line each: mine E, N, then project E, N")} name={tr("Mine grid control points")} value={text} onChange={setText} placeholder={"9500 10700 413601.6 6251524.7\n10500 10700 414564.2 6251794.3"} />}
              {fit?.error && <PaneMsg msg={fit.error} style={amber} />}
            </>}
            {shown && <TieFigures tie={shown} />}
            {saved && <button className="gs-btn gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }} type="button" onClick={() => { setMineGrid(null); setEdit(false); setMsg(tr("The mine grid was removed.")); }}><UnlinkMark />{tr("Remove")}</button>}
            {msg && <div role="status" style={line}>{msg}</div>}
          </div>
          {!folded && <button className="gs-btn gs-btn--primary gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }} type="button" onClick={save} disabled={!fit?.tie}><LinkMark />{tr("Save the mine grid")}</button>}
          {/* TASKS.csv #5304 — a copy of the project moved onto the grid (MineGridCopyDialog.jsx, held by App.jsx) */}
          <button /* gs-primary-alt: gold only when a saved tie is folded, and Save the mine grid is not there */ className={`gs-btn gs-btn--block${folded ? " gs-btn--primary" : ""}`} style={{ marginBottom: 0, justifyContent: "center", gap: 8 }} type="button" onClick={() => requestModuleAction("work-on-mine-grid")} disabled={!saved} aria-describedby={saved ? undefined : "mine-grid-first"}><Grid3x3 size={16} strokeWidth={1.8} />{tr("Work on the mine grid…")}</button>
          {!saved && <div id="mine-grid-first" style={{ ...line, fontSize: "var(--font-size-sm)", textAlign: "center" }}>{tr("Save a tie first.")}</div>}
        </div>
      </details>
      <button type="button" data-btn-own="" className="ge-pane-close ge-pane-help" aria-label={`? ${title}`} aria-expanded={help} onClick={() => { setHelp(!help || !open); setOpen(true); }}>?</button>
    </div>
  );
}
