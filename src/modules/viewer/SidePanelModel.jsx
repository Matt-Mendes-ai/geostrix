// TASKS.csv #5689 — 3D Modelling's side panel, the Model tab of the three-tab trial: what was built or imported as one-line rows in groups; a row opens its card (volume, tonnage and
// five buttons), and everything else is one press further, in place of the card. Add and Check stay at the foot. The parts are those of today's panel (ModelCardParts.jsx).
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Box, ChevronDown, ChevronRight, Combine, Download, Ellipsis, Eye, EyeOff, GitFork, ListFilter, Palette, Plus, ShieldCheck, Trash2, X, ZoomIn } from "../../components/icons.js";
import AssayStaleBadge from "../../components/AssayStaleBadge.jsx";
import DrawnWrongNote from "../../components/DrawnWrongNote.jsx";
import { confirmDestructive } from "../../lib/confirmDestructive.js";
import { isMetricProjectedEpsg } from "../../lib/crsDefs.js";
import { PRECIOUS_METALS } from "../../lib/geochemColumns.js";
import { t as tr } from "../../lib/i18n.js";
import { isStaleStamp } from "../../lib/layerStamp.js";
import { lazyModal, lazyPart } from "../../lib/lazyModal.jsx";
import { smallSel } from "../../lib/sidebarStyles.js";
import { useStore } from "../../lib/store.jsx";
import { surfaceBaseLook } from "../../lib/surfaceStyle.js";
import { useMenuKeys } from "../../lib/useMenuKeys.js";
import { SOLID_SURFACE_TYPES } from "../../lib/viewer/modelHelpers.js";
import { bigFigure, isSolid, rangeOf, versionRows, volumeState } from "../../lib/viewer/surfaceCard.js";
import { ClipToBoundary, CrossCutting, DomainBody, DomainIntro, ExportMesh, ImportSolid, ImportSolidInput, LithoStale, OffsetCopy, SupportColours, SurfaceParams, SurfaceSculpt, SurfaceVersions, SurfaceVolume, TypeAndRelations, canOffset, said, surfaceActs, volumeTitle } from "./ModelCardParts.jsx";

const ClosureNote = lazyPart(() => import("./ClosureNote.jsx"));
const NarrowRangeNote = lazyPart(() => import("../../components/NarrowRangeNote.jsx"));
const StopeRunRows = lazyPart(() => import("./StopeRunRows.jsx"));
const UnmeasuredChoice = lazyPart(() => import("../../components/UnmeasuredChoice.jsx"));
const SurfaceTonnage = lazyModal(() => import("./SurfaceTonnage.jsx"));
const own = () => ({ more: tr("More"), remove: tr("Remove"), hide: tr("Hide"), show: tr("Show"), versions: tr("Versions"), zoom: tr("Zoom"), exp: tr("Export"), clip: tr("Clip"), models: tr("Block models"), none: tr("None yet"), clear: tr("Clear selection"), filter: tr("Filter"), add: tr("Add"), picked: (n) => tr("{n} selected", { n }) });
const FILTER_FROM = 15, FOLD_FROM = 8; // rows: a filter box, and groups that fold

// Five squares in one row, a symbol over one word; when a word would not fit (220 px, Larger text, another language) they go on two rows, each as wide as its word: a word is never cut
export function Squares({ items }) {
  const box = useRef(null), [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const el = box.current, fit = () => { const w = el.clientWidth, word = [...el.querySelectorAll("span")].reduce((a, s) => Math.max(a, s.offsetWidth), 0) + 6; if (w) setNarrow(word > (w - 4 * (items.length - 1)) / items.length); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  });
  return (
    <div ref={box} className={narrow ? "sp-squares sp-squares--wrap" : "sp-squares"}>
      {items.map(({ id, Icon, label, title, onClick }) => <button key={id} type="button" data-btn-own="" data-square={id} title={title} aria-label={title} onClick={onClick}><Icon size={20} strokeWidth={1.8} /><span>{label}</span></button>)}
    </div>
  );
}

