// TASKS.csv #3560 A1 — several holes' strip logs side by side on one depth scale (lib/multiStripLog.js), opened from the strip log.
import React, { useMemo, useState } from "react";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell (Escape and the focus trap)
import { saveFile } from "../lib/desktop.js";
import { backdropProps } from "../lib/modalStyles.js";
import { PictureChoice } from "./tileParts.jsx"; // TASKS.csv #5950
import { DownMark } from "./foldMarks.jsx";
import { embedFigureFont } from "../lib/svgFontEmbed.js";
import { composeStripLogs, MULTI_MAX_HOLES } from "../lib/multiStripLog.js";
import { t as tr } from "../lib/i18n.js";

// the two ways to hang the holes, as small pictures: three logs from one line, or each from its own height
const Hang = ({ tops }) => <svg width="54" height="30" viewBox="0 0 54 30" aria-hidden="true">{tops.map((y, i) => <rect key={i} x={7 + i * 15} y={y} width="10" height={27 - y - i * 3} rx="1.5" fill="var(--color-tile-icon)" opacity={0.85 - i * 0.2} />)}<path d="M2 3h50" stroke="var(--color-text-muted)" strokeWidth="1" strokeDasharray={tops[1] === tops[0] ? undefined : "2 3"} /></svg>;

