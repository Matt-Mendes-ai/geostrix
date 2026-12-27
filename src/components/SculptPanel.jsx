// TASKS.csv #145 — the sculpt controls that appear inside a generated surface's expanded row.
//
// Presentational only: every piece of state and all of the geometry work lives in
// src/lib/useSculpt.js (which in turn calls the verified maths in src/lib/sculpt.js). Kept out of
// ViewerModule.jsx so that file grows by one JSX element rather than a hundred lines.
// TASKS.csv #5779 group 17 (Matt, 2026-12-27: "build all five as drawn") — what was edited in an amber box with the rest under Details; while sculpting: where the brush is, the push, two boxes and the slider, the volume change, Apply, then Discard, Undo and Done.
import React from "react";
import { Check, Crosshair, Hand, RotateCcw, Undo2 } from "./icons.js";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import MoreFold from "./MoreFold.jsx"; // TASKS.csv #4090
import { fig } from "../lib/metreUnits.js"; // TASKS.csv #5334
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340
import { MetresNote } from "./MetresOnly.jsx";
import { RightMark } from "./foldMarks.jsx";
import { Squares, StepBox } from "./tileParts.jsx";
import { Segmented } from "./toolParts.jsx";
import { volumeWithheld } from "../lib/paneSteps.js"; // TASKS.csv #5720

const num = (v, d = 1) => (v == null || !Number.isFinite(v) ? "—" : v.toLocaleString(undefined, { maximumFractionDigits: d }));
const signed = (v) => `${fig(`${v >= 0 ? "+" : ""}${num(v, 0)}`)} m³`, ltr = (x) => <bdi dir="ltr">{x}</bdi>;
const small = { fontSize: "var(--font-size-xs)", lineHeight: 1.45 }, typed = (v) => (v === "" || v == null ? null : v), text = (set) => (n) => set(n == null ? "" : String(n));
const Line = ({ name, title, children }) => <div className="tl-line" title={title}><span>{name}</span><b>{ltr(children)}</b></div>;

// Provenance, stated where the geologist works, not only in the export file: the count and the change in view, all of it under Details
function Edited({ surface, noVolume }) {
  const edits = surface.edits || [], last = edits[edits.length - 1];
  const change = edits.length && last.volumeAfterM3 != null && edits[0].volumeBeforeM3 != null ? signed(last.volumeAfterM3 - edits[0].volumeBeforeM3) : "—"; // #3991: a piece edit on an open mesh has no volumes
  return (
    <div style={{ ...small, color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 6, padding: "6px 8px" }}>
      <b>{tr("Edited by hand")}</b>
      <Line name={tr("Edits")}>{surface.editCount.toLocaleString()}</Line>
      {!noVolume && <Line name={tr("Volume change")}>{change}</Line>}
      <MoreFold className="tl-more" summary={<><RightMark /><span>{tr("Details")}</span></>}>
        {tr("{editCount} {v} after generation, so its parameters no longer describe it alone; every mesh export says so. Last edit {v2}", { editCount: surface.editCount, v: tr(surface.editCount === 1 ? "manual edit" : "manual edits"), v2: last ? new Date(last.at).toLocaleString() : "—" })}
        {last?.kind === "piece" && <span>{" "}{tr("(a separate piece removed or split off).")}</span>/* TASKS.csv #3991 */}
        {last && last.kind !== "piece" && <span>{" "}{tr("({v} m {v2}, {radiusM} m brush, {verticesMoved} vertices).", { v: num(last.offsetM, 2), v2: last.axis === "vertical" ? tr("vertical") : tr("along the normal"), radiusM: last.radiusM, verticesMoved: last.verticesMoved.toLocaleString() })}</span>}
        {!noVolume && <>{" "}{tr("Cumulative volume change across all edits:")}{" "}<strong>{change}</strong>{" "}{tr("from {v} m³ as generated. The volume and tonnage are the edited mesh's.", { v: fig(num(edits.length ? edits[0].volumeBeforeM3 : null, 0)) })}</>}
      </MoreFold>
    </div>
  );
}

