import React, { useEffect, useMemo, useState } from "react";
import { isNumericLayer } from "../lib/domainLayers.js"; // TASKS.csv #2477
import { collarAttrChoices, collarsMatchingList } from "../lib/holeFilter.js"; import { pickTerm } from "../lib/holePick.js"; // TASKS.csv #2607; pickTerm: #2960
import { assayTrackRange } from "../lib/striplogSvg.js"; // TASKS.csv #2605
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared shell (Escape and the focus trap, #238)
import { sel } from "../lib/modalStyles.js";
import { generateAtlasPages, HOLE_TOKENS, SECTION_TOKENS, atlasRecaptureItems, hasAtlasTokens, tracedCollar, isStripLogImage } from "../lib/atlas.js"; // hasAtlasTokens: #1777; tracedCollar / isStripLogImage: #2136
import { openAtlas, withMode, toggleTick, tickedOf, allTicked, toggleAll, canAddTrack, addTrack, removeTrack, hiddenTicks, atlasNotes } from "../lib/atlasChoice.js"; // TASKS.csv #5779 (group 18)
import { useStore } from "../lib/store.jsx"; // TASKS.csv #1644
import { utmGridReady } from "../lib/layoutGeometry.js"; // TASKS.csv #1644
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { isMany } from "../lib/pluralForm.js"; // #5779
import { describeError } from "../lib/describeError.js"; // TASKS.csv #5286 (its own file: lazy flows only)
import MoreFold from "./MoreFold.jsx"; // TASKS.csv #5286 — a failed run keeps the message behind More
import { Segmented } from "./toolParts.jsx";
import { LayoutGrid, Plus, X } from "./icons.js";
import AtlasPagePicture from "./GenerateAtlasPicture.jsx";
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #3710 — g/t for Au / Ag, as the strip-log window's own list
import { useVirtualRows } from "../lib/useVirtualRows.js"; // TASKS.csv #3180 — the hole list's rows drawn as they scroll into view

const ITEM_ROW_H = 25; // TASKS.csv #3180 — one row of the list (fixed: the windowing needs it)
const LOG_KINDS = ["litho", "alt", "vein", "breccia", "structzone", "weath", "formation", "mnlgy", "geotech", "recovery", "magsusc", "sg"];

const SwitchLine = ({ label, title, checked, onChange }) => <label className="tl-switch" title={title}><span>{label}</span><input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} /></label>;

// the tracks of one kind: each chosen one with its ×, and "+ Track", a list of the others while there is room for one more. names: { id: { short, long } }
function Tracks({ label, ids, names, onAdd, onRemove, more }) {
  const left = Object.keys(names).filter((id) => !ids.includes(id));
  return (
    <div role="group" aria-label={label} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{label}</span>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
        {ids.map((id) => <span key={id} className="tl-chip tl-chip--on" title={names[id]?.long}><span>{names[id]?.short ?? id}</span><button type="button" data-btn-own="" aria-label={tr("Remove {name}", { name: names[id]?.short ?? id })} onClick={() => onRemove(id)}><X size={12} /></button></span>)}
        {more && left.length > 0 && <label className="tl-chip"><Plus size={13} /><span>{tr("Track")}</span>
          <select value="" aria-label={`${label}: ${tr("Track")}`} onChange={(e) => onAdd(e.target.value)}><option value="">{tr("Track")}</option>{left.map((id) => <option key={id} value={id}>{names[id].long}</option>)}</select></label>}
      </div>
    </div>
  );
}

