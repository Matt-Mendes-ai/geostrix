// TASKS.csv #650 — "we need to find a way to introduce structural trends in geology models and grade models"
import { surfaceOptionLabels } from "../lib/viewer/surfaceLabels.js"; // TASKS.csv #1192
import { iconAction } from "../lib/a11y.js"; // TASKS.csv #687 — Enter / Space on the icon actions
// (Matt, with Leapfrog's Trend tab). Named trends saved with the project (structuralTrends), each a plane (dip, dip
// azimuth), the direction of greatest continuity in it (pitch) and the ellipsoid ratios; every model type picks
// one or none. The maths is lib/trend.js; this is the list, the editor and the "used by" table.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Eye, EyeOff, Plus, Trash2, Pencil } from "./icons.js";
import { cleanTrend, describeTrend, DEFAULT_TREND, planeFromPoles, poleOf, planeFromPoints } from "../lib/trend.js";
import { fisherStats, fabricShape } from "../lib/stereonet.js"; // TASKS.csv #672
import { fitPlane } from "../lib/vein.js"; // TASKS.csv #672 — planarity / collinearity
import { samplesTrendByArea, samplesTrend } from "../lib/samplesTrend.js"; // TASKS.csv #3593 — a trend from the grades; samplesTrend: #3769
import { planeVsDrilling } from "../lib/drillingPlane.js"; // TASKS.csv #3769 — is the plane the drilling's own?
import { startingTrendPlane, MIN_TOP_HOLES } from "../lib/trendStart.js"; // TASKS.csv #2428
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import MoreFold from "./MoreFold.jsx"; // TASKS.csv #3939 — detail behind a closed More
import { useStore } from "../lib/store.jsx"; // TASKS.csv #2779 — the drill spacing and the sample length
import { trendThinness, trendContext } from "../lib/trendThin.js"; // TASKS.csv #2779
import { parseDecimal } from "../lib/parseDecimal.js"; // TASKS.csv #3926
import { askConfirm } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import { inMetresXY } from "../lib/metreUnits.js"; // TASKS.csv #5367
import { metresBlock } from "../lib/metresBlock.js";
// TASKS.csv #3926 — these boxes keep their own draft (applied on blur / Enter, Escape cancels: #670, #3683), so they are not the shared NumberInput:
// text boxes whose text is read with parseDecimal, so '0,05' is 0.05 as there; a text it cannot read is not applied (NaN)
const numOf = (x) => { const r = parseDecimal(String(x ?? "")); return r.ok && !r.empty ? r.value : NaN; };

