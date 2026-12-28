// TASKS.csv #1994 — what a lidar file holds (read from its header, no points yet) and what to make of it: a terrain from the
// ground-classified points, a thinned cloud in the 3D View, or both.
import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import { t as tr } from "../lib/i18n.js";
import { crsName } from "../lib/reproject.js";
import { copcLevelsWithin, COPC_POINT_BUDGET } from "../lib/lidar.js";
import { PickBox } from "./tileParts.jsx"; // #5948: in style A, in the Terrain panel
import { Note, Switch } from "./tileRows.jsx";

export const CLOUD_TARGETS = [25000, 50000, 100000, 200000];

export default function LidarImportBox({ pending, projectEpsg, busy, onImport, onCancel }) {
  const { file, info } = pending, h = info.header;
  const [wantTerrain, setWantTerrain] = useState(true);
  const [wantCloud, setWantCloud] = useState(true);
  const [target, setTarget] = useState(100000);
  const [cloudClasses, setCloudClasses] = useState("all");
  const [colourBy, setColourBy] = useState("elevation");
  const lv = info.kind === "COPC" ? copcLevelsWithin(info.nodes, COPC_POINT_BUDGET) : null;
  const n = (v) => Number(v).toLocaleString();
  const fileEpsg = info.crs.epsg;
  const read = [
    tr("{kind} {version}, point format {fmt}: {n} points, {mb} MB.", { kind: info.kind, version: h.version, fmt: h.pointFormat, n: n(h.pointCount), mb: (file.size / 1e6).toFixed(file.size < 1e6 ? 2 : 1) }),
    fileEpsg
      ? tr("Coordinate system: {name} (EPSG:{code}).", { name: info.crs.name || crsName(fileEpsg) || "?", code: fileEpsg })
      : tr("The file names no coordinate system: its coordinates are taken as the project's (EPSG:{code}).", { code: projectEpsg ?? "?" /* #4160 — none while the project's CRS is not chosen */ }),
    fileEpsg && projectEpsg && Number(fileEpsg) !== Number(projectEpsg) && tr("The points are reprojected into the project's EPSG:{code}.", { code: projectEpsg })];
  return (
    <div className="tl-card" role="group" aria-label={tr("Lidar point cloud import")}>
      <b className="mp-file">{file.name}</b>
      <Note>{read.filter(Boolean).join(" ")}</Note>
      {lv && <Note>{tr("A COPC file: the first {d} of its {levels} octree levels are read ({read} of {all} points), an even thinning over the whole area.", { d: lv.maxDepth + 1, levels: lv.levels, read: n(lv.points), all: n(lv.allPoints) })}</Note>}
      {info.kind === "LAZ" && h.pointCount > 2e7 && <Note>{tr("A LAZ file is decoded in full: about {s} s for this one on a recent desktop. A COPC copy would be read a level at a time.", { s: Math.round(h.pointCount / 1.2e6) })}</Note>}
      <Switch label={tr("Terrain from the ground points (class 2)")} checked={wantTerrain} onChange={(e) => setWantTerrain(e.target.checked)} />
      <Switch label={tr("Point cloud in StrixViewer")} checked={wantCloud} onChange={(e) => setWantCloud(e.target.checked)} />
      {wantCloud && (<>
        <PickBox label={tr("Points drawn")} value={String(target)} onChange={(v) => setTarget(Number(v))} options={CLOUD_TARGETS.map((v) => [String(v), tr("up to {n}", { n: n(v) })])} />
        <PickBox label={tr("Which points")} value={cloudClasses} onChange={setCloudClasses} options={[["all", tr("All (noise left out)")], ["ground", tr("Ground only")], ["nonground", tr("All but the ground (vegetation, buildings…)")]]} />
        <PickBox label={tr("Colour by")} value={colourBy} onChange={setColourBy} options={[["elevation", tr("Elevation")], ["intensity", tr("Intensity")], ["class", tr("Classification code")]]} />
        <Note>{tr("Each point is drawn as a symbol, like a survey reading: more points take longer to draw, and are saved with the project.")}</Note>
      </>)}
      <CloudButtons busy={busy} off={!wantTerrain && !wantCloud} onImport={() => onImport({ wantTerrain, wantCloud, target, cloudClasses, colourBy })} onCancel={onCancel} />
    </div>
  );
}

export const CloudButtons = ({ busy, off, onImport, onCancel }) => (
  <div className="mp-beside">
    <button type="button" className="gs-btn gs-btn--primary tl-btn" style={{ flex: 1 }} disabled={busy || off} onClick={onImport}>{busy ? <Loader2 size={14} className="spin" /> : null} {busy ? tr("Reading…") : tr("Import")}</button>
    <button type="button" className="gs-btn tl-btn" disabled={busy} onClick={onCancel}>{tr("Cancel")}</button>
  </div>
);
