// TASKS.csv #5948 (style A) — Maps › Boundaries, Claims and Web layers: the import on top, then one white card per layer with its everyday tools as squares; how it lies on the ground is under
// Fine-tune. The imports and the dialogs are GeophysicsModule's.
import React from "react";
import { Crosshair, Eye, EyeOff, Flag, Globe, Trash2, Waypoints } from "./icons.js";
import { t as tr } from "../lib/i18n.js";
import { isAreaBoundary } from "../lib/boundaryImport.js";
import { boundaryAreaHectares } from "../lib/geoprocessing.js";
import { closedPartsOf } from "../lib/areaBoundary.js"; // TASKS.csv #3827
import { askConfirm } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import { groundArea } from "../lib/groundArea.js"; // TASKS.csv #3468 — areas on the ground, not on the grid
import { mineSourceOf } from "../lib/mineGrid.js"; // TASKS.csv #2684
import { polylinesBox, requestPlanZoom } from "../lib/planZoom.js"; // TASKS.csv #2657
import AdvancedFold from "./AdvancedFold.jsx";
import InfoButton from "./InfoButton.jsx";
import LineWidthSelect from "./LineWidthSelect.jsx"; // TASKS.csv #5230
import MiddleName from "./MiddleName.jsx"; // TASKS.csv #2852
import MoreFold from "./MoreFold.jsx";
import SourceCrsField from "./SourceCrsField.jsx";
import { PickBox, Squares } from "./tileParts.jsx";
import { Note, NumBox, Over, Row, Swatch, Switch } from "./tileRows.jsx";

// what an import or a tool of the pane said; TASKS.csv #5214 — a notice-shaped error: its details behind More
export const PaneNotice = ({ n }) => n && <div className={n.info ? "tl-card tl-note" : "mp-error"} role={n.info ? "status" : "alert"}>{n.text}{n.more && <MoreFold style={{ marginBottom: 0 }}><div style={{ whiteSpace: "pre-line" }}>{n.more}</div></MoreFold>}</div>;

const cut = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }; // one line, the whole text on hover
const FILES = ".ply,.dxf,.zip,.shp,.prj,.dbf,.shx,.cpg,.gpkg,.kml,.kmz,.gpx,.geojson,.json"; // .prj .dbf .shx .cpg: #2121
const ha = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });
const areaOf = (b, project) => { // #3468 — the grid area, and the ground area where the scale factor makes them differ; #3827 — only the parts the file closed are areas; #3837 (5) — one figure when the two agree at this precision
  const cp = closedPartsOf(b), ga = groundArea(boundaryAreaHectares(cp.polylines), cp.polylines, project?.crsSet !== false ? project?.epsg : null), grid = ha(ga.gridHa);
  return { open: cp.open, grid, ground: ga.groundHa != null && ha(ga.groundHa) !== grid ? ha(ga.groundHa) : null };
};

function ImportCard({ project, boundarySource, setBoundarySource, input, onFiles, Icon, label, info }) {
  return (
    <div className="tl-card">
      <SourceCrsField tile /* TASKS.csv #2684 — over the file's own CRS (.prj / GeoPackage); places a .ply / .dxf, which states none */
        value={boundarySource} onChange={(c) => setBoundarySource(c === "" ? "" : String(c))} mineGrid={mineSourceOf(project)}
        defaultText={tr("From the file (.prj / GeoPackage), else the project CRS")}
        title={tr("Change it only for a missing or wrong .prj, or a .ply / .dxf on a mine grid. KML, GPX and GeoJSON are lon/lat.")} />
      <div className="mp-beside">
        <button className="gs-btn gs-btn--primary" style={{ flex: 1, justifyContent: "center" }} onClick={() => input.current.click()}><Icon size={16} /> {label}</button>
        {info}
      </div>
      <input ref={input} type="file" accept={FILES} multiple style={{ display: "none" }} onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
    </div>
  );
}

const tools = (b, remove, onRemove, updateBoundary) => [
  { id: "show", Icon: b.visible !== false ? Eye : EyeOff, label: tr("Show"), pressed: b.visible !== false, onClick: () => updateBoundary(b.id, { visible: b.visible === false }) },
  polylinesBox(b.polylines) && { id: "zoom", Icon: Crosshair, label: tr("Zoom"), title: tr("Zoom the plan to \"{name}\"", { name: b.name }), onClick: () => requestPlanZoom(polylinesBox(b.polylines)) }, // TASKS.csv #2657
  { id: "delete", Icon: Trash2, label: tr("Delete"), title: remove, onClick: onRemove },
];
// on the ground, or flat at an elevation
const OnGround = ({ b, terrain, updateBoundary }) => (<>
  <Switch label={tr("Drape on terrain{v}", { v: !terrain ? tr(" (import a DEM in Terrain first)") : "" })} checked={b.drapeMode === "terrain"} disabled={!terrain} onChange={(e) => updateBoundary(b.id, { drapeMode: e.target.checked ? "terrain" : "flat" })} />
  <Row label={tr("Elev.")}><NumBox value={Math.round(b.elevation * 10) / 10 /* #4290 (10): 558.5 showed 559 */} disabled={b.drapeMode === "terrain"} onChange={(v) => updateBoundary(b.id, { elevation: v })} /></Row>
</>);
const lie = (b) => (b.useVertexZ ? "" : b.drapeMode === "terrain" ? tr("On terrain") : tr("Flat"));