// TASKS.csv #130 — QGIS-Atlas-style batch page generation from the CURRENTLY ACTIVE page as a
// template: every text/title element's {{token}} placeholders get filled in per hole/section, and one
// new Layout page is created per item, with an optional per-hole strip-log image; a top-down map is then
// re-captured centred on each page's hole (TASKS.csv #1644, see src/lib/atlas.js's header).
// TASKS.csv #5779 (group 18, Matt's yes of 2026-12-26) — one screen in place of three steps: which holes on the left, what each page holds on the right with a picture of the first page, every warning
// above the button, and the button with its number from the start. All holes are ticked when it opens. What is chosen is lib/atlasChoice.js.
export default function GenerateAtlasModal({ onClose, templateElements, collars, layers, legendOverride = null, sections, addLayoutPages, page = null, assays = [], assayElements = [], drawElements = () => null }) { // legendOverride: #1092; page: #1478; assays: #1480; drawElements: #5779
  const { requestViewportBatch, customLayers = [], viewerUiState } = useStore(); // customLayers: #2477; viewerUiState: #3710
  // TASKS.csv #2136 — the holes with a trace (a depth); the 534 district collars with none are left out of the list and counted
  const tracedCollars = useMemo(() => collars.filter(tracedCollar), [collars]);
  const untraced = collars.length - tracedCollars.length;
  const holeIds = useMemo(() => tracedCollars.map((c) => c.hole_id), [tracedCollars]);
  // TASKS.csv #1480 — assay tracks, five at most since #3024 (Fe, SiO2, Al2O3, P, LOI). #3710 — the first is the element the 3D View shows (else the first the project has), as the strip-log window opens on it
  const [st, setSt] = useState(() => openAtlas({ holeIds, sectionIds: sections.map((s) => s.id), symbols: assayElements.map((e) => e.symbol), shown: viewerUiState?.assayDisplayElements || [] }));
  const { mode } = st;
  const [includeStripLog, setIncludeStripLog] = useState(true);
  const [printId, setPrintId] = useState(true); // TASKS.csv #4300 — the hole id as a heading, offered when the template has no {hole_id} text
  // TASKS.csv #1644 — each page's top-down map re-captured on its hole, at the template's scale (one 3D render per page)
  const hasPlanMap = templateElements.some((el) => el.type === "viewport" && utmGridReady(el));
  const [centreMaps, setCentreMaps] = useState(true);
  const [lithoPatterns, setLithoPatterns] = useState(true); // TASKS.csv #1995
  // TASKS.csv #2477 — up to two custom-layer tracks (a stratigraphic unit, a gamma log), as the strip-log window's '+ track' offers them
  const customChoices = useMemo(() => customLayers.filter((l) => (l.rows || []).some((r) => r.value != null && r.value !== "" && Number.isFinite(Number(r.from)))).map((l) => ({ id: String(l.id), layer: l, numeric: isNumericLayer(l.rows) })), [customLayers]);
  // TASKS.csv #3710 — the holes that have any log of their own (a log, a density, a susceptibility): with none of them, and no assay or custom track chosen, a hole's page has no strip log
  const holesWithLogs = useMemo(() => { const s = new Set(); for (const k of LOG_KINDS) for (const r of layers?.[k] || []) s.add(r.hole_id); return s; }, [layers]);
  // TASKS.csv #2607 (review #2486) — a text / collar-field filter (the hole list's own rule: words match the id, 'Drill_Code=DD' a collar field) narrows what is listed; pages are made for the holes
  // that are listed AND ticked, and those it hides are counted (#5779)
  const [holeFilter, setHoleFilter] = useState("");
  const attrChoices = useMemo(() => collarAttrChoices(collars), [collars]);
  const shownHoles = useMemo(() => (holeFilter.trim() ? collarsMatchingList(tracedCollars, holeFilter) /* #3357 */.map((c) => c.hole_id) : holeIds), [tracedCollars, holeFilter, holeIds]);
  const items = mode === "hole" ? shownHoles : sections;
  const listed = useMemo(() => (mode === "hole" ? shownHoles : sections.map((s) => s.id)), [mode, shownHoles, sections]);
  const chosenIds = useMemo(() => tickedOf(st, listed), [st, listed]), count = chosenIds.length;

  // the strip log's tracks as the drawing takes them; ids: the atlas's holes, whose values give each element one axis on every page (#2605) and each numeric layer one maximum (#2477); null: the picture, which needs no range
  const tracksOf = (ids) => {
    const syms = st.tracks.assay, inAtlas = ids && new Set(ids);
    const customTracks = st.tracks.custom.map((id) => customChoices.find((c) => c.id === id)).filter(Boolean).map((c) => {
      if (!c.numeric || !ids) return c;
      let max = 0;
      for (const r of c.layer.rows) { if (!inAtlas.has(r.hole_id)) continue; const v = Number(r.value); if (Number.isFinite(v) && v > max) max = v; }
      return { ...c, max };
    });
    if (!syms.length && !customTracks.length) return null;
    const elementUnits = Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit]));
    if (!syms.length || !ids) return { assays, assaySymbols: syms, elementUnits, customTracks };
    const rows = assays.filter((a) => inAtlas.has(a.hole_id));
    return { assays, assaySymbols: syms, elementUnits, customTracks, assayRanges: Object.fromEntries(syms.map((s) => [s, assayTrackRange(rows, s, elementUnits[s] || "ppm", elementUnits)]).filter(([, r]) => r)) };
  };
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null); // {done, total}
  const [result, setResult] = useState(null);

  // TASKS.csv #3180 (#3028 (4), review #2876) — 6,390 checkboxes stalled the dialog's opening 1.1 s: only the rows in view are drawn. Three to a row; fewer when the names are long
  const longest = useMemo(() => items.reduce((n, it) => Math.max(n, String(mode === "hole" ? it : it.name).length), 0), [items, mode]);
  const across = longest <= 17 ? 3 : longest <= 28 ? 2 : 1;
  const { scrollRef, onScroll, startIndex, endIndex, topPad, bottomPad } = useVirtualRows(Math.ceil(items.length / across), ITEM_ROW_H, { containerHeight: 340 });
  // #2607 — a large run says what it will take, from the last run on this computer
  const lastMsPerPage = (() => { try { const v = Number(localStorage.getItem("geostrix.atlasMsPerPage")); return v > 0 ? v : null; } catch { return null; } })();

  // TASKS.csv #1777 — the mode's tokens, in single braces like the page's own placeholders (or the older double ones)
  const hasPlaceholders = templateElements.some((el) => hasAtlasTokens(el.text, mode === "hole" ? HOLE_TOKENS : SECTION_TOKENS));
  const holeHeading = mode === "hole" && !hasPlaceholders && printId; // #4300

  // TASKS.csv #3180 — after a run 'Generate' stayed live with the same choice (a second click made every page again): it waits for a change of anything on this screen, and Cancel reads Close
  const choice = useMemo(() => ({}), [st, listed, includeStripLog, printId, centreMaps, lithoPatterns]);  
  const [ranOn, setRanOn] = useState(null), ran = ranOn === choice;
  useEffect(() => { setResult((r) => (r && !r.more && r.of !== choice ? null : r)); }, [choice]); // the last run's text goes when the choice does

  const generate = async () => {
    const wanted = new Set(chosenIds), chosen = items.filter((it) => wanted.has(mode === "hole" ? it : it.id));
    if (!chosen.length) return;
    setBusy(true); setResult(null);
    const runStart = performance.now(); // #2607
    setProgress(mode === "hole" ? { done: 0, total: chosen.length } : null);
    try {
      const assayTracks = mode === "hole" && includeStripLog ? tracksOf(chosen) : null;
      // Per-hole strip-log generation is genuinely sequential (one canvas rasterize at a time is
      // simplest and fast enough here — dozens of holes, not thousands), so a real progress readout
      // is worth it; section pages are pure synchronous text substitution with nothing to await.
      const pages = mode === "hole" && includeStripLog
        ? await (async () => {
            const out = [];
            for (let i = 0; i < chosen.length; i++) {
              const [pg] = await generateAtlasPages({ mode, items: [chosen[i]], templateElements, collars, layers, includeStripLog, legendOverride, page, assayTracks, lithoPatterns, holeHeading });
              out.push(pg);
              setProgress({ done: i + 1, total: chosen.length });
            }
            return out;
          })()
        : await generateAtlasPages({ mode, items: chosen, templateElements, collars, layers, includeStripLog, legendOverride, page, holeHeading });
      // #1478 — a long hole squeezed onto one page prints its depth labels too small to read: said, with the size
      const smallest = Math.min(...pages.map((pg) => pg.textPt).filter(Number.isFinite));
      const smallText = Number.isFinite(smallest) && smallest < 6 ? ` ${tr("Use a larger page, or the strip log window for a full-size log: the longest strip log prints its labels at about {pt} pt here.", { pt: smallest.toFixed(1) })}` : "";
      const batch = `atlas_${Date.now()}`; // TASKS.csv #1636 — removable as one batch
      const pageIds = addLayoutPages(pages.map((pg) => ({ ...pg, batch })));
      // #1644 — then each page's map, centred on its hole: the 3D View renders them one by one and Layout comes back at the end
      const recapture = mode === "hole" && centreMaps && hasPlanMap ? atlasRecaptureItems(pages, pageIds) : [];
      if (recapture.length) { requestViewportBatch(recapture); onClose(); return; }
      const failed = pages.filter((pg) => pg.stripLogFailed).map((pg) => pg.name); // #1080
      const noLog = pages.filter((pg) => pg.noStripLog).length; // TASKS.csv #3710 — pages made with no strip log, counted in the notice
      // #1772 — what making room for the strip log did to the template's elements
      const narrowedPages = pages.filter((pg) => pg.narrowed > 0).length, coveredPages = pages.filter((pg) => pg.overlapping > 0).length;
      const noHeadPages = pages.filter((pg) => pg.noHeading).length; // #4300
      const room = (noHeadPages ? ` ${tr("{n} page(s) had no room for the hole id.", { n: noHeadPages })}` : "") + (narrowedPages ? ` ${tr("The elements beside the strip log were narrowed on {n} page(s) to make room; a map keeps its scale and shows less ground.", { n: narrowedPages })}` : "")
        + (coveredPages ? ` ${tr("On {n} page(s) the strip log still covers part of the template: move it, or leave a free column at the side of the template.", { n: coveredPages })}` : "");
      if (pages.length) { try { localStorage.setItem("geostrix.atlasMsPerPage", String(Math.round((performance.now() - runStart) / pages.length))); } catch { /* no storage: no estimate next time */ } } // #2607
      setRanOn(choice); // #3180
      setResult({ of: choice, ok: !failed.length && !noLog, text: tr("Generated {n} page(s).", { n: pages.length }) + (mode === "section" ? " " + tr("No section drawing was added: only its name.") : "") + smallText + room + (failed.length ? ` ${tr("The strip log could not be drawn for {n} hole(s), added without it: {holes}.", { n: failed.length, holes: failed.slice(0, 8).join(", ") + (failed.length > 8 ? "…" : "") })}` : "") + (noLog ? ` ${tr(noLog === 1 ? "{n} page has no strip log: that hole has no logs and no density, and no assay track was chosen." : "{n} pages have no strip log: those holes have no logs and no density, and no assay track was chosen.", { n: noLog })}` : "") }); // noLog: #3710
    } catch (err) {
      const n = describeError({ what: tr("Couldn't generate the pages."), next: tr("Try again."), details: { message: err?.message || String(err) } });
      setResult({ ok: false, text: n.text, more: n.more });
    } finally {
      setBusy(false); setProgress(null);
    }
  };

  const tokens = mode === "hole" ? HOLE_TOKENS : SECTION_TOKENS;
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{tr("Generate atlas")}</summary>
      <div style={{ fontSize: "var(--font-size-sm)", lineHeight: 1.4 }}>{tr("Make one Layout page per item below from the CURRENT page; each {v} in a text or title is filled in per item. Tokens here: {v2}.", { v: "{token}", v2: tokens.map((t) => `{${t}}`).join(", ") })}{" "}{tr("{project}, {date}, {scale}, {crs}... are filled on every page too; double braces still work.")}</div>{/* #1777 — one syntax: single braces */}
    </details>
  );

  // every warning, above the button (lib/atlasChoice.js atlasNotes says which); the time stands beside the buttons
  const notes = atlasNotes(st, { ids: chosenIds, untraced, includeStripLog, templateHasLog: templateElements.some(isStripLogImage), hasTokens: hasPlaceholders, holesWithLogs, msPerPage: lastMsPerPage });
  const said = {
    untraced: (n) => tr("{n} collar(s) with no depth (no trace) are left out of the list: their pages would show a point and an empty log.", { n }), // #2136
    templateLog: () => tr("The template's own strip log is left off the generated pages: each page gets its own hole's."), // #2136
    sectionNameOnly: () => tr("To put a section's drawing on a page, use 'Snapshot to Layout' in its window: a section page only takes the section's name."), // TASKS.csv #3862 — 'Generated 1 page(s).' gave a sheet named for the section with no picture of it
    noToken: () => tr("Add a text with {v3}: the pages differ only by name.", { v3: "{name}" }), // #4300 — for holes the 'Hole id printed' switch answers this
    noLogs: (n) => tr(n === 1 ? "Choose an assay track above: {n} of the selected holes has no logs or density, so its page would have no strip log." : "Choose an assay track above: {n} of the selected holes have no logs or density, so their pages would have no strip log.", { n }), // TASKS.csv #3710 — said before it runs
  };
  const time = notes.find((n) => n.key === "time"), warnings = ran ? [] : notes.filter((n) => said[n.key]);
  const hidden = hiddenTicks(st, listed); // #5779 — the filter hides ticked holes: they get no page, and that is said beside the filter

  // the picture: the first page that would be made (the first hole or section of the list when none is ticked)
  const first = chosenIds[0] ?? listed[0] ?? null;
  const ask = useMemo(() => (first == null ? null : { mode, item: mode === "hole" ? first : sections.find((s) => s.id === first), templateElements, collars, layers, includeStripLog, legendOverride, page, assayTracks: tracksOf(null), holeHeading }), [mode, first, sections, templateElements, collars, layers, includeStripLog, legendOverride, page, st.tracks, customChoices, assays, holeHeading]);  

  const assayNames = Object.fromEntries(assayElements.map((e) => [e.symbol, { short: e.symbol, long: e.unit || gradeUnitLabel(e.symbol, e.unit) !== "ppm" ? `${e.symbol} (${gradeUnitLabel(e.symbol, e.unit)})` : e.symbol /* #3710 — 'Ag (g/t)' as the strip-log window's own list */ }]));
  const customNames = Object.fromEntries(customChoices.map((c) => [c.id, { short: c.layer.name, long: c.layer.name }]));
  const all = allTicked(st, listed);
  const row = (k) => items.slice(k * across, (k + 1) * across).map((it) => {
    const id = mode === "hole" ? it : it.id, name = mode === "hole" ? it : it.name;
    return <label key={id} title={String(name).length > 15 ? name : undefined} style={{ height: ITEM_ROW_H }}><input type="checkbox" checked={st.ticked[mode].has(id)} onChange={() => setSt((s) => toggleTick(s, id))} /><span><bdi>{name}</bdi></span></label>;
  });
  const body = () => (
    <fieldset disabled={busy} className="tl-atlas" data-tiles="">
      <div className="tl-atlas-two">
        <div className="tl-card" style={{ minHeight: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Segmented label={null} name={tr("Pages")} value={mode} onChange={(m) => setSt((s) => withMode(s, m))} options={[["hole", <>{tr("Holes")} <bdi dir="ltr">{holeIds.length.toLocaleString()}</bdi></>, tr("One page per drillhole ({holeIds})", { holeIds: holeIds.length })], ["section", <>{tr("Sections")} <bdi dir="ltr">{sections.length.toLocaleString()}</bdi></>, tr("One page per section ({sections}): its name only, no drawing", { sections: sections.length })]]} />{/* traced holes only: #2136; the section's words: #3862 */}
            <b data-atlas-count="" style={{ marginInlineStart: "auto" }} title={tr("{selectedCount} of {items} selected", { selectedCount: count, items: items.length })}><bdi dir="ltr">{count.toLocaleString()} / {items.length.toLocaleString()}</bdi></b>
            <button type="button" className="gs-btn gs-btn--sm" disabled={!items.length} onClick={() => setSt((s) => toggleAll(s, listed))} style={{ minWidth: 52, justifyContent: "center", fontWeight: 600 }}>{all ? tr("None") : tr("All")}</button>
          </div>
          {mode === "hole" && <div style={{ display: "flex", gap: 8 }}>{/* #2607 */}
            <input value={holeFilter} onChange={(e) => setHoleFilter(e.target.value)} placeholder={tr("Hole id, or field=value")} aria-label={tr("Filter the holes")} style={{ ...sel, flex: 1, minWidth: 0 }} />
            {attrChoices.length > 0 && <select value="" onChange={(e) => e.target.value && setHoleFilter(e.target.value)} aria-label={tr("By a collar field")} style={{ ...sel, flex: 1, minWidth: 0 }}>
              <option value="">{tr("By a collar field")}</option>{attrChoices.flatMap((ch) => ch.values.map((v) => <option key={`${ch.key}=${v}`} value={pickTerm(ch.key, v, ch.values) /* #2960 — the typed filter splits on spaces */}>{`${ch.key} = ${v}`}</option>))}</select>}
          </div>}
          {hidden > 0 && <div role="status" data-atlas-hidden="" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" }}>{tr(isMany(hidden) ? "{n} more are ticked but not listed: no page for them." : "{n} more is ticked but not listed: no page for it.", { n: hidden.toLocaleString() })}</div>}
          <div ref={scrollRef} onScroll={onScroll} className="tl-ticks">{/* windowed: #3180 */}
            {items.length === 0 && <div style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", padding: 6 }}>{/* #1873 — say why a mode is empty and what fills it (a geophysics-only project has neither) */}{mode === "hole" ? (holeFilter.trim() && holeIds.length ? tr("No hole matches the filter.") : collars.length ? tr("No collar has a depth, so no hole has a trace to make a page from.") : tr("No holes have collars, so there is no page per hole: import collars, or use one page per section.")) : tr("No sections drawn yet: draw one with Draw section in StrixViewer, then make one page per section here.")}</div>}
            {topPad > 0 && <div style={{ height: topPad }} />}
            {Array.from({ length: Math.max(0, endIndex - startIndex) }, (_, i) => startIndex + i).map((k) => <div key={k} style={{ display: "grid", gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))`, gap: "0 10px" }}>{row(k)}</div>)}
            {bottomPad > 0 && <div style={{ height: bottomPad }} />}
          </div>
        </div>
        <div className="tl-atlas-side">
          {mode === "hole" && <div className="tl-card">
            {hasPlanMap && <SwitchLine label={tr("Map centred on the hole")} title={tr("Centre each page's map on its hole, at the template's scale (about a second a page). Off: the template's map, its hole marked.")} checked={centreMaps} onChange={setCentreMaps} />}{/* TASKS.csv #1644 */}
            {!hasPlaceholders && <SwitchLine label={tr("Hole id printed")} checked={printId} onChange={setPrintId} />}{/* TASKS.csv #4300 */}
            <SwitchLine label={tr("Strip log")} title={tr("Add a strip log image to each page (the logs that hole has: lithology, alteration, veins, RQD …)")} checked={includeStripLog} onChange={setIncludeStripLog} />{/* TASKS.csv #2311 — a track only where the hole has rows (#3141) */}
          </div>}
          {mode === "hole" && includeStripLog && <div className="tl-card" role="group" aria-label={tr("In the strip log")}>
            <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("In the strip log")}</span>
            <SwitchLine label={tr("Lithology patterns")} title={tr("FGDC lithology patterns over the lithology colours, as on printed logs; set a code's pattern in the strip-log window")} checked={lithoPatterns} onChange={setLithoPatterns} />{/* TASKS.csv #1995 */}
            {assayElements.length > 0 && <Tracks label={tr("Assays")} ids={st.tracks.assay} names={assayNames} more={canAddTrack(st, "assay")} onAdd={(id) => setSt((s) => addTrack(s, "assay", id))} onRemove={(id) => setSt((s) => removeTrack(s, "assay", id))} />}{/* TASKS.csv #1480 */}
            {customChoices.length > 0 && <Tracks label={tr("Other data")} ids={st.tracks.custom} names={customNames} more={canAddTrack(st, "custom")} onAdd={(id) => setSt((s) => addTrack(s, "custom", id))} onRemove={(id) => setSt((s) => removeTrack(s, "custom", id))} />}{/* TASKS.csv #2477 */}
          </div>}
          <AtlasPagePicture ask={ask} page={page || { w: 1123, h: 794 }} drawElements={drawElements} />
        </div>
      </div>
      {(warnings.length > 0 || result) && <div data-atlas-said="" className="tl-card" style={{ flex: "none", gap: 4, maxHeight: 120, overflowY: "auto", fontSize: "var(--font-size-sm)", lineHeight: 1.4 }}>
        {result && <div role={result.ok ? "status" : "alert"} style={{ color: result.ok ? "var(--color-success-fg)" : result.more ? "var(--color-danger-fg)" : "var(--color-warn-text)" }}>{result.text}{result.more && <MoreFold style={{ marginBottom: 0 }}><div style={{ whiteSpace: "pre-line" }}>{result.more}</div></MoreFold>}</div>}
        {warnings.map((n) => <div key={n.key} data-atlas-note={n.key} style={{ color: "var(--color-warn-text)" }}>{said[n.key](n.n)}</div>)}
      </div>}
    </fieldset>
  );
  const go = busy ? (progress ? tr("Generating {done}/{total}…", { done: progress.done, total: progress.total }) : tr("Generating…")) : tr(isMany(count) ? "Generate {selectedCount} pages" : "Generate {selectedCount} page", { selectedCount: count.toLocaleString() });
  const step = { key: "atlas", label: tr("Pages"), render: body, bodyStyle: { padding: "12px 14px", background: "var(--color-bg-subtle)", minHeight: 0, flexWrap: "nowrap", overflow: "auto" },
    aside: time && !busy && !ran ? <span data-atlas-time="" style={{ alignSelf: "center", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("About {m} min for {n} pages, at the last run's {s} s a page on this computer.", { m: time.n, n: count.toLocaleString(), s: (lastMsPerPage / 1000).toFixed(1) })}</span> : null, // #2607
    primary: { label: <><LayoutGrid size={17} /> {go}</>, onClick: generate, disabled: busy || !count || ran /* #3180 — the same choice was just generated */, title: ran ? tr("These pages were just generated. Change the selection to make others.") : undefined, attrs: { "data-atlas-go": "" } },
  };
  return <StepDialog title={tr("Generate atlas")} onClose={onClose} steps={[step]} at={0} onAt={() => {}} help={help} inlineHint cancelLast cancelLabel={ran ? tr("Close") : null} width="min(820px, max(76vw, 340px))" panelStyle={{ height: "min(560px, 92vh)" }} />;
}