function EyeButton({ on, name, onClick }) {
  return <button type="button" data-btn-own="" className="sp-row-icon" aria-pressed={on} aria-label={said().eye(name)} title={on ? own().hide : own().show} onClick={onClick}>{on ? <Eye size={15} /> : <EyeOff size={15} />}</button>;
}
// one line: a mark, the name (press: its card), what is wrong with it, the eye
function Row({ mark, name, title, open, picked, onOpen, onMenu, extra = null, eye = null }) {
  return (
    <div className={`sp-row${open ? " sp-row--open" : ""}${picked ? " sp-row--picked" : ""}`} onContextMenu={onMenu}>
      <button type="button" data-btn-own="" className="sp-row-name" aria-expanded={open} title={title} onClick={onOpen}>{mark}<span dir="auto">{name}</span></button>
      {extra}{eye}
    </div>
  );
}
const Square = ({ colour }) => <i className="sp-swatch" style={{ background: colour }} />;

const WHY = { mesh: "No volume", crs: "No volume: set a metre CRS", samples: "No volume", one: "No volume", far: "No volume (far from the logs)", radius: "Closed at the search radius: no volume.", open: "Open: no volume", inside: "No volume (no inside)" };
function Figures({ s, p, onWhy }) {
  const { expandedSurfaceVolume: vol, implicitMeshesRef, layers, project, setSurfaceDensity, tracesRef } = p;
  const state = volumeState(s, vol, isMetricProjectedEpsg(project?.epsg) === true, !!implicitMeshesRef.current[s.id]?.geometry), ok = state === "ok", mean = s.params?.meanGradeInShell;
  return <>
    {s.params?.shellOf && <NarrowRangeNote of={s} />}
    {ok || state === "wait" ? <div className="sp-kv"><span>{tr("Volume")}</span>{state === "wait" ? <b>…</b> : <b dir="ltr" title={volumeTitle(vol)}>{bigFigure(vol.volumeM3, "m³")}{vol.unchecked && ` (${said().unchecked})`}</b>}</div>
      : <div className="sp-kv"><button type="button" data-btn-own="" className="sp-link" onClick={onWhy}>{tr(WHY[state])}</button></div>}
    {ok && vol.componentCount > 1 && <div className="sp-kv"><span /><button type="button" data-btn-own="" className="sp-link" onClick={onWhy}>{said().bodies(vol.componentCount)}</button></div>}
    {mean != null && ["ok", "open", "inside"].includes(state) && <><div className="sp-kv"><span>{tr("Mean grade")}</span><b dir="ltr">{Number(mean.toPrecision(4)).toLocaleString()} {PRECIOUS_METALS.has(s.params.element) && s.params.unit === "ppm" ? "g/t" : s.params.unit}</b></div><div className="sp-warn">{tr("Not a resource estimate.")}</div></>}
    {ok && <SurfaceTonnage card s={s} volumeM3={vol.volumeM3} sgRows={layers.sg} traces={tracesRef.current} geometry={implicitMeshesRef.current[s.id]?.geometry} onDensity={(d, from) => setSurfaceDensity(s.id, d, from)} smallSel={smallSel} />}
    {ok && s.closure === "artificial" && <ClosureNote type={s.type} params={s.params} />}
  </>;
}

