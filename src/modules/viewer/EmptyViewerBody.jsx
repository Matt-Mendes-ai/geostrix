// The "Your data" card of the 3D viewer's start screen (moved out of ViewerModule, which is capped by TASKS.csv #1084). TASKS.csv #1448 (review
// #1352, Silvertip) — the Surface Geology tab showed the 3D View's drillhole text under its mapping headline; it has its own drop box and notes.
// TASKS.csv #5706 — buttons first: a new project (gold), a saved one, the guide, and a drop box that is also a button. The rest of what the
// card said is behind a closed More.
import React, { useRef } from "react";
import { FilePlus2, FolderOpen, BookOpen, Upload } from "lucide-react";
import { t as tr } from "../../lib/i18n.js";
import { tx } from "../../lib/i18nRich.js";
import { requestModuleAction } from "../../lib/menuRequests.js"; // TASKS.csv #3888 — the start dialogs (App.jsx mounts them)
import { openHelp } from "../../lib/help.js"; // TASKS.csv #3887 — the First steps guide
import MoreFold from "../../components/MoreFold.jsx";

// the same event the ribbon's own Open sends App.jsx (a click, so the browser build may show its file dialog)
const openProject = () => window.dispatchEvent(new CustomEvent("geostrix-menu-gesture", { detail: "open-project" }));

export default function EmptyViewerBody({ mode }) {
  const input = useRef(null);
  const surface = mode === "surface";
  // chosen files go the way dropped files go
  const chosen = (e) => { const files = Array.from(e.target.files || []); e.target.value = ""; if (files.length) requestModuleAction("import-dropped-files", { files }); };
  return (
    <>
      {/* TASKS.csv #3888 (redesign P5) — the two start dialogs, from here too (as Matt agreed) */}
      <button type="button" className="gs-btn gs-btn--primary gs-start-new" data-start-open="" onClick={() => requestModuleAction("open-start-dialog")}><FilePlus2 size={16} aria-hidden="true" />{tr("New project")}</button>
      <div className="gs-start-pair">
        <button type="button" className="gs-btn gs-start-square" data-start-project="" onClick={openProject}><FolderOpen size={16} aria-hidden="true" />{tr("Open")}</button>
        <button type="button" className="gs-btn gs-start-square" data-first-steps-open="" onClick={() => openHelp("first-steps")}><BookOpen size={16} aria-hidden="true" />{tr("Guide")}</button>{/* TASKS.csv #3887 — the guide, in Help */}
      </div>
      <button data-btn-own="" type="button" className="gs-start-drop" data-empty-drop="" data-empty-diagram={surface ? "map" : "holes"} onClick={() => input.current?.click()} title={surface ? tr("A shapefile, GeoPackage, KML or DXF") : tr("Drag your collar file here to start.")}>
        <Upload size={20} aria-hidden="true" />{surface ? tr("Drop your geology map here") : tr("Drop files here")}
      </button>
      <input ref={input} type="file" multiple hidden onChange={chosen} />
      <div className="gs-start-note">{surface ? <bdi>SHP, GPKG, KML, DXF</bdi> : tr("Collars: Hole ID, x, y, z")}</div>
      <MoreFold data-empty-more="" style={{ marginBottom: 0 }}>
        {surface ? (
          <>
            <div>{tx("Or use {map} and {structures} on the ribbon.", { map: <b>{tr("Geology map")}</b>, structures: <b>{tr("Outcrop structures")}</b> })}</div>
            <div>{tx("A terrain from {maps} puts the map and the measurements on the ground.", { maps: <b>{tr("Maps > Terrain")}</b> })}</div>
            <div>{tx("Surface samples come in through {geochem}.", { geochem: <b>{tr("Geochem")}</b> })}</div>
          </>
        ) : (
          <>
            <div>{tr("A collar file needs a hole ID and x, y, z. Columns are matched for you, and you're asked if anything is unclear.")}</div>
            <div>{tx("Then add surveys, lithology and other logs. Assays go in the {geochem} tab.", { geochem: <b>{tr("Geochem")}</b> })}</div>
            <div>{tx("A collar file can also be a zipped shapefile or GeoPackage, with optional {az}, {dip} and {len} columns; File ▸ Import CSV (Ctrl+I) opens the same import. Survey lines and grids go in {geophysics}; GeoTIFFs, imagery and terrain in {maps}. Coordinates are reprojected to the project CRS on import.", { az: <code>azimuth</code>, dip: <code>dip</code>, len: <code>length</code>, geophysics: <b>{tr("Geophysics")}</b>, maps: <b>{tr("Maps")}</b> })}</div>
          </>
        )}
      </MoreFold>
    </>
  );
}