export function BoundariesPane({ project, terrain, list, boundarySource, setBoundarySource, input, importBoundaries, notice, updateBoundary, removeBoundary }) {
  return (
    <div data-tiles="" className="tl-bare">
      <ImportCard {...{ project, boundarySource, setBoundarySource, input }} onFiles={importBoundaries} Icon={Waypoints} label={tr("Import a boundary…")} 
        info={<InfoButton title={tr("Boundaries")} text={tr("Import boundaries (property lines, claims, grid extents) as 3D polylines: .ply, DXF, shapefile, GeoPackage, KML/KMZ, GPX, GeoJSON. A stated CRS is reprojected to the project's ({v}); none (or .ply, DXF) is taken as the project's: check where it lies.", { v: project?.crsSet === false ? tr("not chosen yet") : project?.epsg ?? "?" } /* #2289 */)} />} />
      <PaneNotice n={notice} />
      {list.map((b) => {
        const names = [...new Set((b.partNames || []).filter(Boolean))].join(", "), a = isAreaBoundary(b) ? areaOf(b, project) : null; // TASKS.csv #3469 — a closed boundary has an area too, as a claim does
        return (
          <div key={b.id} className="tl-card mp-card" data-boundary-card={b.id}>
            <div className="mp-head">
              <Swatch small value={b.color || "#e2a63c"} label={tr("Colour")} onChange={(color) => updateBoundary(b.id, { color })} />
              <MiddleName name={b.name} />
              <small title={names || undefined}>{tr("{v} part(s)", { v: b.polylines?.length || 0 })}</small>
            </div>
            {a && <Note>{a.ground ? tr("Area {v} ha on the ground ({g} ha on the map grid)", { v: a.ground, g: a.grid }) : tr("Area {v} ha", { v: a.grid })}{a.open > 0 ? " · " + tr("{n} open line(s) not counted", { n: a.open }) : ""}</Note>}
            {b.attributes?.length > 0 && ( /* TASKS.csv #3478 — the source's attributes, as a claim keeps them: the columns, and the first feature's values */
              <Note style={cut} title={b.attributes.slice(0, 12).map((x, i) => `${i + 1}: ${Object.entries(x || {}).slice(0, 12).map(([k, v]) => `${k}=${v}`).join(", ")}`).join("\n")}>
                {tr("{n} feature(s); attributes: {cols}", { n: b.attributes.length.toLocaleString(), cols: [...new Set(b.attributes.flatMap((x) => Object.keys(x || {})))].slice(0, 6).join(", ") })}</Note>
            )}
            {names && <Note style={cut} title={names}>{tr("Parts: {names}", { names })}</Note>}{/* TASKS.csv #1767 — the parts' own names, from the file */}
            {b.useVertexZ && <Note>{tr("Drawn at its own levels (each contour at its elevation).")}</Note>}{/* TASKS.csv #1630 — a contour set is drawn at its own levels: 'Drape' and 'Elev. 0' did nothing */}
            <Squares items={tools(b, tr("Remove boundary \"{name}\"", { name: b.name }), async () => { if (await askConfirm(tr("Remove \"{name}\"?", { name: b.name }))) removeBoundary(b.id); }, updateBoundary)} />
            <AdvancedFold summary={tr("Fine-tune…")} note={lie(b)} style={{ marginBottom: 0 }} data-fine-tune={`boundary-${b.id}`}>
              {!b.useVertexZ && <OnGround {...{ b, terrain, updateBoundary }} />}
              <LineWidthSelect tile value={b.lineWidth} onChange={(lineWidth) => updateBoundary(b.id, { lineWidth })} />{/* #5230 */}
              {names && <Switch label={tr("Label the parts (3D view and Maps plan)")} checked={!!b.partLabels} onChange={(e) => updateBoundary(b.id, { partLabels: e.target.checked })} />}{/* TASKS.csv #2673 — the parts' names as labels in the 3D view (hovering a part names it anyway) */}
              {(b.contourLevels || []).length > 0 && ( /* TASKS.csv #1466 / #1622 — a contour layer's labels in the 3D View */
                <Switch label={tr("Label index contours")} title={tr("Labels the index contours in StrixViewer and on the Maps plan (every fifth of a regular series, every chosen level); the others are drawn fainter.")}
                  checked={b.contourLabels !== false} onChange={(e) => updateBoundary(b.id, { contourLabels: e.target.checked })} />
              )}
            </AdvancedFold>
          </div>
        );
      })}
    </div>
  );
}