export default function SidePanelModel({ p, active, foot, onForm }) {
  const {
    addDomain, askPrompt, basicTools, boundaries, deleteDomain, domains, expandedDomainId, expandedSurfaceId, exportImplicitSurface, goToModule, implicitMeshesRef,
    implicitSurfaces, importSolidRef, lithoNow, openRowMenu, outlineNames, removeImplicitSurface, runTopologyCheck, setCompareVersionsFor, setExpandedDomainId, setExpandedSurfaceId,
    setSolidToolsFor, setSurfaceSolidsOpen, setToolPane, showSurfaces, staleSurfaces, stopeSurfaces, surfaceLabels, surfaceLineageInfo,
    toggleImplicitSurface, topologyBusy, removeVoxel, voxelLegend, voxelMeshesRef, zoomToImplicitSurface, zoomToObject,
  } = p;
  const { voxelModels, updateVoxelModel } = useStore();
  const [page, setPage] = useState(null); // { id, name }: what is open in place of a surface's card
  const [openModel, setOpenModel] = useState(null), [filter, setFilter] = useState(""), [folded, setFolded] = useState({}), [older, setOlder] = useState({});
  const [picked, setPicked] = useState([]), last = useRef(null), list = useRef(null);
  const label = (s) => surfaceLabels.get(s.id) ?? s.name;
  const name = page?.id === expandedSurfaceId ? page?.name : null, go = (s, to) => setPage(to ? { id: s.id, name: to } : null);
  const was = useRef(null);
  useEffect(() => { // Back, or a page's first control, gets the focus the pressed button had
    if (was.current === name) return; const from = was.current; was.current = name;
    if (list.current?.contains(document.activeElement) || document.activeElement === document.body) list.current?.querySelector(name ? "[data-card-back]" : `[data-square="${from === "export" ? "export" : "more"}"]`)?.focus();
  }, [name]);
  const opened = useRef({}); // which cards were open: the one just opened comes fully into view, and stays there while its volume and buttons come in
  useEffect(() => {
    const w = opened.current, ids = { surface: expandedSurfaceId, model: openModel, domain: expandedDomainId }, kind = Object.keys(ids).find((k) => ids[k] !== (w[k] ?? null)) || (name !== w.name && "surface");
    opened.current = { ...ids, name };
    const row = kind && ids[kind] != null && list.current?.querySelector(`[data-card="${kind}"]`)?.parentElement; if (!row) return undefined;
    const into = () => row.scrollIntoView({ block: "nearest" }), ro = new ResizeObserver(into), stop = () => ro.disconnect(), own = ["wheel", "pointerdown", "keydown"];
    into(); ro.observe(row); const t = setTimeout(stop, 3000); own.forEach((k) => window.addEventListener(k, stop, { once: true, capture: true }));
    return () => { stop(); clearTimeout(t); own.forEach((k) => window.removeEventListener(k, stop, { capture: true })); };
  }, [expandedSurfaceId, openModel, expandedDomainId, name]);

  const mine = implicitSurfaces.filter((s) => s.type !== "stope"), ids = new Set(implicitSurfaces.map((s) => s.id)), chosen = picked.filter((id) => ids.has(id));
  const q = filter.trim().toLowerCase(), many = mine.length + voxelModels.length >= FILTER_FROM, hit = (n) => !many || !q || String(n).toLowerCase().includes(q);
  const rowsOf = (solid) => versionRows(mine.filter((s) => isSolid(s) === solid), surfaceLineageInfo.byId).filter(({ s, others }) => [s, ...others].some((x) => hit(label(x)) || x.id === expandedSurfaceId));
  const groups = [["surfaces", tr("Surfaces"), rowsOf(false)], ["solids", tr("Solids"), rowsOf(true)]];
  const isOpen = (key, n, holds) => !folded[key] || holds || n < FOLD_FROM;
  const unfolded = (r) => older[r.s.id] || r.others.some((x) => x.id === expandedSurfaceId);
  const order = groups.flatMap(([, , rows]) => rows.flatMap((r) => [r.s.id, ...(unfolded(r) ? r.others.map((x) => x.id) : [])]));

  const open = (e, s) => {
    if (e.shiftKey) { setPicked(rangeOf(order, last.current ?? expandedSurfaceId, s.id)); setExpandedSurfaceId(null); return; }
    if (e.ctrlKey || e.metaKey) { const now = chosen.length || expandedSurfaceId == null ? chosen : [expandedSurfaceId]; setPicked(now.includes(s.id) ? now.filter((x) => x !== s.id) : [...now, s.id]); last.current = s.id; setExpandedSurfaceId(null); return; }
    last.current = s.id; setPicked([]); setPage(null); setExpandedSurfaceId(expandedSurfaceId === s.id ? null : s.id);
  };
  const acts = surfaceActs(p), { rename, style, remove } = acts, words = said();
  const menu = (e, s) => acts.menu(e, s, { label: "Type & relationships…", onClick: () => { setExpandedSurfaceId(s.id); go(s, "type"); } });

  // More: what opens in place of the card. Only what this surface can use is listed
  const PAGES = {
    export: [said().exportMesh, (s) => <ExportMesh s={s} p={p} bare />],
    volume: [said().volume, (s) => <SurfaceVolume s={s} p={p} bare />],
    type: [said().type, (s) => <><TypeAndRelations s={s} p={p} /><CrossCutting s={s} p={p} /></>],
    versions: [own().versions, (s) => <SurfaceVersions s={s} p={p} bare />],
    sculpt: [tr("Manual editing (sculpt)"), (s) => <SurfaceSculpt s={s} p={p} bare />],
    offset: [said().offset, (s) => <OffsetCopy s={s} p={p} bare />],
    boundary: [tr("Clip to a boundary"), (s) => <ClipToBoundary s={s} p={p} />],
    support: [said().support, (s) => <SupportColours s={s} p={p} />],
    params: [said().params, (s) => <SurfaceParams s={s} p={p} bare />],
  };
  const lines = (s) => ["type", "volume", "versions", ...(s.surfaceSupportCounts ? ["support"] : []), "sculpt", ...(canOffset(s) ? ["offset"] : []), ...((boundaries || []).length ? ["boundary"] : []), ...(p.expandedSurfaceVolume && s.params ? ["params"] : [])];
  const more = (s) => <>
    <button type="button" data-btn-own="" className="sp-line" onClick={() => rename(s)}>{words.rename}</button>
    {lines(s).map((k) => <button key={k} type="button" data-btn-own="" className="sp-line" onClick={() => go(s, k)}>{PAGES[k][0]}<ChevronRight size={14} className="sp-flip" /></button>)}
    <button type="button" data-btn-own="" className="sp-line sp-line--remove" onClick={() => remove(s)}>{words.removeIt}</button>
  </>;
  const card = (s, versions) => (
    <div className="sp-card" data-card="surface">
      {name ? <>
        <button type="button" data-btn-own="" data-card-back="" className="sp-back" aria-label={tr("Back")} onClick={() => go(s, name === "more" || name === "export" ? null : "more")}><ChevronRight size={15} className="sp-flip-back" /><span>{name === "more" ? own().more : PAGES[name][0]}</span></button>
        {name === "more" ? more(s) : PAGES[name][1](s)}
      </> : <>
        <Figures s={s} p={p} onWhy={() => go(s, "volume")} />
        {versions && <div className="sp-kv">{versions}</div>}
        <Squares items={[
          { id: "zoom", Icon: ZoomIn, label: own().zoom, title: said().zoomTo, onClick: () => zoomToImplicitSurface(s.id) },
          { id: "style", Icon: Palette, label: tr("Style"), title: words.style, onClick: () => style(s) },
          { id: "export", Icon: Download, label: own().exp, title: said().exportMesh, onClick: () => go(s, "export") },
          { id: "clip", Icon: Combine, label: own().clip, title: words.solid, onClick: () => setSolidToolsFor(s) },
          { id: "more", Icon: Ellipsis, label: own().more, title: own().more, onClick: () => go(s, "more") }]} />
      </>}
    </div>
  );
  const surfaceRow = (s, versions) => {
    const on = expandedSurfaceId === s.id, info = surfaceLineageInfo.byId.get(s.id), stale = staleSurfaces.get(s.id);
    const v = info && info.lineage.length > 1 ? `v${info.index + 1}/${info.lineage.length}${s.accepted ? " ✓" : ""}` : null;
    return (
      <div key={s.id} data-surface-row={s.id}>
        <Row mark={<Square colour={s.style?.color || `#${(surfaceBaseLook(implicitMeshesRef.current[s.id]).color ?? 0xb4b4b4).toString(16).padStart(6, "0")}`} />} name={label(s)} title={label(s)} open={on} picked={chosen.includes(s.id)} onOpen={(e) => open(e, s)} onMenu={(e) => menu(e, s)}
          extra={<>
            {v && <button type="button" data-btn-own="" className="sp-badge" title={said().compare} onClick={() => setCompareVersionsFor(s.id)}>{v}</button>}
            {isStaleStamp(s.params?.lithoStamp, lithoNow) && <LithoStale />}
            <AssayStaleBadge params={s.params} /></>}
          eye={<EyeButton on={!!s.visible} name={label(s)} onClick={() => toggleImplicitSurface(s.id)} />} />
        {!on && versions && <div className="sp-under">{versions}</div>}
        {stale && <div className="sp-warn">{stale}</div>}<DrawnWrongNote of={s} />
        {on && card(s, versions)}
      </div>
    );
  };
  const head = (key, text, n, holds) => (n < FOLD_FROM ? <div className="sp-group">{text}</div>
    : <button type="button" data-btn-own="" className="sp-group" aria-expanded={isOpen(key, n, holds)} onClick={() => setFolded((f) => ({ ...f, [key]: !f[key] }))}>{text} <span>{n}</span>{isOpen(key, n, holds) ? <ChevronDown size={13} /> : <ChevronRight size={13} className="sp-flip" />}</button>);
  const surfaceGroup = ([key, text, rows]) => {
    const stopes = key === "solids" && stopeSurfaces.length > 0; if (!rows.length && !stopes) return null;
    const holds = rows.some((r) => [r.s, ...r.others].some((x) => x.id === expandedSurfaceId));
    return (
      <section key={key} aria-label={text}>{head(key, text, rows.length, holds)}
        {stopes && <StopeRunRows stopes={stopeSurfaces} onShow={showSurfaces} onOpen={() => { goToModule("minedesign"); setToolPane("stopes"); }} />}
        {isOpen(key, rows.length, holds) && rows.map((r) => (
          <React.Fragment key={r.s.id}>{surfaceRow(r.s, r.others.length > 0 && <button type="button" data-btn-own="" className="sp-link" aria-expanded={!!unfolded(r)} onClick={() => setOlder((o) => ({ ...o, [r.s.id]: !unfolded(r) }))}>{own().versions} ({r.others.length + 1})</button>)}
            {r.others.length > 0 && unfolded(r) && <div className="sp-older">{r.others.map((x) => surfaceRow(x))}</div>}
          </React.Fragment>))}
      </section>
    );
  };

  const models = voxelModels.filter((m) => hit(m.name) || m.id === openModel);
  const modelRow = (m) => {
    const on = openModel === m.id, eye = () => updateVoxelModel(m.id, { visible: m.visible === false });
    return (
      <div key={m.id} data-model-row={m.id}>
        <Row mark={<Box size={14} className="sp-mark" />} name={m.name} title={m.name} open={on} onOpen={() => setOpenModel(on ? null : m.id)} eye={<EyeButton on={m.visible !== false} name={m.name} onClick={eye} />}
          onMenu={(e) => openRowMenu(e, m.name, [{ label: m.visible === false ? "Show" : "Hide", onClick: eye }, { label: said().zoomTo, onClick: () => zoomToObject(voxelMeshesRef.current[m.id]) }, "-",
            { label: voxelLegend.title(), onClick: () => voxelLegend(m) }, { label: words.removeIt, onClick: () => removeVoxel(m) }])}
          extra={<AssayStaleBadge params={m.params} />} />
        <DrawnWrongNote of={m} />
        {on && <div className="sp-card" data-card="model">
          <div className="sp-kv"><span>{tr("Blocks")}</span><b>{(m.cells?.length || 0).toLocaleString()}</b></div>
          <label className="sp-kv"><span>{tr("Opacity")}</span><input type="range" min={0.1} max={1} step={0.05} value={m.opacity ?? 1} onChange={(e) => updateVoxelModel(m.id, { opacity: Number(e.target.value) })} style={{ width: 110 }} /></label>
          <UnmeasuredChoice model={m} onUpdate={updateVoxelModel} />{/* TASKS.csv #5863 */}
          <Squares items={[
            { id: "zoom", Icon: ZoomIn, label: own().zoom, title: said().zoomTo, onClick: () => zoomToObject(voxelMeshesRef.current[m.id]) },
            { id: "legend", Icon: Palette, label: tr("Legend"), title: voxelLegend.title(), onClick: () => voxelLegend(m) },
            { id: "remove", Icon: Trash2, label: own().remove, title: words.removeIt, onClick: () => removeVoxel(m) }]} />
        </div>}
      </div>
    );
  };
  const domainRow = (d) => (
    <div key={d.id}>
      <Row mark={<GitFork size={14} className="sp-mark" />} name={d.name} title={d.name} open={expandedDomainId === d.id} onOpen={() => setExpandedDomainId(expandedDomainId === d.id ? null : d.id)} />
      {expandedDomainId === d.id && <div className="sp-card" data-card="domain" style={{ paddingTop: 8 }}>
        {!d.constraints.length && <DomainIntro className="sp-note" />}
        <DomainBody d={d} p={p} />
        <button type="button" data-btn-own="" className="sp-line sp-line--remove" aria-label={said().deleteDomain(d.name)} onClick={() => deleteDomain(d.id)}>{own().remove}</button>
      </div>}
    </div>
  );

  const adds = [
    { label: said().importSolid, Of: ImportSolid, run: () => importSolidRef.current?.click() },
    { label: said().blocks, why: !implicitSurfaces.length && tr("Needs a surface"), run: () => setSurfaceSolidsOpen(true) },
    { label: said().link, why: !outlineNames.some((o) => !o.single) && tr("Needs an outline on two sections"), run: () => onForm("outlines") },
    { label: said().vein, why: implicitSurfaces.filter((x) => (!SOLID_SURFACE_TYPES.has(x.type) && x.type !== "stope") || x.type === "imported").length < 2 && tr("Needs two surfaces"), run: () => onForm("vein") },
    ...(!basicTools || domains.length ? [{ label: tr("Domain"), why: !implicitSurfaces.some((s) => s.type === "fault") && tr("Needs a fault surface"), run: () => askPrompt("Domain name?", "", (n) => { if (n?.trim()) setExpandedDomainId(addDomain(n.trim())); }) }] : []),
  ];
  const nothing = !implicitSurfaces.length && !voxelModels.length;
  return <>
    <div ref={list} className="sp-model" onKeyDown={(e) => { // up and down go through the rows, Escape leaves a page or a selection
      if (e.key === "Escape" && (name || chosen.length)) { e.stopPropagation(); if (name) setPage(name === "more" || name === "export" ? null : { id: expandedSurfaceId, name: "more" }); else setPicked([]); return; }
      if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !e.target.matches?.(".sp-row-name")) return;
      const all = [...list.current.querySelectorAll(".sp-row-name")]; e.preventDefault(); all[all.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
    }}>
      {many && <label className="sp-filter"><ListFilter size={14} /><input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={own().filter} aria-label={own().filter} /></label>}
      {groups.map(surfaceGroup)}
      {models.length > 0 && <section aria-label={own().models}>{head("models", own().models, models.length, openModel != null)}{isOpen("models", models.length, openModel != null) && models.map(modelRow)}</section>}
      {(!basicTools || domains.length > 0) && !nothing && <section aria-label={said().domains}>{head("domains", said().domains, domains.length, expandedDomainId != null)}
        {domains.length ? isOpen("domains", domains.length, expandedDomainId != null) && domains.map(domainRow) : <div className="sp-none">{own().none}</div>}</section>}
      {nothing && <div className="sp-none">{own().none}</div>}
    </div>
    <ImportSolidInput p={p} />
    {active && createPortal(<ModelFoot adds={adds} check={implicitSurfaces.length ? { busy: topologyBusy, run: runTopologyCheck } : null}
      picked={chosen.length > 1 ? {
        surfaces: chosen.map((id) => implicitSurfaces.find((s) => s.id === id)), show: showSurfaces, exportAs: async (f) => { for (const id of chosen) await exportImplicitSurface(id, f); }, clear: () => setPicked([]),
        clipTitle: words.solid, clip: (a, b) => setSolidToolsFor({ ...a, withId: b.id }), compare: (a, b) => surfaceLineageInfo.byId.get(a.id)?.lineage.includes(b) && (() => setCompareVersionsFor(b.id)),
        remove: async () => { if (await confirmDestructive(tr("Remove {n} surfaces?", { n: chosen.length }), { undoable: true })) { chosen.forEach((id) => removeImplicitSurface(id)); setPicked([]); } },
      } : null} />, foot)}
  </>;
}

