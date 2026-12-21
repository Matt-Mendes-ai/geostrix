// TASKS.csv #5298 — a PLY point cloud's import choices (LidarImportBox's for a PLY): its size (metres assumed: a wrong unit shows at once), where a phone scan
// goes (up axis, centre, heading to true north) and how many points are drawn. The points are read in lidar.worker.js on Import.
import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import { t as tr } from "../lib/i18n.js";
import { cloudSize } from "../lib/ply.js";
import { CLOUD_TARGETS } from "./LidarImportBox.jsx";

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
  const row = { display: "flex", alignItems: "center", gap: 6, marginTop: 6 }, sel = { fontSize: "var(--font-size-sm)", flex: 1 }, num = { width: 0, flex: 1, fontSize: "var(--font-size-sm)" };
  const nums = [centre.x, centre.y, centre.z, heading].map(Number);
  const ok = placement === "as-is" || nums.every(Number.isFinite);
  return (
    <div style={{ border: "1px solid var(--color-border)", borderRadius: 6, padding: 8, marginTop: 8, fontSize: "var(--font-size-sm)", lineHeight: 1.45 }}>
      <div style={{ fontWeight: 600, marginBottom: 4, wordBreak: "break-all" }}>{file.name}</div>
      <div style={{ color: "var(--color-text-secondary)" }}>
        {tr(h.hasColour ? "PLY: {n} points with colour, about {size} m." : "PLY: {n} points, about {size} m.", { n: h.vertexCount.toLocaleString(), size })}
      </div>
      <div style={row}>{tr("Placement")}
        <select value={placement} onChange={(e) => setPlacement(e.target.value)} style={sel} aria-label={tr("Placement")}>
          <option value="phone-y">{tr("Phone, Y up")}</option>
          <option value="phone-z">{tr("Phone, Z up")}</option>
          <option value="as-is">{tr("As in file")}</option>
        </select>
      </div>
      {placement !== "as-is" && <>
        <div style={row}>{tr("Centre")}
          {["x", "y", "z"].map((k) => <input key={k} type="number" value={centre[k]} onChange={(e) => setCentre((p) => ({ ...p, [k]: e.target.value }))} style={num} aria-label={{ x: tr("Easting"), y: tr("Northing"), z: tr("Elevation") }[k]} />)}
        </div>
        <div style={row}>{tr("Heading (°)")}<input type="number" value={heading} onChange={(e) => setHeading(e.target.value)} style={num} aria-label={tr("Heading (°)")} /></div>
        <div style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)", marginTop: 4 }}>{tr("Dip directions need the right heading.")}</div>
      </>}
      <div style={row}>{tr("Points drawn")}
        <select value={target} onChange={(e) => setTarget(Number(e.target.value))} style={sel} aria-label={tr("Points drawn")}>
          {CLOUD_TARGETS.map((v) => <option key={v} value={v}>{tr("up to {n}", { n: v.toLocaleString() })}</option>)}
        </select>
      </div>
      {h.hasColour && <div style={row}>{tr("Colour by")}
        <select value={colourBy} onChange={(e) => setColourBy(e.target.value)} style={sel} aria-label={tr("Colour by")}>
          <option value="rgb">{tr("As scanned")}</option>
          <option value="elevation">{tr("Elevation")}</option>
        </select>
      </div>}
      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
        <button type="button" className="gs-btn gs-btn--primary" style={{ flex: 1, marginTop: 0 }} disabled={busy || !ok}
          onClick={() => onImport({ ply: true, target, placement, colourBy, centre: { x: nums[0], y: nums[1], z: nums[2] }, headingDeg: placement === "as-is" ? 0 : nums[3] })}>
          {busy ? <Loader2 size={14} className="spin" /> : null} {busy ? tr("Reading…") : tr("Import")}
        </button>
        <button type="button" className="gs-btn" style={{ marginTop: 0 }} disabled={busy} onClick={onCancel}>{tr("Cancel")}</button>
      </div>
    </div>
  );
}
