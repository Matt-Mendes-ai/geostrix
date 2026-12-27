import React, { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Download } from "./icons.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #5779
import DialogHelpCard from "./DialogHelpCard.jsx";
import { findOriQualityLayer, oriQualityIndex, qualityLevels, qualityNote } from "../lib/oriQuality.js"; // TASKS.csv #1545
import { downholePlotRows, holeTypes, shownTypeOf } from "../lib/downholePlotRows.js"; // TASKS.csv #5003; types: #5013
import { colorForStructure, colorForLithology, LAYER_META } from "../lib/layers.js";
import { useStore } from "../lib/store.jsx"; // TASKS.csv #2236 — the numeric logs
import { isNumericLayer } from "../lib/domainLayers.js"; // #2236
import { saveFile } from "../lib/desktop.js";
import { arrMax } from "../lib/arrayStats.js"; // TASKS.csv #371 — no Math.min/max(...spread)
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { exportSvgMarkup } from "../lib/svgExport.js"; // TASKS.csv #1089 — font, size, no UI chrome
import { tadpoleFurniture } from "../lib/figureFurniture.js"; // TASKS.csv #1017
import { betaReferenceCounts } from "../lib/coreOrientation.js"; // TASKS.csv #2792
import { localDate } from "../lib/localDate.js"; // TASKS.csv #5871
const deg1 = (v) => (Number.isFinite(Number(v)) ? +Number(v).toFixed(1) : v); // TASKS.csv #1238 — alpha/beta picks carry full double precision

// TASKS.csv #277 — DOWNHOLE STRUCTURAL (TADPOLE) PLOT.
//
// Structural-geology specialist review, ranked the highest-frequency missing capability of that whole
// review: this is the view a geologist actually opens FIRST when working structural core data, and it
// was entirely absent. GeoStrix could show structure picks in the 3D scene (where reading a dip angle
// precisely by eye is hopeless) and on the stereonet (which has no depth axis at all, so it cannot
// answer "where in the hole is this?"), and nothing in between. The tadpole plot is what answers the
// questions those two can't:
//   * WHERE down the hole is the structure concentrated — i.e. where are the fault/fracture zones?
//   * Does structural style CHANGE at a lithology contact (the classic "is this contact structural or
//     depositional" question)?
//   * Are the picks internally sane before they ever reach the stereonet — a run of identical
//     azimuths is a logging error, and dip directions fanning through 360° over a short run is a
//     core-orientation error; both are invisible on a stereonet where they just add to the scatter.
//     (TASKS.csv #430: alpha is measured against the core axis, not the orientation line, so erratic
//     alpha points at logging or depth errors — never at the orientation line.)
//
// THE PLOT, following the standard used in Leapfrog / Datamine / Target / LogChief so it reads the way
// a geologist already expects:
//   * Depth increases DOWNWARD on the Y axis (this is a downhole log, not a chart — depth-down is not
//     negotiable).
//   * X is the angle, 0-90°, left to right.
//   * Each pick is a dot ("the tadpole's head") at (angle, depth), with a short TAIL pointing in the
//     structure's dip-direction compass bearing, drawn with north UP the page — so tail direction is
//     read off the plot exactly as it would be off a map. That tail is the whole reason this is a
//     "tadpole" and not a scatter plot: it carries the third number (azimuth) without a third axis.
//
// X-AXIS MODE, and why both are offered:
//   * ALPHA (default) is the angle between the structure and the CORE AXIS — what is physically
//     measured on core, and the number that makes downhole sense: a run of low-alpha picks means
//     structures running along the hole. Computed here from the pick's true dip/dipdir against the
//     hole's own attitude at that depth (stereonet.js's alphaAngle, whose convention is verified
//     against coreOrientation.js's independently-derived alphaBetaFromPole).
//   * TRUE DIP is the geological angle from horizontal. In a vertical hole the two are the same thing
//     reflected (alpha = 90 − dip); in an inclined hole they are genuinely different, and confusing
//     them is a real and common error — hence both, explicitly labelled, never silently one or other.
//
// The lithology track down the left and the structure-frequency histogram down the right exist for the
// correlation questions above: a fracture-frequency spike that lines up with a contact is the single
// most common thing a geologist is looking for here, and requiring them to hold two windows side by
// side to see it would defeat the purpose of the view.
const isOriented = (p) => p.dip != null && p.azimuth != null && p.dip !== "" && p.azimuth !== "" && !isNaN(p.dip) && !isNaN(p.azimuth); // #527