function ModelFoot({ adds, check, picked }) {
  const [open, setOpen] = useState(false), [fmt, setFmt] = useState(false), keys = useMenuKeys(open || fmt, () => { setOpen(false); setFmt(false); });
  const close = () => { setOpen(false); setFmt(false); };
  const menu = (label, items) => <>
    <div style={{ position: "fixed", inset: 0, zIndex: 54 }} onClick={close} />
    <div ref={keys.menuRef} role="menu" aria-label={label} onKeyDown={keys.onKeyDown} className="sp-addmenu">
      {items.map(({ Of = "div", ...a }) => <Of key={a.label} role="menuitem" tabIndex={a.why ? -1 : 0} aria-disabled={a.why ? "true" : undefined} {...(Of === "div" ? null : { as: "div" })} onClick={() => { if (a.why) return; close(); a.run(); }}
        onKeyDown={(e) => { if (!a.why && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); close(); a.run(); } }}><span>{a.label}</span>{a.why && <small>{a.why}</small>}</Of>)}
    </div>
  </>;
  if (picked) {
    const { surfaces: ss } = picked, all = ss.every((s) => s.visible), two = ss.length === 2, cmp = two && (picked.compare(ss[0], ss[1]) || picked.compare(ss[1], ss[0])), b = (label, onClick, extra) => <button type="button" className="gs-btn gs-btn--sm" onClick={onClick} {...extra}>{label}</button>;
    return (
      <div className="sp-foot sp-foot--picked" role="group" aria-label={own().picked(ss.length)}>
        <div><b>{own().picked(ss.length)}</b><button type="button" data-btn-own="" className="sp-row-icon" aria-label={own().clear} title={own().clear} onClick={picked.clear}><X size={15} /></button></div>
        {b(all ? own().hide : own().show, () => picked.show(ss.map((s) => s.id), !all))}
        {b(own().exp, () => setFmt((v) => !v), { "aria-haspopup": "menu", "aria-expanded": fmt })}
        {two && b(own().clip, () => picked.clip(ss[0], ss[1]), { title: picked.clipTitle })}
        {cmp && b(tr("Compare"), cmp)}
        {b(own().remove, picked.remove)}
        {fmt && menu(said().exportMesh, [["OBJ", "obj"], ["DXF", "dxf"], ["glTF", "glb"], ["VTK", "vtk"], ["OMF", "omf"], ["TSurf", "ts"]].map(([label, f]) => ({ label, run: () => picked.exportAs(f) })))}
      </div>
    );
  }
  return (
    <div className="sp-foot">
      <button type="button" className="gs-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}><Plus size={16} />{own().add}</button>
      {check && <button type="button" className="gs-btn" disabled={check.busy} title={said().check} onClick={check.run}><ShieldCheck size={16} />{check.busy ? said().checking : tr("Check")}</button>}
      {open && menu(own().add, adds)}
    </div>
  );
}
