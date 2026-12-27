// TASKS.csv #5689 — 3D Modelling's side panel, the Model part: what was built or imported (the generated surfaces) and the domains (moved from ModellingSidebar.jsx as they were)
import React from "react";
import { lazyPart } from "../../lib/lazyModal.jsx";
import { isStaleStamp } from "../../lib/layerStamp.js";
import { t as tr } from "../../lib/i18n.js";
import { Box, ChevronDown, ChevronUp, Eye, EyeOff, GitFork, Maximize2, Ruler, ShieldAlert, X } from "../../components/icons.js";
import { activateOnKey, iconAction } from "../../lib/a11y.js";
import AssayStaleBadge from "../../components/AssayStaleBadge.jsx";
import DrawnWrongNote from "../../components/DrawnWrongNote.jsx"; // TASKS.csv #5393
import { ClipToBoundary, CrossCutting, DomainBody, DomainIntro, ImportSolid, LithoStale, said, surfaceActs, ExportMesh, ImportSolidInput, LinkOutlines, OffsetCopy, SupportColours, SurfaceParams, SurfaceSculpt, SurfaceVersions, SurfaceVolume, TypeAndRelations, VeinSolid, canOffset } from "./ModelCardParts.jsx"; // TASKS.csv #5689

const StopeRunRows = lazyPart(() => import("./StopeRunRows.jsx")); // TASKS.csv #1968; #3961: lazy (mine design only)