function Brush({ surface, sculpt, noVolume }) {
  const info = sculpt.anchorInfo, move = tr(". Click elsewhere on the surface to move it.").replace(/^[.\s]+/, "");
  const under = info && `${tr("{vertices} of {totalVertices} vertices under the brush ({triangles} triangles). Falloff is smooth to zero at the rim, so the patch bends rather than spiking. Brush built in {buildMs} ms.", { vertices: info.vertices.toLocaleString(), totalVertices: info.totalVertices.toLocaleString(), triangles: info.triangles.toLocaleString(), buildMs: info.buildMs })}${noVolume ? "" : ` ${tr("(exact, not an estimate — computed over the affected triangles only)")}`}`;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
      {info ? <div style={{ ...small, display: "flex", alignItems: "center", gap: 6, color: "var(--color-text-secondary)" }} title={noVolume ? `${move} ${under}` : move}><Crosshair size={13} style={{ flexShrink: 0 }} />{ltr(`${num(info.world.x, 1)} E / ${num(info.world.y, 1)} N / ${num(info.world.z, 1)} m`)}</div>
        : <div style={{ ...small, color: "var(--color-text-muted)" }}>{tr("Click the surface in the 3D view.")}</div>}
      <Segmented fill label={tr("Push")} value={sculpt.axis} onChange={sculpt.setAxis} options={[["normal", tr("Outward"), tr("Along the surface normal (outward positive)")], ["vertical", tr("Up"), tr("Vertical / elevation (up positive)")]]} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(110px, 100%), 1fr))", gap: 8, alignItems: "end" }}>{/* one under the other at 220 px */}
        <StepBox label={tr("Brush (m)")} title={tr("Brush radius (m)")} min={0.1} allowEmpty value={typed(sculpt.radius)} onChange={text(sculpt.setRadius)} />
        <StepBox label={tr("Offset (m)")} min={-Infinity} allowEmpty value={typed(sculpt.offset)} disabled={!info} onChange={text(sculpt.setOffset)} />
      </div>
      <input type="range" min={-50} max={50} step={0.25} value={sculpt.offset} disabled={!info} aria-label={tr("Offset (m)")} onChange={(e) => sculpt.setOffset(e.target.value)} style={{ width: "100%", margin: 0 }} />
      {info && !noVolume && <div style={{ fontSize: "var(--font-size-base)" }}><Line name={tr("Volume change")} title={under}>{signed(info.dV)}</Line></div>}
      {info && info.flipped > 0 && (
        <div style={{ ...small, color: "var(--color-danger-fg)", background: "color-mix(in srgb, var(--color-danger-fg) 8%, var(--color-bg))", border: "1px solid color-mix(in srgb, var(--color-danger-fg) 30%, var(--color-bg))", borderRadius: 6, padding: "5px 7px" }}>
          <strong>{tr(info.flipped === 1 ? "{flipped} triangle is now inside out." : "{flipped} triangles are now inside out.", { flipped: info.flipped })}</strong>{" "}{tr("Reduce the offset or widen the radius: the patch went through the surface, so the volume and any tonnage are meaningless, though the mesh still reports watertight.")}</div>
      )}
      <button type="button" className="gs-btn gs-btn--primary gs-btn--block" style={{ justifyContent: "center", marginBottom: 0 }} onClick={sculpt.apply} disabled={!info || !sculpt.offset} title={tr("Commit this edit to the surface")}><Check size={14} />{tr("Apply")}</button>
      <Squares items={[
        { id: "discard", Icon: RotateCcw, label: tr("Discard"), title: tr("Discard the preview and put the surface back"), onClick: sculpt.cancelAnchor, disabled: !info },
        { id: "undo", Icon: Undo2, label: tr("Undo"), title: `${tr("Undo ({historyDepth})", { historyDepth: sculpt.historyDepth })}: ${tr("Undo the last applied sculpt on this surface (session-local history)")}`, onClick: () => sculpt.undo(surface.id), disabled: !sculpt.historyDepth },
        { id: "done", Icon: Check, label: tr("Done"), title: tr("Leave sculpt mode"), onClick: sculpt.end },
      ]} />
      <div style={{ ...small, color: "var(--color-text-muted)" }} title={tr("Moving vertices keeps a watertight shell watertight and an open surface as open as it was. Undo lasts this session only: once saved, an edit is permanent (coordinates round to 1 cm). Deleting and pinning vertices or triangles is not available yet.")}>{tr("Undo lasts this session only.")}</div>
    </div>
  );
}

export default function SculptPanel({ surface, sculpt, bare = false }) {
  const noVolume = volumeWithheld(surface);
  return (
    <div style={{ marginTop: 10, borderTop: "1px solid var(--color-divider)", paddingTop: 8, display: "flex", flexDirection: "column", gap: 8 }}>
      {!bare && <b style={{ fontSize: "var(--font-size-base)", color: "var(--color-text)" }}>{tr("Sculpt")}</b>}
      {surface.editCount > 0 && <Edited surface={surface} noVolume={noVolume} />}
      {sculpt.targetId === surface.id ? <Brush surface={surface} sculpt={sculpt} noVolume={noVolume} /> : <>
        {metresBlock() && <MetresNote />}
        <button className="gs-btn gs-btn--block" style={{ marginBottom: 0 }}
          onClick={() => sculpt.begin(surface.id)}
          disabled={!!sculpt.targetId || !!metresBlock()}
          title={tr("Locally correct this surface: click a point on it in the 3D view and nudge that patch, with a smooth falloff so the neighbours follow.")}
        ><Hand size={12} />{" "}{tr("Sculpt this surface")}</button>
      </>}
    </div>
  );
}
