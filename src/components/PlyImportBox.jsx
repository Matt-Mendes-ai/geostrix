// TASKS.csv #5298 — a PLY point cloud's import choices (LidarImportBox's for a PLY): its size (metres assumed: a wrong unit shows at once), where a phone scan
// goes (up axis, centre, heading to true north) and how many points are drawn. The points are read in lidar.worker.js on Import.
import React, { useState } from "react";
import { t as tr } from "../lib/i18n.js";
import { cloudSize } from "../lib/ply.js";
import { CLOUD_TARGETS, CloudButtons } from "./LidarImportBox.jsx";
import { PickBox, UnitBox } from "./tileParts.jsx"; // #5948: in style A, in the Terrain panel
import { Note } from "./tileRows.jsx";

const fmt = (v) => (v >= 100 ? Math.round(v) : +v.toPrecision(2)).toLocaleString();

export default function PlyImportBox({ pending, busy, onImport, onCancel }) {
  const { file, info } = pending, h = info.header, b = info.sampleBox;
  // georeferenced coordinates (a drone or TLS export in a projected CRS) are large: taken as they are; a phone scan's are a few metres about 0
  const big = [...b.min, ...b.max].some((v) => Math.abs(v) > 1e4);
  const [placement, setPlacement] = useState(big ? "as-is" : "phone-y");
  const c0 = pending.centre || { x: 0, y: 0, z: 0 };
  const [centre, setCentre] = useState({ x: String(Math.round(c0.x)), y: String(Math.round(c0.y)), z: String(Math.round(c0.z)) });
  const [heading, setHeading] = useState("0");
  const [target, setTarget] = useState(100000);
  const [colourBy, setColourBy] = useState(h.hasColour ? "rgb" : "elevation");
  const size = cloudSize(b, placement).map(fmt).join(" × ");
  const nums = [centre.x, centre.y, centre.z, heading].map(Number);
  const ok = placement === "as-is" || nums.every(Number.isFinite);
  const text = (v) => (v == null ? "" : String(v));
  return (
    <div className="tl-card">
      <b className="mp-file">{file.name}</b>
      <Note>{tr(h.hasColour ? "PLY: {n} points with colour, about {size} m." : "PLY: {n} points, about {size} m.", { n: h.vertexCount.toLocaleString(), size })}</Note>
      <PickBox label={tr("Placement")} value={placement} onChange={setPlacement} options={[["phone-y", tr("Phone, Y up")], ["phone-z", tr("Phone, Z up")], ["as-is", tr("As in file")]]} />
      {placement !== "as-is" && <>
        <div className="tl-pair" role="group" aria-label={tr("Centre")}>
          {[["x", tr("Easting")], ["y", tr("Northing")], ["z", tr("Elevation")]].map(([k, name]) => <UnitBox key={k} label={name} value={centre[k]} onChange={(v) => setCentre((p) => ({ ...p, [k]: text(v) }))} />)}
          <UnitBox label={tr("Heading (°)")} value={heading} onChange={(v) => setHeading(text(v))} />
        </div>
        <Note>{tr("Dip directions need the right heading.")}</Note>
      </>}
      <PickBox label={tr("Points drawn")} value={String(target)} onChange={(v) => setTarget(Number(v))} options={CLOUD_TARGETS.map((v) => [String(v), tr("up to {n}", { n: v.toLocaleString() })])} />
      {h.hasColour && <PickBox label={tr("Colour by")} value={colourBy} onChange={setColourBy} options={[["rgb", tr("As scanned")], ["elevation", tr("Elevation")]]} />}
      <CloudButtons busy={busy} off={!ok} onCancel={onCancel}
        onImport={() => onImport({ ply: true, target, placement, colourBy, centre: { x: nums[0], y: nums[1], z: nums[2] }, headingDeg: placement === "as-is" ? 0 : nums[3] })} />
    </div>
  );
}