export default function ModellingModelPart(props) {
  const {
    addDomain, askPrompt, basicTools, boundaries, confirmRemoveSurface, deleteDomain, domains, expandedDomainId, expandedSurfaceId,
    expandedSurfaceVolume, goToModule, implicitSurfaces, importSolidRef, lithoNow, removeImplicitSurface,
    runTopologyCheck, setExpandedDomainId, setExpandedSurfaceId, setSurfaceQueryOpen,
    setSurfaceSolidsOpen, setToolPane, showSurfaces, staleSurfaces, stopeSurfaces, surfaceLabels, surfaceLineageInfo, surfaceSolidsOpen,
    toggleImplicitSurface, topologyBusy, zoomToImplicitSurface,
  } = props, acts = surfaceActs(props);
  return <>
        <div className="ge-section-label" style={{ marginTop: 16 }}>{tr("Generated surfaces")}</div>
        {/* TASKS.csv #146 — query the generated surfaces rather than only look at them: how far is each
            hole from this surface, where does it pierce it, and how many downhole metres sit inside it.
            Lives here because every one of those questions is about a surface in this list. */}
        <button
          onClick={() => setSurfaceQueryOpen(true)}
          disabled={!implicitSurfaces.length}
          className="gs-btn gs-btn--block" style={{ marginBottom: 8, opacity: implicitSurfaces.length ? 1 : 0.5, cursor: implicitSurfaces.length ? "pointer" : "default" }}
          title={tr("Distance-to-surface / point-in-domain report — closest approach and pierce depths for every hole, downhole metres inside a closed shell, and a single-point distance/inside query")}
        ><Ruler size={14} />{" "}{tr("Distance / inside query…")}</button>
        {/* TASKS.csv #148 — overlay an imported solid (pit shell, stope design, someone else's
            wireframe) alongside the generated ones for an as-built vs. as-planned check. Sits in this
            section, not in a separate one, because an imported solid IS an entry in the list below —
            it gets the same show/hide, remove, query and export controls with no parallel code path. */}
        <ImportSolid
          onClick={() => importSolidRef.current?.click()}
          className="gs-btn gs-btn--block" style={{ marginBottom: 8 }}
        ><Box size={14} />{" "}{said().importSolid}</ImportSolid>
        {/* TASKS.csv #802 — solid blocks (unit volumes / a block model) from the surfaces in this list */}
        <button
          onClick={() => setSurfaceSolidsOpen((v) => !v)}
          disabled={!implicitSurfaces.length}
          aria-expanded={surfaceSolidsOpen}
          className="gs-btn gs-btn--block" style={{ marginBottom: 8, opacity: implicitSurfaces.length ? 1 : 0.5, cursor: implicitSurfaces.length ? "pointer" : "default" }}
          title={implicitSurfaces.length ? tr("Fill a grid of blocks with the units these surfaces bound (open: unit tops; closed: solids), then add them as closed solids or a block model") : tr("Build or import a surface first: an explicit surface, an implicit model or an imported solid.") /* TASKS.csv #863 */}
        ><Box size={14} />{" "}{said().blocks}</button>
        {/* TASKS.csv #570 — explicit wireframe from outlines drawn on sections */}
        <LinkOutlines p={props} />
        {/* TASKS.csv #859 — vein solid from two surfaces */}
        <VeinSolid p={props} />
        <ImportSolidInput p={props} />
        {/* TASKS.csv #90 — topological relationship checking. #83 let a surface DECLARE that it sits
            below / above / must not cross another one, but nothing ever checked the geometry against
            those declarations, so a run could produce a well-triangulated surface that cuts straight
            through a unit it is declared to sit under and the app said nothing. This is the checker:
            mesh-mesh intersection plus a vertical sidedness test (src/lib/topology.js), reported into
            the same notices/toast stream every modelling run already uses. */}
        <button
          onClick={runTopologyCheck}
          disabled={!implicitSurfaces.length || topologyBusy}
          className="gs-btn gs-btn--block" style={{ marginBottom: 8, opacity: implicitSurfaces.length && !topologyBusy ? 1 : 0.5, cursor: implicitSurfaces.length && !topologyBusy ? "pointer" : "default" }}
          title={tr("Check the generated surfaces against their declared relationships (expand a row to declare one): wrong crossings, the wrong side of a surface, contacts folding over themselves.")}
        ><ShieldAlert size={14} /> {topologyBusy ? said().checking : said().check}</button>
        {implicitSurfaces.length === 0 && (
          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 10, lineHeight: 1.4 }} title={tr("Generated surfaces save with the project, so a reported volume or tonnage can be reproduced.")}>{tr("None yet: build one with Implicit surface, Explicit surface or Grade shell above, or link section outlines into a solid.")}{/* #1694 — an instruction, not changelog notes */}</div>
        )}
        <StopeRunRows stopes={stopeSurfaces} onShow={showSurfaces} onOpen={() => { goToModule("minedesign"); setToolPane("stopes"); }} />{/* #1968 — one row per stope run */}
        {implicitSurfaces.filter((s) => s.type !== "stope").map((s) => {
          const expanded = expandedSurfaceId === s.id;
          const stale = staleSurfaces.get(s.id); // TASKS.csv #878
          return (
            <div key={s.id} data-surface-row={s.id} onContextMenu={(e) => acts.menu(e, s, { label: expanded ? tr("Close type & relationships") : `${tr("Type & relationships")}…`, onClick: () => setExpandedSurfaceId(expanded ? null : s.id) })}
              style={{ background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, marginBottom: 6 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 8px" }}>
                <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => toggleImplicitSurface(s.id)} aria-label={said().eye(surfaceLabels.get(s.id) ?? s.name)} aria-pressed={!!s.visible} style={{ cursor: "pointer", color: s.visible ? "var(--color-accent)" : "var(--color-text-disabled)" }}>{/* #2058 */}{s.visible ? <Eye size={14} /> : <EyeOff size={14} />}</div>
                <div style={{ flex: 1, minWidth: 0, fontSize: "var(--font-size-base)", color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={tr("{vertexCount} vertices, {faceCount} faces", { vertexCount: s.vertexCount, faceCount: s.faceCount })}>{surfaceLabels.get(s.id) ?? s.name}</div>
                {/* TASKS.csv #93 — version badge, only when this surface is actually part of a lineage,
                    so a project with no re-runs looks exactly as it did before. */}
                {(() => {
                  const info = surfaceLineageInfo.byId.get(s.id);
                  if (!info || info.lineage.length < 2) return null;
                  return (
                    <span
                      style={{ flexShrink: 0, fontSize: "var(--font-size-xs)", color: s.accepted ? "#20512f" : "var(--color-text-secondary)", background: s.accepted ? "#eaf3ec" : "#e8eaee", border: `1px solid ${s.accepted ? "#c6e0cb" : "var(--color-border)"}`, borderRadius: 4, padding: "1px 4px" }}
                      title={s.accepted ? tr("Version {v} of {lineage} — marked as the version you are working from (a record of your choice, not a validation of the run)", { v: info.index + 1, lineage: info.lineage.length }) : tr("Version {v} of {lineage} of this surface", { v: info.index + 1, lineage: info.lineage.length })}
                    >v{info.index + 1}/{info.lineage.length}{s.accepted ? " ✓" : ""}</span>
                  );
                })()}
                {isStaleStamp(s.params?.lithoStamp, lithoNow) && <LithoStale />}{/* #2388 */}
                <AssayStaleBadge params={s.params} />{/* TASKS.csv #3686 — a shell made from assays that have changed since (the badge reads the store itself) */}
                {/* TASKS.csv #83 — expand: the surface's geological type and relationships (#88 constraints, #90 topology) */}
                <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setExpandedSurfaceId(expanded ? null : s.id)} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} title={said().type}>
                  {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </div>
                <Maximize2 size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} {...iconAction(() => zoomToImplicitSurface(s.id), tr("Zoom to surface \"{name}\"", { name: s.name }))} />
                <X size={14} style={{ cursor: "pointer", color: "var(--color-danger-icon)", flexShrink: 0 }} {...iconAction(async () => { if (await confirmRemoveSurface(s)) removeImplicitSurface(s.id); }, tr("Remove surface \"{name}\"", { name: s.name }))} />
              </div>
              {stale && <div style={{ padding: "0 8px 6px", fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)" }}>{stale}</div>}
              <DrawnWrongNote of={s} />{/* #5393 */}
              {expanded && (
                <div style={{ padding: "0 8px 8px", borderTop: "1px solid var(--color-divider)", paddingTop: 8 }}>
                  {s.surfaceSupportCounts && <SupportColours s={s} p={props} />}
                  <TypeAndRelations s={s} p={props} />
                  <CrossCutting s={s} p={props} />
                  <SurfaceVolume s={s} p={props} />
                  {expandedSurfaceVolume && s.params && <SurfaceParams s={s} p={props} />}
                  <SurfaceSculpt s={s} p={props} />
                  {canOffset(s) && <OffsetCopy s={s} p={props} />}
                  {(boundaries || []).length > 0 && <ClipToBoundary s={s} p={props} />}
                  <SurfaceVersions s={s} p={props} />
                  <ExportMesh s={s} p={props} />
                </div>
              )}
            </div>
          );
        })}

        {(!basicTools || domains.length > 0) && (<>
        <div className="ge-section-label" style={{ marginTop: 16 }}>{said().domains}</div>
        <DomainIntro style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 8, lineHeight: 1.4 }} />
        {domains.length === 0 && (
          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 8, lineHeight: 1.4 }}>{tr("None yet.")}</div>
        )}
        {domains.map((d) => {
          const expanded = expandedDomainId === d.id;
          return (
            <div key={d.id} style={{ background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, marginBottom: 6 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 8px" }}>
                <GitFork size={14} style={{ color: "var(--color-text-secondary)", flexShrink: 0 }} />
                <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setExpandedDomainId(expanded ? null : d.id)} style={{ cursor: "pointer", flex: 1, minWidth: 0, fontSize: "var(--font-size-base)", color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={tr(d.constraints.length === 1 ? "{constraints} constraint" : "{constraints} constraints", { constraints: d.constraints.length })}>{d.name}</div>
                <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setExpandedDomainId(expanded ? null : d.id)} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }}>
                  {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </div>
                <X size={14} style={{ cursor: "pointer", color: "var(--color-danger-icon)", flexShrink: 0 }} {...iconAction(() => deleteDomain(d.id), said().deleteDomain(d.name))} />
              </div>
              {expanded && (
                <div style={{ padding: "0 8px 8px", borderTop: "1px solid var(--color-divider)", paddingTop: 8 }}>
                  <DomainBody d={d} p={props} />
                </div>
              )}
            </div>
          );
        })}
        <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => askPrompt("Domain name?", "", (name) => { if (name && name.trim()) setExpandedDomainId(addDomain(name.trim())); })} style={{ cursor: "pointer", padding: "8px 10px", background: "var(--color-bg-subtle)", border: "1px dashed var(--color-border-light)", borderRadius: 6, fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", textAlign: "center", marginBottom: 4 }}>{tr("+ Domain")}</div>
        </>)}
  </>;
}
