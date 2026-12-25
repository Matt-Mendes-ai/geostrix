// TASKS.csv #145 — the sculpt controls that appear inside a generated surface's expanded row.
//
// Presentational only: every piece of state and all of the geometry work lives in
// src/lib/useSculpt.js (which in turn calls the verified maths in src/lib/sculpt.js). Kept out of
// ViewerModule.jsx so that file grows by one JSX element rather than a hundred lines.
import React from "react";
import { Hand, Undo2, Check, X as XIcon } from "./icons.js";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import MoreFold from "./MoreFold.jsx"; // TASKS.csv #4090
import { fig } from "../lib/metreUnits.js"; // TASKS.csv #5334
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340
import { MetresNote } from "./MetresOnly.jsx";
import { volumeWithheld } from "../lib/paneSteps.js"; // TASKS.csv #5720

const num = (v, d = 1) => (v == null || !Number.isFinite(v) ? "—" : v.toLocaleString(undefined, { maximumFractionDigits: d }));

export default function SculptPanel({ surface, sculpt, pBtn, smallSel, bare = false }) {
  const active = sculpt.targetId === surface.id;
  const info = active ? sculpt.anchorInfo : null;
  const edits = surface.edits || [], noVolume = volumeWithheld(surface);

  return (
    <div style={{ marginTop: 10, borderTop: "1px solid var(--color-divider)", paddingTop: 8 }}>
      {!bare && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", marginBottom: 4 }}>{tr("Manual editing (sculpt)")}</div>}

      {/* Provenance, stated where the geologist works, not only in the export file. */}
      {surface.editCount > 0 && (
        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 5, padding: "6px 7px", marginBottom: 6, lineHeight: 1.45 }}>
          <strong>{tr("This surface has been hand-edited.")}</strong> {tr("{editCount} {v} after generation, so its parameters no longer describe it alone; every mesh export says so. Last edit {v2}", { editCount: surface.editCount, v: tr(surface.editCount === 1 ? "manual edit" : "manual edits"), v2: edits.length ? new Date(edits[edits.length - 1].at).toLocaleString() : "—" })}
          {edits.length > 0 && edits[edits.length - 1].kind === "piece" && <span>{" "}{tr("(a separate piece removed or split off).")}</span>/* TASKS.csv #3991 */}
          {edits.length > 0 && edits[edits.length - 1].kind !== "piece" && (
            <span>
              {" "}{tr("({v} m {v2}, {radiusM} m brush, {verticesMoved} vertices).", { v: num(edits[edits.length - 1].offsetM, 2), v2: edits[edits.length - 1].axis === "vertical" ? tr("vertical") : tr("along the normal"), radiusM: edits[edits.length - 1].radiusM, verticesMoved: edits[edits.length - 1].verticesMoved.toLocaleString() })}</span>
          )}
          {!noVolume && <>{" "}{tr("Cumulative volume change across all edits:")}{" "}
          <strong>
            {edits.length && edits[edits.length - 1].volumeAfterM3 != null && edits[0].volumeBeforeM3 != null // #3991: a piece edit on an open mesh has no volumes
              ? `${fig(`${edits[edits.length - 1].volumeAfterM3 - edits[0].volumeBeforeM3 >= 0 ? "+" : ""}${num(edits[edits.length - 1].volumeAfterM3 - edits[0].volumeBeforeM3, 0)}`)} m³`
              : "—"}
          </strong>{" "}{tr("from {v} m³ as generated. The volume and tonnage are the edited mesh's.", { v: fig(num(edits.length ? edits[0].volumeBeforeM3 : null, 0)) })}</>}</div>
      )}

      {!active && metresBlock() && <MetresNote />}
      {!active ? (
        <button className="gs-btn gs-btn--block" style={{ marginBottom: 0 }}
          onClick={() => sculpt.begin(surface.id)}
          disabled={!!sculpt.targetId || !!metresBlock()}
          title={tr("Locally correct this surface: click a point on it in the 3D view and nudge that patch, with a smooth falloff so the neighbours follow.")}
        ><Hand size={12} />{" "}{tr("Sculpt this surface")}</button>
      ) : (
        <div style={{ background: "#eef3fa", border: "1px solid #c3d3e8", borderRadius: 5, padding: "7px 8px" }}>
          <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text)", marginBottom: 6, lineHeight: 1.45 }}>
            {info
              ? <>{tr("Brush placed at")}{" "}<strong>{num(info.world.x, 1)} E / {num(info.world.y, 1)} N / {num(info.world.z, 1)} m</strong>{tr(". Click elsewhere on the surface to move it.")}</>
              : <>{tr("Click on this surface in the 3D view to place the brush.")}</>}
          </div>

          <label style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 6, marginBottom: 5 }}>
            <span style={{ width: 96, flexShrink: 0 }}>{tr("Brush radius (m)")}</span>
            <NumberInput min={0.1} step={1} allowEmpty value={sculpt.radius === "" || sculpt.radius == null ? null : sculpt.radius}
              onChange={(n) => sculpt.setRadius(n == null ? "" : String(n))} style={{ ...smallSel, width: 70 }} />
          </label>

          <label style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", display: "block", marginBottom: 5 }}>
            <span style={{ display: "block", marginBottom: 3 }}>{tr("Direction")}</span>
            <select value={sculpt.axis} onChange={(e) => sculpt.setAxis(e.target.value)} style={{ ...smallSel, width: "100%" }}>
              <option value="normal">{tr("Along the surface normal (outward positive)")}</option>
              <option value="vertical">{tr("Vertical / elevation (up positive)")}</option>
            </select>
          </label>

          <label style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
            <span style={{ width: 96, flexShrink: 0 }}>{tr("Offset (m)")}</span>
            <NumberInput step={0.5} allowEmpty value={sculpt.offset === "" || sculpt.offset == null ? null : sculpt.offset} disabled={!info}
              onChange={(n) => sculpt.setOffset(n == null ? "" : String(n))} style={{ ...smallSel, width: 70 }} />
          </label>
          <input
            type="range" min={-50} max={50} step={0.25} value={sculpt.offset} disabled={!info}
            onChange={(e) => sculpt.setOffset(e.target.value)}
            style={{ width: "100%", marginBottom: 6 }}
          />

          {info && (
            <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", lineHeight: 1.5, marginBottom: 6 }}>{/* TASKS.csv #4090 — the numbers in view, how they are made in the tooltips */}
              <span>{tr("{vertices} vertices under the brush.", { vertices: info.vertices.toLocaleString() })}</span>
              {!noVolume && <div style={{ marginTop: 3 }}>{tr("Live volume change:")}{" "}<strong style={{ color: info.dV === 0 ? "var(--color-text-secondary)" : "var(--color-text)" }}>
                  {fig(`${info.dV >= 0 ? "+" : ""}${num(info.dV, 0)}`)} m³
                </strong></div>}
              <MoreFold>{tr("{vertices} of {totalVertices} vertices under the brush ({triangles} triangles). Falloff is smooth to zero at the rim, so the patch bends rather than spiking. Brush built in {buildMs} ms.", { vertices: info.vertices.toLocaleString(), totalVertices: info.totalVertices.toLocaleString(), triangles: info.triangles.toLocaleString(), buildMs: info.buildMs })}{" "}{tr("(exact, not an estimate — computed over the affected triangles only)")}</MoreFold>
            </div>
          )}
          {info && info.flipped > 0 && (
            <div style={{ fontSize: "var(--font-size-xs)", color: "#8a3030", background: "#fbeeee", border: "1px solid #e6c4c4", borderRadius: 5, padding: "5px 6px", marginBottom: 6, lineHeight: 1.45 }}>
              <strong>{tr(info.flipped === 1 ? "{flipped} triangle is now inside out." : "{flipped} triangles are now inside out.", { flipped: info.flipped })}</strong>{" "}{tr("Reduce the offset or widen the radius: the patch went through the surface, so the volume and any tonnage are meaningless, though the mesh still reports watertight.")}</div>
          )}

          <div style={{ display: "flex", gap: 4 }}>
            <button className="gs-btn gs-btn--sm" style={{ flex: 1 }} onClick={sculpt.apply} disabled={!info || !sculpt.offset}
              title={tr("Commit this edit to the surface")}><Check size={12} />{" "}{tr("Apply")}</button>
            <button className="gs-btn gs-btn--sm" style={{ flex: 1 }} onClick={sculpt.cancelAnchor} disabled={!info}
              title={tr("Discard the preview and put the surface back")}>{tr("Discard")}</button>
            <button className="gs-btn gs-btn--sm" style={{ flex: 1 }} onClick={() => sculpt.undo(surface.id)} disabled={!sculpt.historyDepth}
              title={tr("Undo the last applied sculpt on this surface (session-local history)")}><Undo2 size={12} />{" "}{tr("Undo ({historyDepth})", { historyDepth: sculpt.historyDepth })}</button>
            <button className="gs-btn gs-btn--icon gs-btn--sm" onClick={sculpt.end}
              title={tr("Leave sculpt mode")}><XIcon size={12} /></button>
          </div>

          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 6, lineHeight: 1.45 }}>{tr("Undo lasts this session only: once saved, an edit is permanent.")}<MoreFold>{tr("Moving vertices keeps a watertight shell watertight and an open surface as open as it was. Undo lasts this session only: once saved, an edit is permanent (coordinates round to 1 cm). Deleting and pinning vertices or triangles is not available yet.")}</MoreFold></div>
        </div>
      )}
    </div>
  );
}