export function ClaimsPane({ project, terrain, list, boundarySource, setBoundarySource, input, importClaims, notice, updateBoundary, removeBoundary, claimStatusColor }) {
  return (
    <div data-tiles="" className="tl-bare">
      <ImportCard {...{ project, boundarySource, setBoundarySource, input }} onFiles={importClaims} Icon={Flag} label={tr("Import claims…")} 
        info={<InfoButton title={tr("Mineral claims / tenure")} text={tr("Import claims (.ply, DXF, shapefile, GeoPackage, KML/KMZ, GPX, GeoJSON), one per feature: tenure number, status, expiry, area; status sets the colour. A stated CRS is reprojected; none (or .ply, DXF) is taken as the project's: check where it lies.")} />} />
      <PaneNotice n={notice} />
      {list.length === 0 && <div className="tl-card"><Note>{tr("No claims imported yet.")}</Note></div>}
      {list.map((c) => {
        const a = areaOf(c, project);
        return (
          <div key={c.id} className="tl-card mp-card" data-claim-card={c.id}>
            <div className="mp-head">
              <Swatch small value={c.color || claimStatusColor(c.status)} label={tr("Colour")} onChange={(color) => updateBoundary(c.id, { color })} />
              <input className="mp-rename" value={c.name} aria-label={tr("Name")} onChange={(e) => updateBoundary(c.id, { name: e.target.value })} />
            </div>
            <Over label={tr("Tenure #")}><input className="tl-in" value={c.tenureNumber || ""} placeholder={tr("e.g. the tenure or tenement number")} /* #2465 — not a BC-style number everywhere */ onChange={(e) => updateBoundary(c.id, { tenureNumber: e.target.value })} /></Over>
            <PickBox label={tr("Status")} value={c.status || "active"} onChange={(status) => updateBoundary(c.id, { status, color: claimStatusColor(status) })} options={[["active", tr("Active")], ["pending", tr("Pending")], ["expired", tr("Expired")]]} />
            <Row label={tr("Expiry")}><input type="date" className="tl-in" value={c.expiryDate || ""} onChange={(e) => updateBoundary(c.id, { expiryDate: e.target.value })} /></Row>
            <Row as="div" label={tr("Area")}><b>{a.ground ? tr("{v} ha on the ground ({g} ha on the map grid)", { v: a.ground, g: a.grid }) : tr("{v} ha", { v: a.grid })}</b></Row>
            <Squares items={tools(c, tr("Remove claim \"{name}\"", { name: c.name }), async () => { if (await askConfirm(tr("Remove claim \"{name}\"?", { name: c.name }))) removeBoundary(c.id); }, updateBoundary)} />
            <AdvancedFold summary={tr("Fine-tune…")} note={lie(c)} style={{ marginBottom: 0 }} data-fine-tune={`claim-${c.id}`}><OnGround b={c} terrain={terrain} updateBoundary={updateBoundary} /></AdvancedFold>
          </div>
        );
      })}
    </div>
  );
}

export function WebLayersPane({ onAdd, onMacrostrat, no = null }) { // no: why it cannot be used here (TASKS.csv #5304)
  return (
    <div data-tiles="" className="tl-bare">
      <div className="tl-card">
        <div className="mp-beside">
          <button className="gs-btn gs-btn--primary" style={{ flex: 1, justifyContent: "center" }} disabled={!!no} aria-describedby={no ? "web-layers-no" : undefined} onClick={onAdd}><Globe size={16} /> {tr("Add web layer (WMS / WFS)…")}</button>
          <InfoButton title={tr("Web layers")} text={tr("Add a layer from an OGC service URL, as in QGIS: a WMS layer (bedrock geology, airborne mag) as a raster drape, a WFS layer (claims) as a Map layer or boundary lines.")} />
        </div>
        {/* TASKS.csv #2005 — Macrostrat's world geologic map (CC BY 4.0) for the project area, and the units at its centre */}
        <button className="gs-btn gs-btn--block tl-btn" onClick={onMacrostrat} title={tr("Macrostrat's compilation of geologic maps (CC BY 4.0) for the project area, and the map units at its centre with their original maps")} disabled={!!no} aria-describedby={no ? "web-layers-no" : undefined}><Globe size={14} /> {tr("Macrostrat geology…")}</button>
        {no && <div id="web-layers-no" className="cp-warn">{no}</div>}
      </div>
    </div>
  );
}