export const TREND_USERS = [
  ["implicit", "Geology models (implicit surfaces, stacks)"], // stack faults follow the stack's trend
  ["structural", "Structural surfaces"], // TASKS.csv #679 — a fault is oblique to the stratigraphic trend by definition: its own slot, none by default
  ["alteration", "Alteration halos"],
  ["gradeShell", "Grade shells"],
  ["estimation", "Block estimation"],
  ["geoml", "Predictive (geoML)"],
  ["explicit", "Explicit surfaces"], // TASKS.csv #881
];
const newId = () => `trend_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

// TASKS.csv #670 — a number field edited as a draft and applied on blur / Enter (Escape cancels). Every keystroke used
// to go through cleanTrend: typing "1" into Maximum of 3:2:1 re-sorted to 2:1:1 under the cursor, a leading "0" of
// 0.5 became 0.001, clearing a field to retype it snapped it to 0.
function DraftNumber({ value, onCommit, label, style, ...rest }) {
  const [draft, setDraft] = useState(null);
  const commit = () => {
    if (draft == null) return;
    const v = numOf(draft); // #3926: '0,05' reads as 0.05
    setDraft(null);
    if (Number.isFinite(v) && v !== Number(value)) onCommit(v);
  };
  return (
    <input type="text" inputMode="decimal" value={draft ?? String(value)} aria-label={label} style={style} {...rest}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); else if (e.key === "Escape") setDraft(null); }} />
  );
}

// #670 — the three ratios as one editor: what was typed stays on screen and the set is applied as soon as it is in
// order (Maximum >= Intermediate >= Minimum, all above zero), whichever field is edited first. They are no longer
// reordered behind the user's back: Leapfrog lists its three values per AXIS (along the pitch / across it in the
// plane / across the plane), and its "Max 2, Intermed 3" was silently turned into 3 along the pitch.
// TASKS.csv #3683 (Fireweed rehearsal round 3) — the boxes kept their own copy of the ratios: after 'Set the plane from' (5.6 : 1.8 : 1 stored) they
// still showed 3 : 2 : 1, and a click into a box and out wrote the old ratios back. They now follow the trend's ratios when those change from
// outside, and leaving a box applies only what was typed.
function RatiosEditor({ trend, onApply, field, inputStyle, small }) {
  const [vals, setVals] = useState(() => ({ ...trend.ratios }));
  const [msg, setMsg] = useState(null);
  const typed = useRef(false);
  const stored = `${trend.ratios.max}:${trend.ratios.int}:${trend.ratios.min}`;
  useEffect(() => { typed.current = false; setVals({ ...trend.ratios }); setMsg(null); }, [stored]); // the trend's ratios changed (a fit, an undo)
  const tryApply = (next) => {
    const r = { max: numOf(next.max), int: numOf(next.int), min: numOf(next.min) }; // #3926: '0,05' reads as 0.05
    if (![r.max, r.int, r.min].every((v) => Number.isFinite(v) && v > 0)) { setMsg(tr("Each ratio must be a number above zero — not applied yet.")); return; }
    if (!(r.max >= r.int && r.int >= r.min)) {
      setMsg(tr("Not applied yet: the ratios must go Maximum ≥ Intermediate ≥ Minimum (now {max} : {int} : {min}). Leapfrog lists its values per axis — if its largest one is the in-plane axis across the pitch, enter it as Maximum and add 90° to the pitch.", { max: r.max, int: r.int, min: r.min }));
      return;
    }
    setMsg(null); typed.current = false;
    if (r.max !== trend.ratios.max || r.int !== trend.ratios.int || r.min !== trend.ratios.min) onApply(r);
  };
  const box = (key, label) => (
    <label style={field}>{label}
      <input type="text" inputMode="decimal" value={vals[key]} aria-label={tr("{name} ratio {label}", { name: trend.name, label })} style={{ ...inputStyle, width: "100%" }}
        onChange={(e) => { typed.current = true; setVals((v) => ({ ...v, [key]: e.target.value })); }}
        onBlur={() => { if (typed.current) tryApply(vals); }}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); else if (e.key === "Escape") { typed.current = false; setVals({ ...trend.ratios }); setMsg(null); } }} />
    </label>
  );
  return (
    <>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 6 }}>{box("max", tr("Maximum"))}{box("int", tr("Intermediate"))}{box("min", tr("Minimum"))}</div>
      {msg && <div role="status" style={{ ...small, color: "var(--color-warn-text)" }}>{msg}</div>}
    </>
  );
}

// structurePicks: [{ value (code), dip, azimuth (dip direction) }]; surfaces: [{ id, name }]; surfacePoints(id) -> [{x, y, z}]
// units: the logged lithology codes; unitTopPoints(code) -> [{x, y, z}] (east, north, up) of each hole's top of it (#2428)
export default function TrendsPanel({ structuralTrends, setStructuralTrends, structurePicks, surfaces, surfacePoints, units = [], unitTopPoints = null, sampleElements = [], samplePoints = null /* #3593 */, drillingPoints = null /* #3769 */, onView, viewingId, small, inputStyle }) {
  const { trends = [], use = {} } = structuralTrends || {};
  const [editId, setEditId] = useState(null);
  const [note, setNote] = useState(null); // { id, text, short (the line in view; the text is a click away), calm (not amber) }
  const [chosen, setChosen] = useState({}); // TASKS.csv #5779 — trend id -> { src, at }: what "Plane from" set, shown until a number of the plane is changed
  // TASKS.csv #2779 — how thin each trend's search is across its plane, against the drill spacing and a typical sample (only with a trend)
  const { collars = [], assays = [], layers = {} } = useStore() || {};
  const hasTrends = trends.length > 0;
  const ctx = useMemo(() => (hasTrends ? trendContext(collars, assays, layers.litho) : { spacingM: null, sampleM: null }), [hasTrends, collars, assays, layers.litho]);
  const metres = (v) => (v >= 10 ? Math.round(v) : Number(v.toPrecision(2))).toLocaleString();
  const codes = useMemo(() => {
    const m = new Map();
    (structurePicks || []).forEach((p) => { if (Number.isFinite(p.dip) && Number.isFinite(p.azimuth)) m.set(String(p.value ?? "?"), (m.get(String(p.value ?? "?")) || 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [structurePicks]);

  const update = (id, patch) => setStructuralTrends((s) => ({ ...s, trends: s.trends.map((t) => (t.id === id ? cleanTrend({ ...t, ...patch }) : t)) }));
  const planeOf = (t) => [t.dip, t.dipAzimuth, t.pitch, t.ratios.max, t.ratios.int, t.ratios.min].join("|");
  const take = (t, src, patch) => { setChosen((c) => ({ ...c, [t.id]: { src, at: planeOf(cleanTrend({ ...t, ...patch })) } })); update(t.id, patch); };
  // TASKS.csv #2428 — a new trend starts from the data (the tops of the unit logged in the most holes), or flat, never at a
  // steep made-up plane; the note says which, and that the ratios are a starting guess
  const add = () => {
    const start = startingTrendPlane(unitTopPoints ? (units || []).map((code) => ({ code, pts: unitTopPoints(code) || [] })) : []);
    const t = { ...cleanTrend({ ...DEFAULT_TREND, name: `Trend ${trends.length + 1}`, dip: start.dip, ...(start.dipAzimuth != null ? { dipAzimuth: start.dipAzimuth } : {}) }), id: newId() };
    setStructuralTrends((s) => ({ ...s, trends: [...(s.trends || []), t] }));
    setEditId(t.id);
    setNote({ id: t.id, short: start.code != null ? tr("Started from {n} tops of {code}; pitch and ratios are a guess.", { n: start.n, code: start.code }) : tr("Started flat; pitch and ratios are a guess."), text: (start.code != null
      ? tr("Started from the best-fit plane of {n} logged tops of {code}: dip {dip}° → {az}°.", { code: start.code, n: start.n, dip: start.dip.toFixed(1), az: start.dipAzimuth.toFixed(1) })
        + (start.planarity != null && start.planarity > 0.25 ? " " + tr("Those tops are far from planar, so this plane is a rough average.") : "")
      : tr("Started flat (dip 0°): no logged unit has tops in enough holes to fit a plane."))
      + " " + tr("The pitch and the ratios {max} : {int} : {min} are a starting guess, not measured. Type the plane or set it from the data below.", { max: t.ratios.max, int: t.ratios.int, min: t.ratios.min }) });
  };
  const remove = (id) => setStructuralTrends((s) => ({ trends: s.trends.filter((t) => t.id !== id), use: Object.fromEntries(Object.entries(s.use || {}).filter(([, v]) => v !== id)) }));
  const setUse = (tool, id) => setStructuralTrends((s) => ({ ...s, use: { ...(s.use || {}), [tool]: id || undefined } }));

  const setFrom = (t, src) => {
    if (!src) return;
    const [kind, key] = src.split(":");
    // TASKS.csv #3593 — the samples of an element at or above a cut-off: the plane, its pitch and its ratios from their three spreads (lib/samplesTrend.js)
    if (metresBlock() && (kind === "samples" || kind === "tops")) { setNote({ id: t.id, text: metresBlock() }); return; } // #5367: hole paths are wrong in feet
    if (kind === "samples") {
      const r = samplePoints?.(key);
      // grouped first: one plane through bodies km apart joins them (all of Macpass gave spreads of 19,945 m); the main area alone, or none
      const area = r?.pts?.length ? samplesTrendByArea(r.pts) : null, st = area?.trend || null;
      if (!st && area?.groups?.length > 1) { setNote({ id: t.id, text: tr("Not set: the {n} {el} samples at or above {cut} {unit} lie in {k} areas over 500 m apart ({sizes} samples); one plane would join separate bodies. Set Holes to one area's checked holes, then set the plane again.", { n: r.pts.length.toLocaleString(), el: key, cut: r.cutoff, unit: r.unit || "", k: area.groups.length, sizes: area.groups.slice(0, 6).join(", ") + (area.groups.length > 6 ? ", …" : "") }) }); return; }
      if (!st) { setNote({ id: t.id, text: tr("Not set: too few {el} samples at or above the cut-off, or they lie along one line, to fix a plane.", { el: key }) }); return; }
      // TASKS.csv #3769 — tested against the drilling (all the area's samples, grade ignored): the drilling's own shape is not set
      const dv = drillingPoints ? planeVsDrilling(st, drillingPoints() || [], st.n, { usedPts: r.pts }) : null;
      const dvArgs = dv ? { all: dv.all.n.toLocaleString(), adip: dv.all.dip.toFixed(0), adir: dv.all.dipAzimuth.toFixed(0), ang: Math.round(dv.angleDeg), draw: Math.round(dv.drawDeg), k: dv.within, h: dv.holes } : null;
      const floorText = r.floor ? tr("{pct} % of the {el} samples sit at {cut} {unit}, the column's lowest value (a detection floor): the cut-off takes all of them.", { pct: Math.round(100 * r.floor), el: key, cut: r.cutoff, unit: r.unit || "" }) + " " : "";
      if (dv?.drilling) { setNote({ id: t.id, text: floorText + tr("Not set: this plane ({dip}° → {az}°) is the shape of the drilling: all {all} samples, grade ignored, lie on {adip}° → {adir}° ({ang}° away, where random draws land up to {draw}° from it), and {k} of the {h} holes run within 30° of it, so they cannot test its dip. Type the plane from structural measurements or the geology.", { n: st.n.toLocaleString(), el: key, cut: r.cutoff, unit: r.unit || "", dip: st.dip.toFixed(0), az: st.dipAzimuth.toFixed(0), ...dvArgs }) }); return; }
      const namedAuto = /^(Stereonet mean|Mean of .+|Plane of .+) \(\d+° → \d+°\)$/.test(t.name || "") || /^Trend \d+$/.test(t.name || "");
      take(t, src, { dip: Math.round(st.dip * 10) / 10, dipAzimuth: Math.round(st.dipAzimuth * 10) / 10, pitch: st.pitch, ratios: st.ratios, ...(namedAuto ? { name: `Plane of ${key} >= ${r.cutoff} (${st.dip.toFixed(0)}° → ${st.dipAzimuth.toFixed(0)}°)` } : {}) });
      setNote({ id: t.id, src, short: tr("From {n} {el} samples at or above {cut} {unit}: the grades, not the structure.", { n: st.n.toLocaleString(), el: key, cut: r.cutoff, unit: r.unit || "" }), text: tr("Dip {dip}° → {az}°, pitch {pitch}°, ratios {max} : {int} : {min} from the {n} {el} samples at or above {cut} {unit} (their 90th percentile): their spreads are {a} × {b} × {c} m. A trend from the grades, not from structure: check it in 3D (View) before modelling with it.", { dip: st.dip.toFixed(1), az: st.dipAzimuth.toFixed(1), pitch: st.pitch, max: st.ratios.max, int: st.ratios.int, min: st.ratios.min, n: st.n.toLocaleString(), el: key, cut: r.cutoff, unit: r.unit || "", a: Math.round(2 * st.spreads[0]), b: Math.round(2 * st.spreads[1]), c: Math.round(2 * st.spreads[2]) })
        + (area.leftOut ? " " + tr("{n} samples in other areas more than 500 m away were left out.", { n: area.leftOut.toLocaleString() }) : "")
        + (dv ? " " + tr("Tested against the drilling: {ang}° from the plane of all {all} samples of the area, grade ignored ({adip}° → {adir}°); {k} of the {h} holes run within 30° of it.", dvArgs) : "") + (floorText ? " " + floorText.trim() : "") }); // #3769
      return;
    }
    let plane = null, what = "", why = "", short = "", calm = false; // why: TASKS.csv #3779 (2) — what a refusal to fit a plane has to say
    if (kind === "code") {
      const all = (structurePicks || []).filter((p) => String(p.value ?? "?") === key);
      const picks = all.filter((p) => Number.isFinite(p.dip) && Number.isFinite(p.azimuth));
      const unoriented = all.length - picks.length;
      plane = planeFromPoles(picks.map((p) => poleOf(p.dip, p.azimuth)));
      // TASKS.csv #672 — the stereonet's own statistics: spread (alpha95), shape, and the girdle refusal it applies,
      // so a near-random or folded population is not turned into a confident trend plane without a word.
      const st = picks.length >= 2 ? fisherStats(picks) : null;
      const fab = st ? fabricShape(st.s1, st.s2, st.s3, picks.length) : null;
      if (fab && picks.length >= 4 && fab.shape === "girdle") {
        setNote({ id: t.id, text: tr("Not set: the {picks} {key} picks form a girdle (spread along a great circle: a fold), so one mean plane is not a real orientation. Filter to one fold limb in the Stereonet, or use the fold axis.", { picks: picks.length, key }) });
        return;
      }
      // #1066 — no α95 for a population random planes would match (k ≈ 2 with the stereonet's hemisphere-aligned estimate)
      // TASKS.csv #1116 — whole phrases with their own plurals, in the interface language
      const SHAPE = { cluster: tr("cluster"), girdle: tr("girdle"), weak: tr("weak"), moderate: tr("moderate"), few: tr("few") };
      const quality = st ? ` (S1 ${st.s1.toFixed(2)}, ${st.noPreferred ? tr("k {k}, no preferred orientation", { k: st.k.toFixed(1) }) : `α95 ${st.alpha95.toFixed(1)}°`}, ${picks.length < 4 ? tr("too few picks to judge the shape") : SHAPE[fab.shape] || fab.shape})` : "";
      const warn = st?.noPreferred && picks.length >= 4 ? " " + tr("The picks are no more aligned than random planes — this plane is not a real orientation; check them on the Stereonet before relying on it.")
        : fab && picks.length >= 4 && fab.shape === "weak" ? " " + tr("The picks barely share an orientation (weak fabric) — check them on the Stereonet before relying on this plane.") : "";
      short = st?.noPreferred && picks.length >= 4 ? tr("Mean of {n} readings, no more aligned than random planes: not a real orientation.", { n: picks.length })
        : fab && picks.length >= 4 && fab.shape === "weak" ? tr("Mean of {n} readings that barely share an orientation.", { n: picks.length }) : tr("Mean of {n} readings. Not corrected for drilling direction.", { n: picks.length });
      what = tr(picks.length === 1 ? "the mean of {n} {key} measurement" : "the mean of {n} {key} measurements", { n: picks.length, key }) + quality
        + (unoriented ? "; " + tr(unoriented === 1 ? "{n} {key} row has no dip / dip direction and was left out" : "{n} {key} rows have no dip / dip direction and were left out", { n: unoriented, key }) : "")
        + "." + warn + " " + tr("Not corrected for drillhole sampling bias (Terzaghi) — the Stereonet can");
    } else if (kind === "flat") { // #2428
      plane = { dip: 0, dipAzimuth: t.dipAzimuth };
      what = tr("a horizontal plane"); short = tr("Flat. Pitch and ratios unchanged."); calm = true;
    } else if (kind === "tops") { // #2428 — the best-fit plane of one unit's tops (the code may hold a colon)
      const code = src.slice(src.indexOf(":") + 1);
      const pts = unitTopPoints?.(code) || [];
      const fit = pts.length >= 3 ? fitPlane(pts) : null;
      if (fit && fit.collinearity < 0.02) { setNote({ id: t.id, text: tr("Not set: the tops of {code} lie along a single line of holes, so no plane is fixed by them.", { code }) }); return; }
      plane = pts.length >= MIN_TOP_HOLES ? planeFromPoints(pts) : null;
      if (!plane) why = tr("{code} has {n} top(s) here and a plane needs at least {min}. A unit has a top only where a younger unit lies above it in the Modelling codes order: the youngest has none.", { code, n: pts.length, min: MIN_TOP_HOLES });
      const rough = fit && Number.isFinite(fit.planarity) ? fit.planarity : null;
      what = tr("the best-fit plane of {n} logged tops of {code}", { code, n: pts.length })
        + (rough != null ? ` (${tr("RMS off the plane {pct}% of its extent", { pct: (rough * 100).toFixed(0) })}${rough > 0.25 ? " — " + tr("far from planar: this surface is not well described by one plane") : ""})` : "");
      // TASKS.csv #3769 — tops logged in holes that lie in their plane: said, as a caution (the tops are geology, not grades)
      short = rough > 0.25 ? tr("Plane of {n} logged tops, far from planar.", { n: pts.length }) : tr("Plane of {n} logged tops.", { n: pts.length }); calm = !(rough > 0.25);
      const dvt = plane && drillingPoints ? planeVsDrilling({ ...plane, ratios: samplesTrend(pts)?.ratios }, drillingPoints() || [], pts.length, { usedPts: pts }) : null;
      if (dvt?.drilling) { short = tr("Plane of {n} logged tops, close to the shape of the drilling.", { n: pts.length }); calm = false; } if (dvt?.drilling) what += " — " + tr("close to the shape of the drilling: all {all} samples of the area lie on {adip}° → {adir}° ({ang}° away) and {k} of the {h} holes run within 30° of it, so they do not test its dip; check it against structural measurements", { all: dvt.all.n.toLocaleString(), adip: dvt.all.dip.toFixed(0), adir: dvt.all.dipAzimuth.toFixed(0), ang: Math.round(dvt.angleDeg), k: dvt.within, h: dvt.holes });
    } else if (kind === "surface") {
      const s = (surfaces || []).find((x) => x.id === key);
      const pts = inMetresXY(surfacePoints?.(key) || []); // #5367
      plane = planeFromPoints(pts);
      if (!plane) why = tr("{name} gave {n} point(s), too few to fix a plane.", { name: s?.name || tr("the surface"), n: pts.length });
      // TASKS.csv #672 — how planar the surface is (vein.js fitPlane: RMS off the plane over its in-plane spread) and a
      // refusal for points along one line, where the plane could rotate freely about it. A sphere, a fold or a closed
      // shell all used to return a confident dip.
      const fit = pts.length >= 3 ? fitPlane(pts) : null;
      if (fit && fit.collinearity < 0.02) { setNote({ id: t.id, text: tr("Not set: the points of {v} lie along a single line, so no plane is fixed by them.", { v: s?.name || tr("this surface") }) }); return; }
      const closed = /shell|envelope|halo|solid/i.test(`${s?.type || ""} ${s?.name || ""}`);
      const rough = fit && Number.isFinite(fit.planarity) ? fit.planarity : null;
      short = closed ? tr("Flattening plane of {name}, a closed shell.", { name: s?.name || tr("the surface") }) : rough > 0.25 ? tr("Plane of {name}, far from planar.", { name: s?.name || tr("the surface") }) : tr("Plane of {name}.", { name: s?.name || tr("the surface") }); calm = !closed && !(rough > 0.25);
      what = tr("the best-fit plane of {name}", { name: s?.name || tr("the surface") })
        + (rough != null ? ` (${tr("RMS off the plane {pct}% of its extent", { pct: (rough * 100).toFixed(0) })}${rough > 0.25 ? " — " + tr("far from planar: this surface is not well described by one plane") : ""})` : "")
        + (closed ? " — " + tr("a closed shell: this is its flattening plane, not a contact") : "");
    }
    if (!plane) { setNote({ id: t.id, text: why ? tr("Not enough data to fit a plane: {why}", { why }) : tr("Not enough data to fit a plane.") }); return; }
    // TASKS.csv #1237 — a name that states the plane follows it; a name the geologist typed stays
    const autoName = /^(Stereonet mean|Mean of .+|Plane of .+) \(\d+° → \d+°\)$/.test(t.name || "") || /^Trend \d+$/.test(t.name || "") || /^Trend: (strike \d+°|\d+° → \d+°)$/.test(t.name || "") /* #4224 (1): the trend helper's names */; // #3779 (7) — the name a new trend starts with is not one the geologist typed
    const plan = ` (${plane.dip.toFixed(0)}° → ${plane.dipAzimuth.toFixed(0)}°)`;
    take(t, src, { dip: Math.round(plane.dip * 10) / 10, dipAzimuth: Math.round(plane.dipAzimuth * 10) / 10, ...(autoName ? { name: (kind === "code" ? `Mean of ${key}` : kind === "flat" ? "Plane of horizontal" : kind === "tops" ? `Plane of tops of ${src.slice(src.indexOf(":") + 1)}` : `Plane of ${(surfaces || []).find((x) => x.id === key)?.name || "surface"}`) + plan } : {}) });
    setNote({ id: t.id, src, short, calm, text: tr("Dip {dip}° → {dipAzimuth}° from {what}. Pitch and ratios unchanged.", { dip: plane.dip.toFixed(1), dipAzimuth: plane.dipAzimuth.toFixed(1), what }) });
  };

  const field = { display: "flex", flexDirection: "column", gap: 2, flex: 1, minWidth: 0, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" };
  const num = (t, key, extra = {}) => (
    <DraftNumber value={t[key]} onCommit={(v) => update(t.id, { [key]: v })} label={`${t.name} ${key}`} style={{ ...inputStyle, width: "100%" }} {...extra} />
  );

  // TASKS.csv #5779 (group 12, Matt's yes 2026-12-26) — a card per trend: closed, its name and its line in words; open, "Plane from" and the boxes say the same
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {trends.map((t) => {
        const editing = editId === t.id, viewing = viewingId === t.id, from = chosen[t.id]?.at === planeOf(t) ? chosen[t.id].src : "";
        return (
          <div key={t.id} data-trend-card={editing ? "open" : ""} style={{ display: "flex", flexDirection: "column", gap: 8, border: `1px solid var(${editing ? "--color-accent" : "--color-border"})`, borderRadius: 9, padding: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              {editing ? <input value={t.name} title={t.name} onChange={(e) => update(t.id, { name: e.target.value })} aria-label={tr("Trend name")} style={{ ...inputStyle, flex: 1 }} />
                : <div title={t.name} style={{ flex: 1, minWidth: 0, fontSize: "var(--font-size-base)", fontWeight: 600, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.name}</div>}
              {onView && <button type="button" onClick={() => onView(viewing ? null : t)} className="gs-btn gs-btn--sm" title={tr("Show this trend's plane and ellipsoid in the 3D view")}>{viewing ? <EyeOff size={14} /> : <Eye size={14} />}{viewing ? tr("Hide") : tr("View")}</button>}
              <Pencil size={14} style={{ cursor: "pointer", flexShrink: 0, color: editing ? "var(--color-accent)" : "var(--color-text-secondary)" }} {...iconAction(() => setEditId(editing ? null : t.id), tr("Edit {name}", { name: t.name }))} />
              <Trash2 size={14} style={{ cursor: "pointer", flexShrink: 0, color: "var(--color-text-secondary)" }} {...iconAction(async () => { if (await askConfirm(tr("Delete trend \"{name}\"? Models using it will no longer follow a trend.", { name: t.name }))) remove(t.id); }, tr("Delete {name}", { name: t.name }))} />
            </div>
            {!editing && <div style={small}>{describeTrend(t)}</div>}
            {editing && (<>
                <label style={field}>{tr("Plane from")}
                <select value={from} onChange={(e) => setFrom(t, e.target.value)} aria-label={tr("Plane from")} style={inputStyle}>
                  <option value="">{tr("Choose one…")}</option>
                  <option value="flat">{tr("Horizontal (dip 0°)")}</option>{/* #2428 */}
                  {unitTopPoints && (units || []).length > 0 && <optgroup label={tr("Tops of a logged unit (best-fit plane)")}>{units.map((u) => <option key={u} value={`tops:${u}`}>{u}</option>)}</optgroup>}
                  {codes.length > 0 && <optgroup label={tr("Structure measurements (mean)")}>{codes.map(([c, n]) => <option key={c} value={`code:${c}`}>{c} ({n})</option>)}</optgroup>}
                  {samplePoints && (sampleElements || []).length > 0 && <optgroup label={tr("Samples at or above their 90th percentile (best-fit plane and ratios)")}>{sampleElements.map((el) => <option key={el} value={`samples:${el}`}>{el}</option>)}</optgroup>}{/* #3593 */}
                  {(surfaces || []).length > 0 && <optgroup label={tr("Generated surface (best-fit plane)")}>{surfaces.map((s) => <option key={s.id} value={`surface:${s.id}`}>{surfaceOptionLabels(surfaces).get(s.id) ?? s.name}</option>)}</optgroup>}
                </select></label>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 6 }}>
                  {/* TASKS.csv #1168 — the input is an element, not a value: tr() stringified it to "[object Object]" (#786 codemod) */}
                  <label style={field}>{tr("Dip°")}{num(t, "dip", { min: 0, max: 90 })}</label>
                  <label style={field}>{tr("Dip azimuth°")}{num(t, "dipAzimuth", { min: 0, max: 360 })}</label>
                  <label style={field}>{tr("Pitch°")}{num(t, "pitch", { min: 0, max: 180 })}</label>
                </div>
                <RatiosEditor key={t.id} trend={t} onApply={(r) => update(t.id, { ratios: r })} field={field} inputStyle={inputStyle} small={small} />
            </>)}
            {editing && note?.id === t.id && (!note.src || from === note.src) /* not once the plane was typed over */ && (note.short ? <details style={{ ...small, color: note.calm ? small.color : "var(--color-warn-text)" }}><summary style={{ cursor: "pointer" }}>{note.short}</summary>{note.text}</details> : <div role="status" style={{ ...small, color: "var(--color-warn-text)" }}>{note.text}</div>)}
            {(() => { const th = trendThinness(t.ratios, ctx.spacingM, ctx.sampleM); return th ? <div role="note" style={{ ...small, color: "var(--color-warn-text)" }}>{tr("At {max} : {int} : {min}, a search reaching the next drill site ({s} m away) is only {t} m thick across the plane, less than a typical sample ({l} m): each block sees few samples, often one or none.", { max: t.ratios.max, int: t.ratios.int, min: t.ratios.min, s: metres(th.spacingM), t: metres(th.thickM), l: metres(th.sampleM) })}</div> : null; })()}{/* #2779 */}
          </div>
        );
      })}
      <button type="button" onClick={add} className="gs-btn gs-btn--block" style={{ marginBottom: 0 }}><Plus size={14} />{" "}{tr("New trend")}</button>
      {/* TASKS.csv #4087 — the trend each model follows, one by one: the Trend helper's "What should follow the trend?" sets the usual choice, so the table is folded */}
      {trends.length > 0 && (
        <MoreFold summary={tr("Used by")} style={{ marginBottom: 0 }} data-trend-users="">
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>{TREND_USERS.map(([tool, label]) => (
            <label key={tool} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
              <span style={{ flex: 1, minWidth: 0 }}>{tr(label)}</span>{/* tr: TASKS.csv #893 */}
              <select value={use[tool] || ""} onChange={(e) => setUse(tool, e.target.value)} aria-label={tr("Trend for {label}", { label: tr(label) })} style={{ ...inputStyle, width: 120 }}>
                <option value="">{tr("No trend")}</option>
                {trends.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
          ))}</div>
        </MoreFold>
      )}
    </div>
  );
}
