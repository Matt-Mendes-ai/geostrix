import React, { useMemo, useState, useRef } from "react";
import { useProjectDraft } from "../lib/leaveGuard.js"; // TASKS.csv #5436
import { X, Plus, Trash2, Save } from "./icons.js";
import { holeDirection, calculatorReferenceLine, solveUnoriented, roundAzimuth, holesWithAttitude } from "../lib/coreOrientation.js"; // holesWithAttitude: #2051
import { surveyAzimuthDipAt } from "../lib/desurvey.js";
import { useEscapeKey } from "../lib/useEscapeKey.js";
import { useFocusTrap } from "../lib/useFocusTrap.js";
import { backdropProps } from "../lib/modalStyles.js"; // TASKS.csv #387
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import AzimuthRefPicker from "./AzimuthRefPicker.jsx"; // TASKS.csv #547
import { azimuthToGridOffset, loadIgrf, wrap360 } from "../lib/azimuthRef.js";
import { useStore } from "../lib/store.jsx";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
import { pickDepthCheck, nearbyOutcropRefs, outcropRefOf } from "../lib/coreCalcPick.js"; // TASKS.csv #4784; reference ids: #4785

// User request: "we need to find a way to calculate the beta angle for non-oriented drilling based on
// field structural measurements." Core-logging reality: alpha (the acute angle between the core axis
// and a structure) is directly measurable on non-oriented core, but beta (the structure's rotational
// position around the core) is only measurable against an arbitrary scribed line — with no true
// reference, the structure's real dip/dip-direction can't be recovered on its own. The standard fix
// (the "alpha-beta method"): if a structure with an INDEPENDENTLY KNOWN true attitude (a field/outcrop
// reading) is also measured (alpha+beta, against that same arbitrary line) on the same core run, that
// pair solves for the core's unknown rotational offset, which then applies to any other structure
// measured on that run. All math lives in coreOrientation.js (derived + numerically verified there —
// round-trip forward/inverse, degenerate cases, and a full simulated calibration workflow all pass);
// this component is purely the form around it. Modelled on StereonetModal.jsx's own shape.
export default function CoreOrientationCalculator({ collars, survey, fieldStructuralRefs, outcropMeasurements = [], addFieldRef, removeFieldRef, onSaveStructurePick, onClose }) {
  useEscapeKey(onClose);
  useFocusTrap();

  const [holeId, setHoleId] = useState("");
  const [depth, setDepth] = useState("");
  const [azimuth, setAzimuth] = useState("");
  const [dip, setDip] = useState("");
  const [upward, setUpward] = useState(false); // #4780 — the hole points up: its dip is then above horizontal

  const [selectedRefId, setSelectedRefId] = useState("");
  const [knownDipDir, setKnownDipDir] = useState("");
  const [knownDip, setKnownDip] = useState("");
  const [refAlpha, setRefAlpha] = useState("");
  const [refBeta, setRefBeta] = useState("");
  const [unkAlpha, setUnkAlpha] = useState("");
  const [unkBeta, setUnkBeta] = useState("");
  const [unkLabel, setUnkLabel] = useState("");

  const [newRefLabel, setNewRefLabel] = useState("");
  const [newRefNorth, setNewRefNorth] = useState({ ref: "grid", date: "" }); // #547
  const [newRefMsg, setNewRefMsg] = useState(null);
  const { project } = useStore();
  // TASKS.csv #547 — a field reference measured with a compass is a MAGNETIC dip direction; the library had no way to
  // say so, so it was used as a grid bearing (~17° off in northern BC). True / magnetic are converted to grid north at
  // the selected hole's collar (references are used for holes nearby; declination changes < 0.1° over a few km) and
  // the raw value, the convention and the place are kept on the reference.
  const addReference = async () => {
    setNewRefMsg(null);
    if (newRefDipDir === "" || newRefDip === "" || isNaN(Number(newRefDipDir)) || isNaN(Number(newRefDip))) return;
    const raw = Number(newRefDipDir);
    let dipDirDeg = raw, extra = {};
    if (newRefNorth.ref !== "grid") {
      const c = collars.find((x) => x.hole_id === holeId);
      if (!c) { setNewRefMsg(tr("Pick a hole first: true or magnetic bearings turn to grid north at its collar.")); return; }
      if (newRefNorth.ref === "magnetic" && !newRefNorth.date) { setNewRefMsg(tr("Enter the date the reference was measured (the declination depends on it).")); return; }
      // TASKS.csv #2231 (review #2174, WA gold) — with the CRS not set the placeholder EPSG:3156 was used, so a WA bearing was turned by a
      // northern-BC convergence / declination. No conversion without a real CRS: said, nothing saved.
      if (project?.crsSet === false) { setNewRefMsg(tr("The project's coordinate system is not chosen yet, so a true or magnetic bearing cannot be turned to grid north here. Choose the CRS (status bar), or enter the bearing as grid north.")); return; }
      let o = null;
      try { if (newRefNorth.ref === "magnetic") await loadIgrf(); o = azimuthToGridOffset(newRefNorth.ref, c.x, c.y, project?.epsg, newRefNorth.date); } catch { o = null; }
      if (!o) { setNewRefMsg(tr("Couldn't convert to grid north here (no project CRS, or a date outside IGRF's range).")); return; }
      dipDirDeg = Math.round(wrap360(raw + o.offset) * 10) / 10;
      extra = { rawDipDirDeg: raw, azimuthRef: newRefNorth.ref, ...(newRefNorth.ref === "magnetic" ? { azimuthDate: newRefNorth.date } : {}), convertedAt: holeId, gridOffsetDeg: Math.round(o.offset * 100) / 100 };
    }
    addFieldRef({ label: newRefLabel, dipDirDeg, dipDeg: Number(newRefDip), ...extra });
    if (extra.azimuthRef) setNewRefMsg(tr("Saved at {dipDirDeg}° grid ({raw}° {azimuthRef} {v} at {holeId}).", { dipDirDeg, raw, azimuthRef: extra.azimuthRef, v: o_sign(extra.gridOffsetDeg), holeId }));
    setNewRefLabel(""); setNewRefDipDir(""); setNewRefDip("");
  };
  const [newRefDipDir, setNewRefDipDir] = useState("");
  const [newRefDip, setNewRefDip] = useState("");

  // Auto-fill hole azimuth/dip at the chosen depth from the survey, but leave the fields editable
  // (a planned hole, or one with no survey data yet, still needs manual entry to work at all).
  // TASKS.csv #2051 — a hole whose attitude is unknown there clears the fields and says so (it kept the previous hole's)
  const [holeNote, setHoleNote] = useState(null);
  const autoFillFromHole = (hId, d) => {
    setHoleNote(null);
    const c = collars.find((c) => c.hole_id === hId);
    if (!c || d === "" || isNaN(Number(d))) return;
    const hs = (survey || []).filter((s) => s.hole_id === hId && !isNaN(s.depth));
    const r = surveyAzimuthDipAt(c, hs, Number(d), project?.desurveyMethod); // #4725: on the project's desurvey method
    // #4780 — the survey's dip is signed (negative: the hole points up). The box holds its size and "Upward hole" its direction, so it is
    // never reread as the negative-down convention of a typed value
    if (r && Number.isFinite(r.azimuth) && Number.isFinite(r.dip)) { setAzimuth(String(r.azimuth.toFixed(1))); setDip(Math.abs(r.dip).toFixed(1)); setUpward(r.dip < 0); }
    else { setAzimuth(""); setDip(""); setHoleNote(tr("No survey or collar azimuth / dip for {hole} at {depth} m: enter the hole's attitude by hand.", { hole: hId, depth: d })); setUpward(false); }
  };
  const orientable = useMemo(() => holesWithAttitude(collars, survey), [collars, survey]);
  // TASKS.csv #2540 (4) (review #2486) — 2,249 holes in one select, the 39 with core at the far end: a type-ahead filter
  const [holeFilter, setHoleFilter] = useState("");
  const shownHoles = useMemo(() => { const f = holeFilter.trim().toLowerCase(); return f ? orientable.filter((c) => String(c.hole_id).toLowerCase().includes(f) || c.hole_id === holeId) : orientable; }, [orientable, holeFilter, holeId]);
  const leftOut = collars.length - orientable.length;

  // TASKS.csv #428 — outcrop measurements (Geophysics > Surface structures) near the chosen collar can
  // be the calibration reference directly: the 10 nearest within 1 km, nearest first.
  // TASKS.csv #4785 — each named by its place in the whole list ('oc:<index>'), so a change of hole keeps the selection on the reading whose
  // angles are in the fields (it stays listed, with its distance from the new hole)
  const nearbyOutcrop = useMemo(() => nearbyOutcropRefs(outcropMeasurements, collars.find((x) => x.hole_id === holeId), selectedRefId), [collars, holeId, outcropMeasurements, selectedRefId]);
  const pickRef = (id) => {
    setSelectedRefId(id);
    if (id.startsWith("oc:")) {
      const m = outcropRefOf(outcropMeasurements, id);
      if (m) { setKnownDipDir(String(m.dipDir)); setKnownDip(String(m.dip)); }
      return;
    }
    const ref = fieldStructuralRefs.find((r) => r.id === id);
    if (ref) { setKnownDipDir(String(ref.dipDirDeg)); setKnownDip(String(ref.dipDeg)); }
  };

  const result = useMemo(() => {
    // Bug caught in live testing: checking the NUMBER-converted values for "" is always false
    // (Number("") === 0, not ""), so an untouched blank field silently read as 0 instead of blocking
    // the calculation — the raw string inputs must be checked for emptiness before converting.
    const raw = [azimuth, dip, knownDipDir, knownDip, refAlpha, refBeta, unkAlpha, unkBeta];
    if (raw.some((v) => v === "")) return null;
    const azN = Number(azimuth), dipN = Number(dip);
    const kddN = Number(knownDipDir), kdN = Number(knownDip);
    const raN = Number(refAlpha), rbN = Number(refBeta);
    const uaN = Number(unkAlpha), ubN = Number(unkBeta);
    if ([azN, dipN, kddN, kdN, raN, rbN, uaN, ubN].some((v) => isNaN(v))) return null;
    // TASKS.csv #429 — a hole dip typed as -60 (the negative-down convention many logging systems use)
    // made holeDirection point the hole UP and the answer silently wrong. Read it as 60° below
    // horizontal and say so; beyond 90° is not a hole dip at all.
    // #4780 — a hole that does point up is said with "Upward hole", and keeps a negative dip through the solve and the saved pick
    if (Math.abs(dipN) > 90) return { error: "Hole dip must be 0–90°." };
    const dipNote = dipN < 0 && !upward ? tr("Hole dip {dipN}° read as {v}° below horizontal (negative-down convention).", { dipN, v: -dipN }) : null;
    const holeDip = upward ? -Math.abs(dipN) : Math.abs(dipN);
    const d = holeDirection(azN, holeDip);
    // TASKS.csv #497 — non-oriented core: any perpendicular works (the rotation absorbs it), vertical holes included
    const r = calculatorReferenceLine(d);
    const res = solveUnoriented({ holeDir: d, refLine: r, knownDipDirDeg: kddN, knownDipDeg: kdN, refAlphaDeg: raN, refBetaDeg: rbN, unkAlphaDeg: uaN, unkBetaDeg: ubN });
    if (!res.ok) return { error: res.reason };
    return { ...res, dipNote, holeAz: azN, holeDip };
  }, [azimuth, dip, upward, knownDipDir, knownDip, refAlpha, refBeta, unkAlpha, unkBeta]);

  const depthCheck = pickDepthCheck(depth, collars.find((x) => x.hole_id === holeId)); // #4784 — in the hole: not negative, not past its length
  const canSave = result && !result.error && holeId && depthCheck.ok;
  // TASKS.csv #5436 — readings typed and not added to the project (a chosen reference is a selection, not typing)
  const typed = [refAlpha, refBeta, unkAlpha, unkBeta, unkLabel, newRefLabel, newRefDipDir, newRefDip, ...(selectedRefId ? [] : [knownDipDir, knownDip])];
  const reading = typed.join("|"), kept = useRef("");
  useProjectDraft(typed.some((v) => v !== "") && reading !== kept.current ? tr("Core orientation calculator") : null, onClose);
  const save = () => {
    if (!canSave) return;
    // TASKS.csv #429 — keep how this orientation was obtained on the pick itself: the raw measurements,
    // the calibration and its QC, so a later reviewer can redo or distrust it (they used to be dropped).
    const oc = outcropRefOf(outcropMeasurements, selectedRefId); // #4785 — which reading, on the pick
    const refName = oc ? `outcrop measurement at ${Math.round(oc.x)} E, ${Math.round(oc.y)} N`
      : (fieldStructuralRefs.find((r) => r.id === selectedRefId)?.label || "ad hoc reference");
    onSaveStructurePick({
      hole_id: holeId, depth: depthCheck.depth, value: unkLabel || "(unnamed)",
      dip: Number(result.dipDeg.toFixed(2)), azimuth: roundAzimuth(result.dipDirDeg),
      alpha: Number(unkAlpha), beta_scribed: Number(unkBeta),
      ref_dipdir: Number(knownDipDir), ref_dip: Number(knownDip), ref_alpha: Number(refAlpha), ref_beta_scribed: Number(refBeta),
      gamma: roundAzimuth(result.gammaDeg), alpha_check_deg: Number(result.alphaDiscrepancyDeg.toFixed(2)),
      hole_az_used: Number(result.holeAz.toFixed(2)), hole_dip_used: Number(result.holeDip.toFixed(2)),
      orientedFrom: `alpha/beta calibrated on ${refName} ${knownDipDir}°/${knownDip}° (rotation ${roundAzimuth(result.gammaDeg, 1)}°; alpha check off ${result.alphaDiscrepancyDeg.toFixed(1)}°)`,
      _src: "Core orientation calculator",
    });
    kept.current = reading; // #5436
  };

  return (
    <div style={overlay} {...backdropProps(onClose)}>
      <div style={panel} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <div style={{ fontSize: "var(--font-size-lg)", fontWeight: 600, color: "var(--color-text)" }}>{tr("Core orientation calculator (alpha-beta method)")}</div>
          <X role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Close")} size={18} style={{ cursor: "pointer", color: "var(--color-text-secondary)" }} onClick={onClose} />
        </div>
        <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.5, marginBottom: 12 }}>{tr("Finds a non-oriented structure's true dip/dip direction from a second structure on the same core run whose true attitude you know (a field/outcrop reading). Alpha and beta of both are measured against the SAME scribed line, as logged.")}</div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          <div>
            <div className="ge-section-label">{tr("Hole & reference line")}</div>
            {orientable.length > 30 && <div style={row}><input type="search" value={holeFilter} onChange={(e) => setHoleFilter(e.target.value)} placeholder={tr("Filter the {n} holes by name", { n: orientable.length.toLocaleString() })} aria-label={tr("Filter the holes by name")} style={{ ...sel, padding: "4px 8px" }} /></div>}{/* #2540 (4) */}
            <div style={row}>
              <select aria-label={tr("Hole for the core orientation")} value={holeId} onChange={(e) => { setHoleId(e.target.value); autoFillFromHole(e.target.value, depth); }} style={sel}>
                <option value="">{tr("Manual entry (no hole)")}</option>
                {shownHoles.map((c) => <option key={c.hole_id} value={c.hole_id}>{c.hole_id}</option>)}{/* #2051 — holes with a known attitude; filtered: #2540 */}
              </select>
              <NumberInput allowEmpty placeholder={tr("Depth (m)")} value={depth === "" ? null : depth} onChange={(v) => { const s = v == null ? "" : String(v); setDepth(s); if (holeId) autoFillFromHole(holeId, s); }} style={numFill} wrapStyle={{ flex: "1 1 90px", minWidth: 0 }} />
            </div>
            <div style={row}>
              <NumberInput allowEmpty placeholder={tr("Hole azimuth (°)")} value={azimuth === "" ? null : azimuth} onChange={(v) => { const s = v == null ? "" : String(v); setAzimuth(s); }} style={numFill} wrapStyle={numWrap} />
              <NumberInput allowEmpty placeholder={tr("Hole dip (0-90°)")} value={dip === "" ? null : dip} onChange={(v) => { const s = v == null ? "" : String(v); setDip(s); }} style={numFill} wrapStyle={numWrap} />
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", cursor: "pointer" }}>
              <input type="checkbox" checked={upward} onChange={(e) => setUpward(e.target.checked)} />{tr("Upward hole")}
            </label>{/* #4780 */}
            {holeId && (depthCheck.error || depthCheck.note) && <div role="status" style={{ fontSize: "var(--font-size-sm)", color: depthCheck.error ? "var(--color-danger-solid)" : "var(--color-text-muted)", marginTop: 4 }}>{depthCheck.error || depthCheck.note}</div>}{/* #4784 */}
            {holeNote && <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", marginTop: 4 }}>{holeNote}</div>}
            {leftOut > 0 && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 2 }}>{tr(leftOut === 1 ? "1 collar with no survey and no azimuth / dip is not listed: use Manual entry for it." : "{n} collars with no survey and no azimuth / dip are not listed: use Manual entry for them.", { n: leftOut.toLocaleString() })}</div>}
            {/* TASKS.csv #497 — the bottom/top-of-hole toggle changed nothing (proved in test/core.test.mjs), so it is a note now */}
            <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginTop: 4 }}>{tr("Measure both betas from the same scribed line (bottom- or top-of-hole, or any line) — the answer doesn't depend on which. Works for vertical holes too.")}</div>

            <div className="ge-section-label" style={{ marginTop: 14 }}>{tr("Reference structure (known true attitude)")}</div>
            <div style={row}>
              <select aria-label={tr("Calibration set")} value={selectedRefId} onChange={(e) => pickRef(e.target.value)} style={sel}>
                <option value="">{tr("Ad hoc (enter below)")}</option>
                {fieldStructuralRefs.length > 0 && <optgroup label={tr("Saved field references")}>{fieldStructuralRefs.map((r) => <option key={r.id} value={r.id}>{r.label || tr("(unlabeled)")} — {r.dipDirDeg}°/{r.dipDeg}°</option>)}</optgroup>}
                {nearbyOutcrop.length > 0 && <optgroup label={tr("Outcrop measurements near {holeId}", { holeId })}>{nearbyOutcrop.map((m) => <option key={m.id} value={m.id}>{tr("{v} — {v2}°/{v3}° ({v4} m away)", { v: m.cls || tr("structure"), v2: Math.round(m.dipDir), v3: Math.round(m.dip), v4: Math.round(m.dist) })}</option>)}</optgroup>}
              </select>
            </div>
            <div style={row}>
              <NumberInput allowEmpty placeholder={tr("Known dip-dir (°)")} value={knownDipDir === "" ? null : knownDipDir} onChange={(v) => { const s = v == null ? "" : String(v); setKnownDipDir(s); setSelectedRefId(""); }} style={numFill} wrapStyle={numWrap} />
              <NumberInput allowEmpty placeholder={tr("Known dip (°)")} value={knownDip === "" ? null : knownDip} onChange={(v) => { const s = v == null ? "" : String(v); setKnownDip(s); setSelectedRefId(""); }} style={numFill} wrapStyle={numWrap} />
            </div>
            <div style={row}>
              <NumberInput allowEmpty placeholder={tr("Measured alpha (°)")} value={refAlpha === "" ? null : refAlpha} onChange={(v) => { const s = v == null ? "" : String(v); setRefAlpha(s); }} style={numFill} wrapStyle={numWrap} />
              <NumberInput allowEmpty placeholder={tr("Measured beta (°)")} value={refBeta === "" ? null : refBeta} onChange={(v) => { const s = v == null ? "" : String(v); setRefBeta(s); }} style={numFill} wrapStyle={numWrap} />
            </div>

            <div className="ge-section-label" style={{ marginTop: 14 }}>{tr("Unknown structure")}</div>
            <div style={row}>
              <input placeholder={tr("Label (e.g. Vein, Fault)")} value={unkLabel} onChange={(e) => setUnkLabel(e.target.value)} style={sel} />
            </div>
            <div style={row}>
              <NumberInput allowEmpty placeholder={tr("Measured alpha (°)")} value={unkAlpha === "" ? null : unkAlpha} onChange={(v) => { const s = v == null ? "" : String(v); setUnkAlpha(s); }} style={numFill} wrapStyle={numWrap} />
              <NumberInput allowEmpty placeholder={tr("Measured beta (°)")} value={unkBeta === "" ? null : unkBeta} onChange={(v) => { const s = v == null ? "" : String(v); setUnkBeta(s); }} style={numFill} wrapStyle={numWrap} />
            </div>
          </div>

          <div>
            <div className="ge-section-label">{tr("Result")}</div>
            {!result && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("Fill in every field on the left to solve.")}</div>}
            {result?.error && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-danger-solid)", lineHeight: 1.5 }}>{result.error}</div>}
            {result && !result.error && (
              <div style={{ background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "9px 10px", fontSize: "var(--font-size-base)", color: "var(--color-text)", lineHeight: 1.6 }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>{tr("{v}: true dip {dipDeg}° / dip-dir {v2}°", { v: unkLabel || tr("Unknown structure"), dipDeg: result.dipDeg.toFixed(1), v2: roundAzimuth(result.dipDirDeg, 1).toFixed(1) })}</div>
                {result.dipNote && <div style={{ color: "var(--color-text-secondary)", marginBottom: 2 }}>{result.dipNote}</div>}
                <div style={{ color: result.alphaDiscrepancyDeg > 5 ? "var(--color-danger-solid)" : "var(--color-text-secondary)" }}>{tr("Alpha check: reference structure's on-core alpha vs. what its known attitude implies — off by {alphaDiscrepancyDeg}°{v}", { alphaDiscrepancyDeg: result.alphaDiscrepancyDeg.toFixed(1), v: result.alphaDiscrepancyDeg > 5 ? tr(" (large — is this really the same structure logged in the field?)") : "" })}
                </div>
                {(result.refNearPerpendicular || result.unkNearPerpendicular) && (
                  <div style={{ color: "#c9962b", marginTop: 4 }}>{tr("One structure is within ≈ 5° of perpendicular to the hole axis — beta (and therefore this result) is only weakly constrained here.")}</div>
                )}
                <button onClick={save} disabled={!canSave} className="gs-btn gs-btn--primary" style={{ marginTop: 8, opacity: canSave ? 1 : 0.5, cursor: canSave ? "pointer" : "default" }}
                  title={canSave ? "" : tr("Pick a hole and depth (not manual entry) to save")}>
                  <Save size={12} />{" "}{tr("Save as Structure pick")}</button>
              </div>
            )}

            <div className="ge-section-label" style={{ marginTop: 16 }}>{tr("Field reference library")}</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 110, overflowY: "auto", marginBottom: 6 }}>
              {fieldStructuralRefs.map((r) => (
                <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
                  <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={r.azimuthRef ? tr("Measured {rawDipDirDeg}° from {azimuthRef} north{v}; {dipDirDeg}° grid, converted at {convertedAt}", { rawDipDirDeg: r.rawDipDirDeg, azimuthRef: r.azimuthRef, v: r.azimuthDate ? ` on ${r.azimuthDate}` : "", dipDirDeg: r.dipDirDeg, convertedAt: r.convertedAt }) : tr("Grid north")}>{r.label || tr("(unlabeled)")} — {r.dipDirDeg}°/{r.dipDeg}°{r.azimuthRef ? tr(" (from {rawDipDirDeg}° {v})", { rawDipDirDeg: r.rawDipDirDeg, v: r.azimuthRef === "magnetic" ? "MN" : "TN" }) : ""}{r.notes ? ` · ${r.notes}` : ""}</span>
                  <Trash2 aria-label={tr("Remove reference \"{label}\"", { label: r.label })} title={tr("Remove reference \"{label}\"", { label: r.label })} role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", flexShrink: 0 }} onClick={() => removeFieldRef(r.id)} />
                </div>
              ))}
              {!fieldStructuralRefs.length && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("No saved field measurements yet.")}</div>}
            </div>
            <div style={row}>
              <input placeholder={tr("Label (e.g. Regional bedding)")} value={newRefLabel} onChange={(e) => setNewRefLabel(e.target.value)} style={sel} />
            </div>
            <div style={row}>
              <NumberInput allowEmpty placeholder={tr("Dip-dir (°)")} value={newRefDipDir === "" ? null : newRefDipDir} onChange={(v) => { const s = v == null ? "" : String(v); setNewRefDipDir(s); }} style={numFill} wrapStyle={numWrap} />
              <NumberInput allowEmpty placeholder={tr("Dip (°)")} value={newRefDip === "" ? null : newRefDip} onChange={(v) => { const s = v == null ? "" : String(v); setNewRefDip(s); }} style={numFill} wrapStyle={numWrap} />
              <button onClick={addReference} title={tr("Add to the library")} aria-label={tr("Add field reference")} className="gs-btn gs-btn--sm" style={{ padding: "6px 8px" }}><Plus size={12} /></button>
            </div>
            <AzimuthRefPicker value={newRefNorth} onChange={setNewRefNorth} selectStyle={sel} labelStyle={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", width: 80, flexShrink: 0, alignSelf: "center" }} rowStyle={row} />
            {newRefMsg && <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{newRefMsg}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

const overlay = { position: "fixed", inset: 0, background: "rgba(20,24,30,0.35)", zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center" };
const panel = { width: 720, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 10, padding: 16, boxShadow: "0 12px 32px rgba(0,0,0,0.3)", maxHeight: "85vh", overflowY: "auto" };
const row = { display: "flex", gap: 6, marginBottom: 6 };
const o_sign = (v) => `${v >= 0 ? "+" : ""}${v}°`;
const sel = { flex: 1, minWidth: 0, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "6px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)" };
const num = { flex: 1, minWidth: 0, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "6px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)" };
// TASKS.csv #3926 — a NumberInput's wrapper takes the row's share (flex 1), its input the wrapper's width
const numWrap = { flex: 1, minWidth: 0 }, numFill = { ...num, width: "100%", boxSizing: "border-box" };
