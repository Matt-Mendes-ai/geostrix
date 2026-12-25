// TASKS.csv #3678 — sections along a bent line in the viewer: the list, the clicking of the line, and the sending of one to the section window (view only).
// Loaded on use. ctx(): the state viewer/sectionPayload.js builds a section from.
import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { settleBentCrs } from "../../lib/bentCrs.js";
import { X, Pencil, Scissors } from "../../components/icons.js";
import { useStore } from "../../lib/store.jsx";
import { openSectionWindow } from "../../lib/desktop.js";
import { bentSectionFrom } from "../../lib/sectionPath.js";
import { activateOnKey } from "../../lib/a11y.js";
import { notice } from "../../lib/notices.js";
import { t as tr } from "../../lib/i18n.js";

export async function openBentSection(s, ctx, { unitM, rlOffset, store, quiet = false }) {
  const projectKey = store.getProjectToken().key; // #5723 — taken before the waits
  const [{ makeSectionPayload }, { buildBentPayload }, { lithoPatternMap, withSectionPatterns }, { withLithoMeanings }] = await Promise.all([
    import("./sectionPayload.js"), import("./bentSectionPayload.js"), import("../../lib/lithoPatterns.js"), import("../../lib/sectionLegend.js")]);
  const c = ctx();
  const out = buildBentPayload(makeSectionPayload, c, s, { ...(s.scope || {}), numberKeys: [...(s.labels?.numbers?.left || []), ...(s.labels?.numbers?.right || [])] });
  if (!out) return null;
  const payload = { ...out, id: s.id, title: s.name, contacts: [], labels: s.labels || null, lithoUnits: [], section: { ...out.section, unitM }, rlOffset, ...(quiet ? { refreshOnly: true, ifOpen: true } : {}), projectKey };
  if (!store.isSameProject({ key: projectKey })) return null;
  return openSectionWindow(withLithoMeanings(withSectionPatterns(payload, lithoPatternMap(c.layers.litho, (v) => c.effectiveLabel("litho", v), c.legendLitho))));
}

// the list under Cross-sections; it also answers the open windows (buffer, numbers, Refresh) and sends them what Undo or a reprojection changed
const bentLine = () => tr("Bent line");

export function BentSectionList({ ctx, unitM, rlOffset, askConfirm, askPrompt }) {
  const store = useStore(), { bentSections, setBentSections, project } = store;
  // a line in another CRS than the project's (lib/bentCrs.js): moved or marked; one marked is not drawn, it would be in the wrong place
  const open = (s, quiet) => (s.crsOff || s.crsCheck ? null : openBentSection(s, ctx, { unitM: unitM(), rlOffset, store, quiet }));
  useEffect(() => {
    let live = true;
    settleBentCrs(bentSections, project?.epsg).then((next) => { if (live && next !== bentSections) setBentSections(next); });
    return () => { live = false; };
  }, [bentSections, project?.epsg]);
  const change = (s, patch) => { const next = { ...s, ...patch }; setBentSections((p) => p.map((x) => (x.id === s.id ? next : x))); return next; };
  const onStep = useRef(null);
  onStep.current = ({ id, corridor, numberLabels, refresh }) => {
    const s = bentSections.find((x) => x.id === id);
    if (!s) return;
    if (corridor != null) open(change(s, { corridor: Math.max(1, Math.min(5000, Number(corridor) || 0)) }));
    else if (numberLabels) open(change(s, { labels: numberLabels }));
    else if (refresh) open(s);
  };
  useEffect(() => {
    const on = (e) => onStep.current(e.detail || {});
    window.addEventListener("geostrix-section-step", on);
    return () => window.removeEventListener("geostrix-section-step", on);
  }, []);
  const before = useRef(bentSections);
  useEffect(() => {
    for (const s of bentSections) if (before.current !== bentSections && before.current.find((x) => x.id === s.id) !== s) open(s, true);
    before.current = bentSections;
  }, [bentSections]);
  const icon = (act, label) => ({ role: "button", tabIndex: 0, "aria-label": label, title: label, onClick: act, onKeyDown: activateOnKey });
  return bentSections.map((s) => { const del = tr("Delete section \"{name}\"", { name: s.name }); return (
    <div key={s.id} data-bent-row="" style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 8px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, marginBottom: 6 }}>
      <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => open(s)} style={{ cursor: "pointer", flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-base)" }}>
        <Scissors size={12} /><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</span>
        {s.crsOff && <span style={{ color: "var(--color-warn-text)", fontSize: "var(--font-size-xs)", flexShrink: 0 }}>{tr("other CRS")}</span>}
      </div>
      <Pencil size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} {...icon(() => askPrompt("Section name?", s.name, (name) => { if (name?.trim()) change(s, { name: name.trim() }); }), tr("Rename section \"{name}\"", { name: s.name }))} />
      <X size={14} style={{ cursor: "pointer", color: "var(--color-danger-icon)", flexShrink: 0 }} {...icon(async () => { if (await askConfirm(del)) setBentSections((p) => p.filter((x) => x.id !== s.id)); }, del)} />
    </div>
  ); });
}

// in the bar that shows while Draw section is on: start a bent line, finish it
export function BentLineButtons({ points, setPoints, corridor, ctx, unitM, rlOffset, done, setNotices, liveGroup, origin }) {
  const store = useStore(), { bentSections, setBentSections, project } = store;
  // the legs clicked so far, dashed on the plan (the last one follows the pointer: viewer/sectionLive.js)
  useEffect(() => {
    const root = liveGroup.current?.parent;
    if (!root || !(points?.length > 1)) return undefined;
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(p.x - origin.x, p.z - origin.z, -(p.y - origin.y)))),
      new THREE.LineDashedMaterial({ color: 0xe2a63c, dashSize: 6, gapSize: 4, depthTest: false }));
    line.computeLineDistances(); line.renderOrder = 999; line.name = "bentPreview";
    root.add(line);
    return () => { root.remove(line); line.geometry.dispose(); line.material.dispose(); };
  }, [points, liveGroup, origin]);
  if (!points) return <button data-btn-own="" type="button" data-bent-start="" className="gs-btn gs-btn--sm" style={{ marginLeft: 6 }} onClick={() => setPoints([])}>{bentLine()}</button>;
  const finish = () => {
    const r = bentSectionFrom(points, corridor, bentSections, bentLine(), project?.epsg);
    if (r.error === "sharp") { setNotices((p) => [...p, notice("Turn over 90°.")]); return; }
    if (!r.section) return;
    setBentSections((p) => [...p, r.section]);
    if (r.short) setNotices((p) => [...p, notice("Legs too short.")]);
    done();
    openBentSection(r.section, ctx, { unitM: unitM(), rlOffset, store });
  };
  return <button data-btn-own="" type="button" data-bent-done="" className="gs-btn gs-btn--sm" style={{ marginLeft: 6 }} disabled={points.length < 3} onClick={finish}>{tr("Done")} ({points.length})</button>;
}