export default function DownholeStructurePlot({ picks, holes, litho = [], onClose, customLayers = [], isChecked = null }) { // customLayers: TASKS.csv #1545; isChecked: #3282
  // Only holes that actually have structure picks are offered — a hole selector listing 37 holes of
  // which 4 have any structural logging is a menu of dead ends.
  // TASKS.csv #527 — a pick with only a measured alpha (non-oriented core, kept by the #427 import) counts too
  const holeIds = useMemo(() => {
    const withPicks = new Set((picks || []).filter((p) => isOriented(p) || Number.isFinite(Number(p.alpha)) && p.alpha !== null && p.alpha !== "").map((p) => p.hole_id));
    return (holes || []).map((h) => h.hole_id).filter((id) => withPicks.has(id)).sort();
  }, [picks, holes]);

  // TASKS.csv #3282 — it opened on the first hole by name (an unchecked Copper Canyon hole on Galore): the first CHECKED hole with picks
  const [holeId, setHoleId] = useState(() => (isChecked && holeIds.find((id) => isChecked(id))) || holeIds[0] || "");
  const [xMode, setXMode] = useState("alpha"); // "alpha" | "dip"
  const [typeFilter, setTypeFilter] = useState("all");
  const [qualityMax, setQualityMax] = useState(""); // TASKS.csv #1545
  const oriLayer = useMemo(() => findOriQualityLayer(customLayers), [customLayers]);
  const qIndex = useMemo(() => (oriLayer ? oriQualityIndex(oriLayer) : null), [oriLayer]);
  const [showFreq, setShowFreq] = useState(true);
  // TASKS.csv #2236 (review #2174, WA gold) — a numeric track beside the tadpoles (RQD %, recovery, any numeric custom layer): structure
  // density read against RQD is this plot's usual use, and only a Litho ribbon was offered
  const { layers: storeLayers = {} } = useStore() || {};
  const numSources = useMemo(() => [
    ...Object.entries(LAYER_META).filter(([k, m]) => m.numeric && (m.kind === "interval" || m.kind === "point") && (storeLayers[k] || []).length).map(([k, m]) => ({ key: k, label: tr(m.label), rows: storeLayers[k] })),
    ...(customLayers || []).filter((c) => (c.rows || []).length && isNumericLayer(c.rows)).map((c) => ({ key: `custom:${c.id}`, label: c.name, rows: c.rows })),
  ], [storeLayers, customLayers]);
  const [numKey, setNumKey] = useState("");
  const numSrc = numSources.find((x) => x.key === numKey) || null;
  const [binSize, setBinSize] = useState(10); // metres, for the frequency histogram

  const activeHole = holeId || holeIds[0] || "";

  const types = useMemo(() => holeTypes(picks, activeHole), [picks, activeHole]);
  // TASKS.csv #5013 — a type this hole does not have is not the filter: All types, in the plot and the select (and the choice is reset)
  const shownType = shownTypeOf(typeFilter, types);
  useEffect(() => { if (shownType !== typeFilter) setTypeFilter(shownType); }, [shownType, typeFilter]);

  // Picks for this hole, with alpha resolved where the hole attitude is known (lib/downholePlotRows.js). A pick whose hole has no usable survey
  // gets alpha = null rather than a guessed value. TASKS.csv #5003 — keyed on the quality limit and its index too, and the note below counts the
  // same eligible rows (a quality-4 pick stayed plotted after "<= 1" until the type changed)
  const plotRows = useMemo(() => downholePlotRows(picks, { hole: activeHole, typeFilter: shownType, qualityMax, qIndex }), [picks, activeHole, shownType, qualityMax, qIndex]);
  const holePicks = plotRows.rows;

  const hasAlpha = holePicks.some((p) => p.alpha != null);
  const effectiveMode = xMode === "alpha" && !hasAlpha ? "dip" : xMode;
  const alphaOnly = holePicks.filter((p) => !p.oriented).length; // #527 — not drawable in true-dip mode
  // TASKS.csv #2792 (split from #2055) — a true dip from alpha / beta rests on the beta reference line chosen at import, as the Stereonet
  // and the Structures pane say; alpha (to the core axis) does not, so the note shows in True dip only, for this hole's shown picks.
  const betaRefs = useMemo(() => betaReferenceCounts(holePicks.filter((p) => p.oriented)), [holePicks]);

  const holeLitho = useMemo(
    () => (litho || []).filter((r) => r.hole_id === activeHole && r.from != null && r.to != null && !isNaN(r.from) && !isNaN(r.to)).sort((a, b) => a.from - b.from),
    [litho, activeHole]
  );

  // Depth range: the hole's own logged length where known, else whatever the data spans. Padded to a
  // round number so the axis labels land on sensible values rather than 187.4 m.
  const maxDepth = useMemo(() => {
    const hole = (holes || []).find((h) => h.hole_id === activeHole);
    const candidates = [
      hole && hole.maxDepth != null && !isNaN(hole.maxDepth) ? Number(hole.maxDepth) : 0,
      ...holePicks.map((p) => p.depth),
      ...holeLitho.map((r) => Number(r.to)),
    ];
    const m = Math.max(0, arrMax(candidates));
    return m > 0 ? Math.ceil(m / 10) * 10 : 100;
  }, [holes, activeHole, holePicks, holeLitho]);

  // TASKS.csv #277 — structure frequency per depth bin: the actual "where are the fault zones" signal.
  const freq = useMemo(() => {
    if (!showFreq) return null;
    const nBins = Math.max(1, Math.ceil(maxDepth / binSize));
    const counts = new Array(nBins).fill(0);
    holePicks.forEach((p) => {
      const i = Math.min(nBins - 1, Math.max(0, Math.floor(p.depth / binSize)));
      counts[i]++;
    });
    return { counts, nBins, max: counts.reduce((m, c) => Math.max(m, c), 0) };
  }, [holePicks, maxDepth, binSize, showFreq]);

  // #2236 — the chosen numeric log's rows in this hole: intervals (from / to) or points (depth)
  const numRows = useMemo(() => {
    if (!numSrc) return null;
    const rows = numSrc.rows.filter((r) => r.hole_id === activeHole && Number.isFinite(Number(r.value)) && r.value !== "" && r.value !== null)
      .map((r) => (r.from != null && r.to != null ? { from: Number(r.from), to: Number(r.to), v: Number(r.value) } : { at: Number(r.depth), v: Number(r.value) }))
      .filter((r) => (r.at != null ? Number.isFinite(r.at) : Number.isFinite(r.from) && r.to > r.from));
    let lo = Infinity, hi = -Infinity;
    for (const r of rows) { if (r.v < lo) lo = r.v; if (r.v > hi) hi = r.v; }
    return { rows: rows.sort((a, b) => (a.at ?? a.from) - (b.at ?? b.from)), lo: Math.min(0, lo), hi: hi > Math.min(0, lo) ? hi : Math.min(0, lo) + 1, points: rows.some((r) => r.at != null) };
  }, [numSrc, activeHole]);

  const depthTicks = useMemo(() => {
    // Aim for ~8-12 labelled depths, on a round step.
    const raw = maxDepth / 10;
    const pow = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => maxDepth / s <= 12) || pow * 10;
    const out = [];
    for (let d = 0; d <= maxDepth + 1e-9; d += step) out.push(Math.round(d * 100) / 100);
    return out;
  }, [maxDepth]);

  // Layout. Lithology track | tadpole panel | frequency track | numeric track (#2236). TASKS.csv #5779 — on screen the figure fills the window; the saved
  // file keeps its own size, so the same picks give the same file whatever the window.
  const figure = (ref, { w = null, h = 520 } = {}) => {
    const big = w != null, H = h, PLOT_H = H - 54, LEFT = 44, RIGHT = 14, GAP = big ? 12 : 8, LITHO_W = big ? 30 : 22, side = big ? Math.max(62, Math.min(144, Math.round(w * 0.15))) : null;
    const FREQ_W = !showFreq ? 0 : side ?? 62, NUM_W = !numSrc ? 0 : side ?? 76;
    const tracks = (showFreq ? GAP + FREQ_W : 0) + (numSrc ? GAP + NUM_W : 0);
    const PLOT_W = big ? Math.max(200, w - LEFT - LITHO_W - GAP - tracks - RIGHT) : 300;
    const W = LEFT + LITHO_W + GAP + PLOT_W + tracks + RIGHT;
    const NX0 = LEFT + LITHO_W + GAP + PLOT_W + (showFreq ? GAP + FREQ_W : 0) + GAP; // the numeric track's left edge
    const X0 = LEFT + LITHO_W + GAP;         // left edge of the tadpole panel
    const Y0 = 34;                          // top edge of every track
    const yFor = (d) => Y0 + (Math.min(maxDepth, Math.max(0, d)) / maxDepth) * PLOT_H;
    const xFor = (ang) => X0 + (Math.min(90, Math.max(0, ang)) / 90) * PLOT_W;
    const TAIL = big ? 16 : 13, DOT = big ? 3.8 : 3.1, F = big ? 11 : 10;
    return (
      <svg ref={ref} width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ background: "#fbfbfc", border: "1px solid #d9dce1", borderRadius: 8 }}>
        {/* Lithology track — the correlation half of this view's purpose. */}
        {holeLitho.map((r, i) => {
          const y1 = yFor(Number(r.from)), y2 = yFor(Number(r.to));
          if (!(y2 > y1)) return null;
          return (
            <rect key={`lt_${i}`} x={44} y={y1} width={LITHO_W} height={Math.max(0.5, y2 - y1)} fill={colorForLithology(r.value)} opacity={0.85}>
              <title>{`${r.value} — ${r.from}–${r.to} m`}</title>
            </rect>
          );
        })}
        <rect x={44} y={Y0} width={LITHO_W} height={PLOT_H} fill="none" stroke="#d9dce1" strokeWidth={1} />
        <text x={44 + LITHO_W / 2} y={Y0 - 6} textAnchor="middle" fontSize={F} fill="#55606e">{tr("Litho")}</text>

        {/* Tadpole panel */}
        <rect x={X0} y={Y0} width={PLOT_W} height={PLOT_H} fill="#ffffff" stroke="#d9dce1" strokeWidth={1} />
        {[0, 15, 30, 45, 60, 75, 90].map((a) => (
          <g key={`vx_${a}`}>
            <line x1={xFor(a)} y1={Y0} x2={xFor(a)} y2={Y0 + PLOT_H} stroke={a % 45 === 0 ? "#e0e3e8" : "#f0f2f4"} strokeWidth={1} />
            <text x={xFor(a)} y={Y0 - 6} textAnchor="middle" fontSize={F} fill="#55606e">{a}</text>
          </g>
        ))}
        <text x={X0 + PLOT_W / 2} y={H - 8} textAnchor="middle" fontSize={F} fill="#55606e">
          {effectiveMode === "alpha" ? tr("Alpha — angle to core axis (°)") : tr("True dip (°)")}
        </text>

        {/* Depth grid + labels (shared by every track, so a spike lines up across all three). */}
        {depthTicks.map((d) => (
          <g key={`dt_${d}`}>
            <line x1={44} y1={yFor(d)} x2={X0 + PLOT_W + (showFreq ? GAP + FREQ_W : 0)} y2={yFor(d)} stroke="#f0f2f4" strokeWidth={1} />
            <text x={40} y={yFor(d) + 3} textAnchor="end" fontSize={F} fill="#55606e">{d}</text>
          </g>
        ))}
        <text x={10} y={Y0 - 18} fontSize={F} fill="#55606e">{tr("Depth (m)")}</text>{/* #3900: a row above "Litho" (at 9 px they already touched) */}

        {/* Lithology CONTACTS extended across the tadpole panel as faint lines — this is what makes
            "does structural style change at the contact" answerable at a glance instead of by
            eye-tracking between two tracks. */}
        {holeLitho.map((r, i) => (
          <line key={`lc_${i}`} x1={X0} y1={yFor(Number(r.from))} x2={X0 + PLOT_W} y2={yFor(Number(r.from))} stroke="#b9a06a" strokeWidth={0.8} strokeDasharray="3 3" opacity={0.7} />
        ))}

        {/* The tadpoles themselves. Tail bearing = the structure's dip direction, north UP. */}
        {holePicks.map((p, i) => {
          const ang = effectiveMode === "alpha" ? p.alpha : p.dip;
          if (ang == null || isNaN(ang)) return null;
          const cx = xFor(ang), cy = yFor(p.depth);
          const color = colorForStructure(p.value);
          // #527 — an alpha-only pick has no dip direction: a hollow dot, no tail
          if (!p.oriented) {
            return (
              <circle key={`tp_${i}`} cx={cx} cy={cy} r={DOT} fill="#ffffff" stroke={color} strokeWidth={1.4}>
                <title>{tr("{v} @ {depth} m — alpha {alpha}° (measured; core not oriented, no dip direction)", { v: p.value || tr("(unlabeled)"), depth: p.depth, alpha: p.alpha.toFixed(1) })}</title>
              </circle>
            );
          }
          const a = (Number(p.azimuth) * Math.PI) / 180;
          const tx = cx + TAIL * Math.sin(a), ty = cy - TAIL * Math.cos(a);
          return (
            <g key={`tp_${i}`}>
              <line x1={cx} y1={cy} x2={tx} y2={ty} stroke={color} strokeWidth={1.4} opacity={0.95} />
              <circle cx={cx} cy={cy} r={DOT} fill={color} stroke="#1a2028" strokeWidth={0.5}>
                <title>{tr("{v} @ {depth} m — dip {dip}° / dipdir {azimuth}°{v2}", { v: p.value || tr("(unlabeled)"), depth: p.depth, dip: deg1(p.dip), azimuth: deg1(p.azimuth), v2: p.alpha != null ? ` · alpha ${p.alpha.toFixed(1)}°${p.alphaMeasured ? tr(" (measured)") : ""}` : "" })}</title>
              </circle>
            </g>
          );
        })}

        {/* Frequency track: picks per depth bin. */}
        {freq && (
          <>
            <rect x={X0 + PLOT_W + GAP} y={Y0} width={FREQ_W} height={PLOT_H} fill="#ffffff" stroke="#d9dce1" strokeWidth={1} />
            <text x={X0 + PLOT_W + GAP + FREQ_W / 2} y={Y0 - 6} textAnchor="middle" fontSize={F} fill="#55606e">n/{binSize}m</text>
            {freq.counts.map((c, i) => {
              if (!c) return null;
              const y1 = yFor(i * binSize), y2 = yFor(Math.min(maxDepth, (i + 1) * binSize));
              const w = freq.max > 0 ? (c / freq.max) * (FREQ_W - 2) : 0;
              return (
                <rect key={`fq_${i}`} x={X0 + PLOT_W + GAP + 1} y={y1} width={w} height={Math.max(0.8, y2 - y1 - 0.5)} fill="#2f6fe0" opacity={0.55}>
                  <title>{tr("{c} pick(s) between {v} and {v2} m", { c, v: i * binSize, v2: Math.min(maxDepth, (i + 1) * binSize) })}</title>
                </rect>
              );
            })}
            <text x={X0 + PLOT_W + GAP + FREQ_W - 2} y={H - 8} textAnchor="end" fontSize={F} fill="#65717e">{tr("max {v}", { v: freq.max })}</text>
          </>
        )}
        {/* TASKS.csv #2236 — the numeric track: bars for intervals, a line for points, from the track's lowest value (0 or below) to its highest */}
        {numSrc && numRows && (() => {
          const xv = (v) => NX0 + 1 + ((v - numRows.lo) / (numRows.hi - numRows.lo)) * (NUM_W - 2);
          return <g>
            <rect x={NX0} y={Y0} width={NUM_W} height={PLOT_H} fill="#ffffff" stroke="#d9dce1" strokeWidth={1} />
            <text x={NX0 + NUM_W / 2} y={Y0 - 6} textAnchor="middle" fontSize={F} fill="#55606e">{numSrc.label.length > 14 ? numSrc.label.slice(0, 13) + "…" : numSrc.label}<title>{numSrc.label}</title></text>
            {numRows.points
              ? <polyline fill="none" stroke="#7d3c98" strokeWidth={1} points={numRows.rows.filter((r) => r.at != null && r.at <= maxDepth).map((r) => `${xv(r.v).toFixed(1)},${yFor(r.at).toFixed(1)}`).join(" ")} />
              : numRows.rows.map((r, i) => { const y1 = yFor(r.from), y2 = yFor(r.to); return y2 > y1 ? <rect key={`nm_${i}`} x={NX0 + 1} y={y1} width={Math.max(0, xv(r.v) - NX0 - 1)} height={Math.max(0.6, y2 - y1 - 0.3)} fill="#7d3c98" opacity={0.55}><title>{`${numSrc.label}: ${r.v} — ${r.from}–${r.to} m`}</title></rect> : null; })}
            <text x={NX0 + 2} y={H - 8} fontSize={F} fill="#65717e">{+numRows.lo.toPrecision(3)}</text>
            <text x={NX0 + NUM_W - 2} y={H - 8} textAnchor="end" fontSize={F} fill="#65717e">{+numRows.hi.toPrecision(3)}</text>
            {!numRows.rows.length && <text x={NX0 + NUM_W / 2} y={Y0 + 20} textAnchor="middle" fontSize={F} fill="#65717e">{tr("none in this hole")}</text>}
          </g>;
        })()}
      </svg>
    );
  };

  const plotRef = useRef(null), fileRef = useRef(null), [box, setBox] = useState({ w: 1086, h: 436 }), [saving, setSaving] = useState(false);
  useEffect(() => {
    const el = plotRef.current; if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => { const w = Math.max(420, Math.floor(el.clientWidth)), h = Math.max(200, Math.floor(el.clientHeight)); setBox((o) => (o.w === w && o.h === h ? o : { w, h })); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const exportSvg = () => {
    flushSync(() => setSaving(true)); // the file's own figure, drawn for the moment it is read
    const svgEl = fileRef.current;
    if (svgEl) {
      // TASKS.csv #1048 / #1068 — the hole, how to read the tails (north up) and the keys, drawn into the file
      const lithoCodes = [...new Set(holeLitho.map((r) => r.value).filter(Boolean))];
      const furniture = tadpoleFurniture({ hole: activeHole, alpha: effectiveMode === "alpha", picks: holePicks.length, types, typeColor: colorForStructure, lithoCodes, lithColor: colorForLithology, date: localDate() }); // #1017 — in lib, tested
      const content = exportSvgMarkup(svgEl, { furniture }).markup;
      saveFile({ suggestedName: `tadpole_${activeHole || "hole"}.svg`, filters: [{ name: "SVG", extensions: ["svg"] }], content, encoding: "text" });
    }
    setSaving(false);
  };

  const heading = tr("Downhole structure");
  const w = { quality: tr("Orientation quality ≤"), track: tr("Numeric track") }; // each name once
  const chip = (name, value) => <span className="ge-stat">{name} <b><bdi dir="ltr">{value}</bdi></b></span>;
  const field = (label, width, value, onChange, options, more = {}) => (
    <label style={{ ...rowLabel, width }} title={more.title}>{label}<select value={value} onChange={onChange} style={sel} aria-label={more.aria}>{options}</select></label>
  );
  const screen = !holeIds.length ? (
    <div style={{ padding: "28px 8px", fontSize: "var(--font-size-base)", color: "#55606e", lineHeight: 1.6 }}>{tr("No structure picks with a dip and dip direction, or a measured alpha, yet. Import a structure layer, or save picks from Core Orientation.")}</div>
  ) : (
    <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: "8px 12px", flexWrap: "wrap", alignItems: "flex-end", flexShrink: 0 }}>
        {field(tr("Hole"), 140, activeHole, (e) => setHoleId(e.target.value), holeIds.map((h) => <option key={h} value={h}>{h}</option>))}
        {field(tr("X axis"), 180, xMode, (e) => setXMode(e.target.value), <><option value="alpha">{tr("Alpha (to core axis)")}</option><option value="dip">{tr("True dip")}</option></>,
          { title: tr("Alpha: the angle to the core axis; it shows runs of hole-parallel structures. True dip: the angle from horizontal.") })}
        <label style={{ ...rowLabel, width: 150 }}>{tr("Structure type")}<select value={shownType} onChange={(e) => setTypeFilter(e.target.value)} style={sel}>
            <option value="all">{tr("All types")}</option>
            {types.map((t) => <option key={t} value={t}>{t}</option>)}
          </select></label>
        {field(tr("Frequency per"), 100, showFreq ? binSize : "", (e) => { setShowFreq(e.target.value !== ""); if (e.target.value !== "") setBinSize(Number(e.target.value)); },
          <><option value="">{tr("Off")}</option>{[1, 2, 5, 10, 20, 25].map((b) => <option key={b} value={b}>{b} m</option>)}</>, { title: tr("Structure picks per depth bin — a spike is a fracture/fault zone.") })}
        {/* TASKS.csv #1545 — the orientation-line quality logged as an interval table (Lawyers' OriCore 1 / 2 / 3) */}
        {oriLayer && field(w.quality, 140, qualityMax, (e) => setQualityMax(e.target.value), <><option value="">{tr("Any quality")}</option>{qualityLevels(qIndex).map((q) => <option key={q} value={q}>{q}</option>)}</>,
          { aria: w.quality, title: tr("The layer \"{name}\" logs orientation-line quality per interval; picks in an interval above this quality are left out. Picks with no logged quality are kept.", { name: oriLayer.name }) })}
        {/* #2236 */}
        {numSources.length > 0 && field(w.track, 150, numKey, (e) => setNumKey(e.target.value), <><option value="">{tr("— none —")}</option>{numSources.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</>,
          { aria: w.track, title: tr("A numeric log of this hole beside the tadpoles (RQD %, recovery, a custom layer): structure density read against it.") })}
      </div>
      <div style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center", flexShrink: 0, fontSize: "var(--font-size-sm)", color: "#1a2028" }}>
        {chip(tr("Picks"), holePicks.length)}{chip(tr("Alpha only"), alphaOnly)}{freq && chip(tr("Most in {n} m", { n: binSize }), freq.max)}
        <span style={{ color: "#55606e", marginInlineStart: 5 }}>{tr("Tail: dip direction, north up.")}{oriLayer && qualityMax !== "" ? ` ${qualityNote(plotRows.quality, qualityMax, tr)}` : ""}</span>
      </div>
      {effectiveMode === "dip" && betaRefs.top + betaRefs.bottom > 0 && <div role="note" style={warn}>{[betaRefs.bottom && tr("{n} of these picks were oriented from alpha / beta, beta from the {ref}-of-hole line, as chosen on import. From the other line each would plot elsewhere, by tens of degrees for some.", { n: betaRefs.bottom.toLocaleString(), ref: tr("bottom") }), betaRefs.top && tr("{n} of these picks were oriented from alpha / beta, beta from the {ref}-of-hole line, as chosen on import. From the other line each would plot elsewhere, by tens of degrees for some.", { n: betaRefs.top.toLocaleString(), ref: tr("top") })].filter(Boolean).join(" ")}</div>}{/* #2792 */}
      {effectiveMode === "dip" && alphaOnly > 0 && <div style={warn}>{tr("{alphaOnly} {v} (non-oriented core) have no true dip: switch to alpha to see them. The frequency track counts them.", { alphaOnly, v: tr(alphaOnly === 1 ? "alpha-only pick" : "alpha-only picks") })}</div>}
      {xMode === "alpha" && !hasAlpha && <div style={warn}>{tr("Showing TRUE DIP: alpha needs this hole's attitude at each pick's depth, which requires collar and survey data for {activeHole}.", { activeHole })}</div>}
      <div ref={plotRef} dir="ltr" style={{ flex: "1 1 0", minHeight: 260 /* a short window scrolls instead of flattening the plot */, minWidth: 0, position: "relative", overflow: "hidden" }}>
        <div style={{ position: "absolute", inset: 0 }}>{figure(null, box)}</div>
        {saving && <div hidden>{figure(fileRef)}</div>}
      </div>
      {types.length > 1 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "3px 14px", maxHeight: 44, overflowY: "auto", flexShrink: 0, fontSize: "var(--font-size-sm)", color: "#1a2028" }}>
          {types.map((t) => <span key={t} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><span style={{ width: 9, height: 9, borderRadius: 5, background: colorForStructure(t) }} /><bdi>{t}</bdi></span>)}
        </div>
      )}
    </div>
  );
  const help = <DialogHelpCard lines={[
    tr("Each dot sits at its angle and its depth; the tail points in the structure's dip direction, north up the page: a tail pointing right is dipping east."),
    tr("A hollow dot is an alpha-only pick (core not oriented): it has no dip direction, so no tail."), /* #527 */
    tr("Clustered tails: a consistent set. Tails fanning through 360° over a short interval: usually a core-orientation problem. Alpha needs no orientation line: a jump between adjacent picks is a logging or depth error."),
  ]} />;
  const steps = [{ key: "plot", label: heading, render: () => screen, primary: { label: <><Download size={12} />{" "}{tr("Export SVG")}</>, onClick: exportSvg, disabled: !holeIds.length } }];
  return <StepDialog title={heading} onClose={onClose} steps={steps} at={0} onAt={() => {}} inlineHint cancelLabel={tr("Close")} help={help} width="min(1120px, 95vw)" panelStyle={{ height: "min(90vh, 900px)" }} />;
}

const rowLabel = { fontSize: "var(--font-size-xs)", color: "#55606e", display: "flex", flexDirection: "column", gap: 2 };
const sel = { background: "#ffffff", border: "1px solid #d9dce1", borderRadius: 6, padding: "5px 6px", minHeight: 32, boxSizing: "border-box", width: "100%", color: "#1a2028", fontSize: "var(--font-size-base)" };
const warn = { background: "#fdf6ec", border: "1px solid #e6d3b3", borderRadius: 8, padding: "7px 11px", fontSize: "var(--font-size-sm)", color: "#6b4e20", lineHeight: 1.4, flexShrink: 0 };