export default function MultiStripLogModal({ holeId, collars, layers, assays, assayElements, legendOverride = null, onAddToLayout = null, onClose }) {
  const [picked, setPicked] = useState([holeId]);
  const [filter, setFilter] = useState("");
  const [align, setAlign] = useState("depth");
  const [syms, setSyms] = useState([]);
  const withData = useMemo(() => {
    const has = new Set();
    for (const k of ["litho", "alt", "vein", "breccia", "structzone", "weath", "formation", "geotech", "recovery", "sg", "mnlgy", "magsusc"]) for (const r of layers?.[k] || []) has.add(r.hole_id);
    for (const a of assays || []) has.add(a.hole_id);
    return (collars || []).filter((c) => has.has(c.hole_id)).map((c) => c.hole_id);
  }, [collars, layers, assays]);
  const shown = withData.filter((h) => !filter.trim() || h.toLowerCase().includes(filter.trim().toLowerCase()));
  const toggle = (h) => setPicked((p) => (p.includes(h) ? p.filter((x) => x !== h) : p.length >= MULTI_MAX_HOLES ? p : [...p, h]));
  const elementUnits = useMemo(() => Object.fromEntries((assayElements || []).map((e) => [e.symbol, e.unit])), [assayElements]);
  const toggleSym = (s) => setSyms((p) => (p.includes(s) ? p.filter((x) => x !== s) : p.length >= 3 ? p : [...p, s]));
  const QUICK = 12, quick = (assayElements || []).slice(0, QUICK), ticked = (assayElements || []).filter((e) => syms.includes(e.symbol) && !quick.includes(e));
  const chips = [...quick, ...ticked], rest = (assayElements || []).filter((e) => !chips.includes(e)); // #3764
  const composed = useMemo(() => (picked.length ? composeStripLogs(picked, { collars, layers, legendOverride, assays, assaySymbols: syms, elementUnits, logTracks: true /* #5105 — density and susceptibility, which the list offers */ }, { align }) : null), [picked, collars, layers, legendOverride, assays, syms, elementUnits, align]);
  const exportSvg = () => composed && embedFigureFont(composed.svg).catch(() => composed.svg).then((content) => saveFile({ suggestedName: `strip_logs_${picked.length}_holes.svg`, filters: [{ name: "SVG", extensions: ["svg"] }], content }));
  const toLayout = () => {
    if (!composed || !onAddToLayout) return;
    embedFigureFont(composed.svg).catch(() => composed.svg).then((m) => onAddToLayout({ label: `Strip logs — ${picked.join(", ")}` /* project data stays English */, src: `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(m)))}`, naturalW: composed.width, naturalH: composed.height, legendItems: [], depthHeightAtCaptureM: composed.height / composed.pxPerMeter }));
    onClose?.();
  };
  // TASKS.csv #4073 (Matt: "similar for all pop up windows"; "too wordy … cut, don't just cap") — a StepDialog of ONE step: a figure to build and read, not
  // a question. Its picks (hang, elements, holes) on the left and the figure on the right, as before, in a fixed height so each side scrolls; Export SVG is
  // the gold primary and Close the way out, Add to Layout stays in the header (extra). The collar-elevation caveat stays seen in one sentence (the figure
  // carries it in full); what the hang choices mean is in the Help card. A press on the backdrop still closes it.
  // TASKS.csv #5950 (style A): the picks are three cards, the way to hang the holes is two pictures, and what is drawn (or could not be) is said over the figure.
  const small = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 };
  const heading = tr("Strip logs side by side"); // the dialog's name, seen (a JSX title= would count it as a tooltip)
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{heading}</summary>
      <div style={small}>{tr("Up to {max} holes and 3 elements on one depth scale.", { max: MULTI_MAX_HOLES })}</div>
      <div style={{ ...small, marginTop: 6 }}>{tr("Hung by collar elevation: the scale is downhole depth, so the same line across is the same level only in vertical holes.")}</div>
    </details>
  );
  const extra = onAddToLayout ? <button type="button" onClick={toLayout} disabled={!composed} className="gs-btn gs-btn--sm">{tr("Add to Layout")}</button> : null;
  const steps = [
    { key: "logs", label: heading, primary: { label: tr("Export SVG"), onClick: exportSvg, disabled: !composed }, render: () => (
      <div style={{ display: "flex", flex: 1, minWidth: 0, height: "min(640px, 70vh)" }}>
        <div data-tiles="" className="ms-picks">
          <div className="tl-card">
            <PictureChoice label={tr("Hang the holes")} value={align} onChange={setAlign} options={[["depth", tr("from their own 0 m (depth)"), undefined, <Hang key="d" tops={[3, 3, 3]} />], ["rl", tr("from their collar elevations"), undefined, <Hang key="r" tops={[9, 3, 14]} />]]} />
            {align === "rl" && <div className="tl-caution">{tr("By collar elevation, a line across is one level only in vertical holes.")}</div>}{/* #3764 */}
          </div>
          {/* TASKS.csv #3764 — every element of the project can be chosen: the first QUICK as chips (and any ticked one), the rest in an 'Add an element' list
              (34 elements offered twelve: lead, zinc, sulphur and iron could not go beside gold) */}
          <div className="tl-card">
            <div className="tl-field" role="group" aria-label={tr("Elements (up to 3)")}><span>{tr("Elements (up to 3)")}</span>
              <div className="ms-chips">{chips.map((e) => <button type="button" data-btn-own="" key={e.symbol} aria-pressed={syms.includes(e.symbol)} onClick={() => toggleSym(e.symbol)} className="gs-chip">{e.symbol}</button>)}</div>
            </div>
            {rest.length > 0 && (
              <div className="tl-box tl-pick"><span aria-hidden="true">{tr("Add an element… ({n} more)", { n: rest.length })}</span><DownMark />
                <select aria-label={tr("Add an element")} value="" disabled={syms.length >= 3} onChange={(e) => { if (e.target.value) toggleSym(e.target.value); }}>
                  <option value="">{tr("Add an element… ({n} more)", { n: rest.length })}</option>
                  {rest.map((e) => <option key={e.symbol} value={e.symbol}>{e.symbol}</option>)}
                </select></div>
            )}
          </div>
          <div className="tl-card">
            <div className="tl-field"><span>{tr("Holes ({n} of {max})", { n: picked.length, max: Math.min(MULTI_MAX_HOLES, withData.length) /* #4191 (8) — 'of 8' over a shorter list */ })}</span>
              <div className="tl-box"><input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={tr("Filter holes…")} aria-label={tr("Filter holes")} /></div></div>
            <div className="ms-list">{shown.slice(0, 300).map((h) => <label key={h} className="cp-tick"><input type="checkbox" checked={picked.includes(h)} onChange={() => toggle(h)} /><span>{h}</span></label>)}</div>
          </div>
        </div>
        <div className="ms-figure">
          {composed?.skipped.length > 0 && <div className="ge-stat ms-left-out">{tr("Nothing to draw for: {list}.", { list: composed.skipped.join(", ") })}</div>}
          {composed ? <div dangerouslySetInnerHTML={{ __html: composed.svg.replace("<svg ", '<svg style="max-width:none" ') }} /> : <div style={{ color: "var(--color-text-muted)" }}>{picked.length ? tr("Choose an element or a log.") /* #4191 (8) — a hole was ticked: what is missing is a track */ : tr("Tick holes to draw their logs.")}</div>}
        </div>
      </div>
    ) },
  ];
  return <StepDialog title={heading} onClose={onClose} steps={steps} at={0} onAt={() => {}} help={help} extra={extra} cancelLabel={tr("Close")} width="min(1200px, 96vw)" overlayProps={backdropProps(onClose)} />;
}
