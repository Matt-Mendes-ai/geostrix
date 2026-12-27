// TASKS.csv #5689 — 3D Modelling's side panel as three tabs: Tool (the open tool and its result), Model (what was built or imported), Holes. All three stay mounted, so a
// form or a list is as it was left. The tabs and the messages line sit outside the scrolling part, as its result blocks pin themselves to its top edge.
import React, { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { t as tr } from "../../lib/i18n.js";
import { useStore } from "../../lib/store.jsx";
import { noticeLevel, noticeText } from "../../lib/notices.js";
import { SURFACE_ROW_EVENT, TABS, holesCount, keptFor, newIds, shortCount, tabByKey } from "../../lib/sidePanelTabs.js";
import ModellingToolPart from "./ModellingToolPart.jsx";
import SidePanelModel from "./SidePanelModel.jsx";
import { LinkOutlines, said, VeinSolid } from "./ModelCardParts.jsx";
import { X } from "../../components/icons.js";

const AMBER = "var(--color-warn-text)";

export default function SidePanelTabs(props) {
  const { MODELLING_PANES, collars, generatedSurfaces, holesPart, implicitSurfaces, messagesPart, notices, paneGateRef, panelScrollRef, setOwnHoles, setSurfaceSolidsOpen, setToolPane, surfaceSolidsOpen, toolPane, visibleHoles } = props;
  const [, redraw] = useReducer((n) => n + 1, 0);
  const store = useStore(), key = store.getProjectToken().key;
  const ids = [...implicitSurfaces, ...store.voxelModels].map((s) => s.id);
  const mine = keptFor(key, [...ids, ...(generatedSurfaces || []).map((s) => s.id)]);
  const entered = useRef(false);
  if (!entered.current) { entered.current = true; mine.tab = MODELLING_PANES.has(toolPane) ? "tool" : "model"; } // entering 3D Modelling: Model, unless a tool opened with it
  const tab = mine.tab;
  if (tab === "model") ids.forEach((id) => mine.seen.add(id));
  const fresh = newIds(ids, mine.seen).length, holes = holesCount(collars, visibleHoles);

  const [bars] = useState(() => ({ top: document.createElement("div"), model: document.createElement("div"), foot: document.createElement("div") })); // model: Add and Check, over the messages line
  const spot = useRef(null); // this panel's own mark in the scrolling part
  const drawn = useRef(null); // what the scroll position now belongs to
  const go = (to, top = false) => {
    if (panelScrollRef.current && drawn.current === mine) mine.scroll[tab] = panelScrollRef.current.scrollTop;
    if (top) mine.scroll[to] = 0;
    mine.tab = to; redraw();
  };
  const goRef = useRef(go); goRef.current = go;

  useLayoutEffect(() => { // the tabs before the scrolling part, the messages after it
    // #5853: a new language draws the whole app at once, and React sets the scrolling part's own ref only after this
    const box = (panelScrollRef.current ??= spot.current.closest(".ge-panel"));
    box.before(bars.top); box.after(bars.model, bars.foot);
    setOwnHoles(true); // ViewerModule leaves the holes and the messages to this panel
    return () => { bars.top.remove(); bars.model.remove(); bars.foot.remove(); setOwnHoles(false); };
  }, [bars, panelScrollRef, setOwnHoles]);
  useLayoutEffect(() => { drawn.current = mine; panelScrollRef.current.scrollTop = mine.scroll[tab] || 0; }, [mine, tab, panelScrollRef]);
  useEffect(() => { // each project keeps its own scroll: noted as it moves, since a project tab changes the content before this panel hears of it
    const box = panelScrollRef.current, note = () => { const k = drawn.current; if (k) k.scroll[k.tab] = box.scrollTop; };
    box.addEventListener("scroll", note, { passive: true });
    return () => box.removeEventListener("scroll", note);
  }, [panelScrollRef]);

  // a tool that opens (the ribbon, Find, a guide) or "Solid blocks from surfaces" shows Tool; nothing else moves the tab, a click in 3D or a run's end least of all
  const was = useRef({ toolPane, surfaceSolidsOpen }), form = mine.form; // form: "outlines" or "vein", Add's own small tools; a real tool that opens takes their place
  const onForm = (id) => { setToolPane(null); setSurfaceSolidsOpen(false); mine.form = id; go("tool", true); };
  useEffect(() => {
    const w = was.current; was.current = { toolPane, surfaceSolidsOpen };
    if ((toolPane && toolPane !== w.toolPane && MODELLING_PANES.has(toolPane)) || (surfaceSolidsOpen && !w.surfaceSolidsOpen)) { mine.form = null; goRef.current("tool", true); }
  }, [toolPane, surfaceSolidsOpen, MODELLING_PANES, mine]);
  useEffect(() => { // the ribbon button of the tool already open, pressed from another tab, shows it (it would have closed it unseen)
    paneGateRef.current = (id) => { if (id !== toolPane || mine.tab === "tool") return false; goRef.current("tool"); return true; };
    return () => { paneGateRef.current = null; };
  }, [toolPane, mine, paneGateRef]);
  const modelRef = useRef(null), rowRef = useRef(null); // rowRef: the row Properties asked for, brought to the top once Model is drawn with it open
  useLayoutEffect(() => {
    if (rowRef.current == null || tab !== "model") return;
    const row = [...modelRef.current.querySelectorAll("[data-surface-row]")].find((r) => r.dataset.surfaceRow === rowRef.current); rowRef.current = null;
    row?.scrollIntoView({ block: "start" });
  });
  useEffect(() => {
    const show = (e) => { rowRef.current = String(e.detail); goRef.current("model"); };
    window.addEventListener(SURFACE_ROW_EVENT, show);
    return () => window.removeEventListener(SURFACE_ROW_EVENT, show);
  }, []);

  const count = {
    tool: null,
    model: fresh ? { text: tr("{n} new", { n: fresh }), amber: true } : ids.length ? { text: shortCount(ids.length), title: String(ids.length) } : null,
    holes: holes.total ? { text: holes.text, title: `${holes.shown}/${holes.total}`, amber: holes.some } : null,
  };
  const name = { tool: tr("Tool"), model: tr("Model"), holes: tr("Holes") };
  const onKey = (e) => {
    const to = tabByKey(tab, e.key, document.documentElement.dir === "rtl"); if (!to) return;
    e.preventDefault(); go(to); bars.top.querySelector(`[data-side-tab="${to}"]`)?.focus();
  };
  const panel = (id, body, ref) => <div key={id} ref={ref} role="tabpanel" id={`ge-side-${id}`} aria-labelledby={`ge-side-tab-${id}`} hidden={tab !== id}>{body}</div>;
  const last = notices[notices.length - 1], failed = last != null && noticeLevel(last) === "error";
  return <>
    <span ref={spot} hidden />
    {createPortal(
      <div role="tablist" onKeyDown={onKey} style={{ display: "flex", containerType: "inline-size", borderBottom: "1px solid var(--color-border)", background: "var(--color-bg)" }}>
        {TABS.map((id) => (
          <button key={id} type="button" data-btn-own="" data-side-tab={id} id={`ge-side-tab-${id}`} role="tab" aria-selected={tab === id} aria-controls={`ge-side-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => go(id)} title={count[id]?.title}
            style={{ flex: "1 1 auto", minWidth: "min-content", display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "baseline", columnGap: 5, padding: "8px 2px 6px", border: "none", borderBottom: `3px solid ${tab === id ? "var(--color-accent)" : "transparent"}`, background: "none", cursor: "pointer", font: "inherit", fontSize: "min(var(--font-size-base), 6.6cqi)" /* smaller only on a panel under about 240 px with Larger text: Herramienta, Modelo, Sondajes */, fontWeight: tab === id ? 600 : 400, color: tab === id ? "var(--color-text)" : "var(--color-text-secondary)" }}>
            <span>{name[id]}</span>
            {count[id] && <span dir="ltr" style={{ fontSize: "var(--font-size-xs)", fontWeight: count[id].amber ? 600 : 400, color: count[id].amber ? AMBER : "var(--color-text-muted)", whiteSpace: "nowrap" }}>{count[id].text}</span>}
          </button>
        ))}
      </div>, bars.top)}
    {panel("tool", <>
      <ModellingToolPart {...props} />
      {form && <div>
        <div className="sp-toolhead"><b>{form === "vein" ? said().vein : said().link}</b><button type="button" data-btn-own="" className="sp-row-icon" aria-label={tr("Close")} title={tr("Close")} onClick={() => { mine.form = null; redraw(); }}><X size={15} /></button></div>
        {form === "vein" ? <VeinSolid p={props} bare /> : <LinkOutlines p={props} />}
      </div>}
      {!form && !toolPane && !surfaceSolidsOpen && !props.lastLithBlock && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("Pick a tool above.")}</div>}
    </>)}
    {panel("model", <SidePanelModel key={key} p={props} active={tab === "model"} foot={bars.model} onForm={onForm} />, modelRef)}
    {panel("holes", <div className="sp-holes-tab">{holesPart}</div>)}
    {createPortal(last != null && (
      <details onToggle={(e) => { const list = e.currentTarget.querySelector("[role=region]"); if (list) list.scrollTop = list.scrollHeight; } /* the message pressed is the list's last */} style={{ borderTop: "1px solid var(--color-border)", background: "var(--color-bg)", fontSize: "var(--font-size-xs)" }}>
        <summary style={{ padding: "6px 14px", cursor: "pointer", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: failed ? "var(--color-danger-fg)" : "var(--color-text-secondary)" }}>{noticeText(last)}</summary>
        <div style={{ maxHeight: "40vh", overflowY: "auto", padding: "0 14px 10px" }}>{messagesPart}</div>
      </details>), bars.foot)}
  </>;
}
