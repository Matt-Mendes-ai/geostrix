import React, { useMemo, useState, useRef } from "react";
import { useProjectDraft } from "../lib/leaveGuard.js"; // TASKS.csv #5436
import { Trash2 } from "./icons.js";
import StepDialog, { stepDialogStyles as S } from "./StepDialog.jsx"; // TASKS.csv #5779
import MoreFold from "./MoreFold.jsx";
import DialogHelpCard from "./DialogHelpCard.jsx";
import { Field } from "./toolParts.jsx";
import { holeDirection, calculatorReferenceLine, solveUnoriented, roundAzimuth, holesWithAttitude } from "../lib/coreOrientation.js"; // holesWithAttitude: #2051
import { surveyAzimuthDipAt } from "../lib/desurvey.js";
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
// this component is purely the form around it.
// TASKS.csv #5779 (group 13, as Matt approved) — one row for the hole, a card for each structure, the answer in three figures under them; the library of field references in a fold.
export default function CoreOrientationCalculator({ collars, survey, fieldStructuralRefs, outcropMeasurements = [], addFieldRef, removeFieldRef, onSaveStructurePick, onClose }) {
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
  const [filledFrom, setFilledFrom] = useState(null); // #5779 — "survey" or "collar": where the azimuth and dip in the boxes come from; null: typed
  const autoFillFromHole = (hId, d) => {
    setHoleNote(null); setFilledFrom(null);
    const c = collars.find((c) => c.hole_id === hId);
    if (!c || d === "" || isNaN(Number(d))) return;
    const hs = (survey || []).filter((s) => s.hole_id === hId && !isNaN(s.depth));
    const r = surveyAzimuthDipAt(c, hs, Number(d), project?.desurveyMethod); // #4725: on the project's desurvey method
    // #4780 — the survey's dip is signed (negative: the hole points up). The box holds its size and "Upward hole" its direction, so it is
    // never reread as the negative-down convention of a typed value
    if (r && Number.isFinite(r.azimuth) && Number.isFinite(r.dip)) { setAzimuth(String(r.azimuth.toFixed(1))); setDip(Math.abs(r.dip).toFixed(1)); setUpward(r.dip < 0); setFilledFrom(hs.length ? "survey" : "collar"); }
    else { setAzimuth(""); setDip(""); setHoleNote(tr("No survey or collar azimuth / dip for {hole} at {depth} m: enter the hole's attitude by hand.", { hole: hId, depth: d })); setUpward(false); }
  };
  const orientable = useMemo(() => holesWithAttitude(collars, survey), [collars, survey]);
  // TASKS.csv #2540 (4) (review #2486) — 2,249 holes in one select, the 39 with core at the far end: a list to type in (#5779: the same box, not a filter above it)
  const [holeText, setHoleText] = useState(null); // what is typed while it names no hole; null: the hole chosen
  const pickHole = (id) => { setHoleText(null); setHoleId(id); autoFillFromHole(id, depth); };
  const typeHole = (text) => {
    const t = text.trim().toLowerCase(), hit = orientable.find((c) => String(c.hole_id).toLowerCase() === t);
    if (hit) pickHole(hit.hole_id); else { setHoleText(t ? text : null); setHoleId(""); setHoleNote(null); }
  };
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
  const w = { DIP_DIR: tr("Dip direction (°)"), DIP: tr("Dip (°)"), ALPHA: `${tr("Alpha")} (°)`, BETA: `${tr("Beta")} (°)`, AZ: tr("Hole azimuth (°)"), HDIP: tr("Hole dip (0-90°)"), KNOWN: tr("Known structure"), ORIENT: tr("Structure to orient"), NONAME: tr("(unlabeled)"), LABEL: tr("Label") }; // each label once: it stands in its box, its card and the list of what is missing
  // #5779 — what is still to be filled in, by card
  const missing = [
    ["", [[azimuth, w.AZ], [dip, w.HDIP]]],
    [w.KNOWN, [[knownDipDir, w.DIP_DIR], [knownDip, w.DIP], [refAlpha, w.ALPHA], [refBeta, w.BETA]]],
    [w.ORIENT, [[unkAlpha, w.ALPHA], [unkBeta, w.BETA]]],
  ].map(([card, boxes]) => [card, boxes.filter(([v]) => v === "").map(([, name]) => name).join(", ")]).filter(([, names]) => names).map(([card, names]) => (card ? `${card}: ${names}` : names)).join(" · ");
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

  const ok = result && !result.error, off = ok && result.alphaDiscrepancyDeg > 5;
  const text = (set) => (v) => set(v == null ? "" : String(v));
  const box = (label, value, onChange, width = 90, suggested = false) => <Field label={label}><NumberInput allowEmpty suggested={suggested} aria-label={label} value={value === "" ? null : value} onChange={onChange} style={numFill} wrapStyle={{ width }} /></Field>;
  const figure = (name, value, bad = false, words = ["", ""]) => <div style={{ ...card, ...numWrap, padding: "7px 14px", color: bad ? "var(--color-danger-solid)" : "var(--color-text)" }}><div style={{ fontSize: "var(--font-size-xs)", color: bad ? "inherit" : "var(--color-text-muted)" }}>{name}</div><div style={{ fontSize: "var(--font-size-sm)" }}>{words[0]}<b style={{ fontSize: "var(--font-size-lg)" }}><bdi dir="ltr">{value}</bdi></b>{words[1]}</div></div>;
  const holeLabel = tr("Hole for the core orientation"), manual = tr("Manual entry (no hole)");
  const small = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" };
  const render = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: 1, minWidth: 0 }} data-core-calculator="">
      <div style={{ ...row, alignItems: "flex-end" }}>
        <Field label={tr("Hole")}>{orientable.length > 30
          ? <><input aria-label={holeLabel} list="core-orient-holes" value={holeText ?? holeId} placeholder={manual} onFocus={(e) => e.target.select?.()} onChange={(e) => typeHole(e.target.value)} style={{ ...sel, width: 170 }} /><datalist id="core-orient-holes">{orientable.map((c) => <option key={c.hole_id} value={c.hole_id} />)}</datalist></>
          : <select aria-label={holeLabel} value={holeId} onChange={(e) => pickHole(e.target.value)} style={{ ...sel, width: 170 }}>
              <option value="">{manual}</option>
              {orientable.map((c) => <option key={c.hole_id} value={c.hole_id}>{c.hole_id}</option>)}{/* #2051 — holes with a known attitude */}
            </select>}</Field>
        {box(tr("Depth (m)"), depth, (v) => { const s = v == null ? "" : String(v); setDepth(s); if (holeId) autoFillFromHole(holeId, s); })}
        {box(w.AZ, azimuth, (v) => { text(setAzimuth)(v); setFilledFrom(null); }, 110, !!filledFrom)}
        {box(w.HDIP, dip, (v) => { text(setDip)(v); setFilledFrom(null); }, 110, !!filledFrom)}
        {filledFrom && <span style={{ ...small, padding: "7px 0" }}>{filledFrom === "survey" ? tr("from the survey") : tr("from the collar")}</span>}
        <label style={{ ...small, display: "flex", alignItems: "center", gap: 6, padding: "7px 0", cursor: "pointer" }}>
          <input type="checkbox" checked={upward} onChange={(e) => { setUpward(e.target.checked); setFilledFrom(null); }} />{tr("Upward hole")}
        </label>{/* #4780 */}
      </div>
      {holeText && !orientable.some((c) => String(c.hole_id).toLowerCase().includes(holeText.trim().toLowerCase())) && <div role="status" style={{ ...small, color: "var(--color-warn-text)" }}>{tr("Not in the hole list: {id}", { id: holeText })}</div>}
      {holeId && (depthCheck.error || depthCheck.note) && <div role="status" style={{ ...small, color: depthCheck.error ? "var(--color-danger-solid)" : "var(--color-text-muted)" }}>{depthCheck.error || depthCheck.note}</div>}{/* #4784 */}
      {holeNote && <div role="status" style={{ ...small, color: "var(--color-warn-text)" }}>{holeNote}</div>}
      {leftOut > 0 && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr(leftOut === 1 ? "1 collar with no survey and no azimuth / dip is not listed: use Manual entry for it." : "{n} collars with no survey and no azimuth / dip are not listed: use Manual entry for them.", { n: leftOut.toLocaleString() })}</div>}

      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <div role="group" aria-label={w.KNOWN} style={{ ...card, flex: "3 1 440px" }}>
          <b>{w.KNOWN}</b>
          <Field label={tr("Reference")}>
            <select aria-label={tr("Calibration set")} value={selectedRefId} onChange={(e) => pickRef(e.target.value)} style={{ ...sel, width: 290 }}>
              <option value="">{tr("Ad hoc (enter below)")}</option>
              {fieldStructuralRefs.length > 0 && <optgroup label={tr("Saved field references")}>{fieldStructuralRefs.map((r) => <option key={r.id} value={r.id}>{r.label || w.NONAME} — {r.dipDirDeg}°/{r.dipDeg}°</option>)}</optgroup>}
              {nearbyOutcrop.length > 0 && <optgroup label={tr("Outcrop measurements near {holeId}", { holeId })}>{nearbyOutcrop.map((m) => <option key={m.id} value={m.id}>{tr("{v} — {v2}°/{v3}° ({v4} m away)", { v: m.cls || tr("structure"), v2: Math.round(m.dipDir), v3: Math.round(m.dip), v4: Math.round(m.dist) })}</option>)}</optgroup>}
            </select>
          </Field>
          <div style={row}>
            {box(w.DIP_DIR, knownDipDir, (v) => { text(setKnownDipDir)(v); setSelectedRefId(""); }, 104)}
            {box(w.DIP, knownDip, (v) => { text(setKnownDip)(v); setSelectedRefId(""); })}
            {box(w.ALPHA, refAlpha, text(setRefAlpha))}
            {box(w.BETA, refBeta, text(setRefBeta))}
          </div>
        </div>
        <div role="group" aria-label={w.ORIENT} style={{ ...card, flex: "2 1 260px" }}>
          <b>{w.ORIENT}</b>
          <Field label={w.LABEL}><input placeholder={tr("Label (e.g. Vein, Fault)")} value={unkLabel} onChange={(e) => setUnkLabel(e.target.value)} style={{ ...sel, width: 200 }} /></Field>
          <div style={row}>
            {box(w.ALPHA, unkAlpha, text(setUnkAlpha))}
            {box(w.BETA, unkBeta, text(setUnkBeta))}
          </div>
        </div>
      </div>
      {/* TASKS.csv #497 — the bottom/top-of-hole toggle changed nothing (proved in test/core.test.mjs), so it is a note now */}
      <div style={small}>{tr("Both betas from the same scribed line.")}</div>

      <div role="status" style={{ display: "flex", flexDirection: "column", gap: 6 }} data-core-result="">
        <div style={{ display: "flex", gap: 10 }}>
          {figure(tr("True dip"), ok ? `${result.dipDeg.toFixed(1)}°` : "—")}
          {figure(tr("Dip direction"), ok ? `${roundAzimuth(result.dipDirDeg, 1).toFixed(1)}°` : "—")}
          {figure(tr("Alpha check"), ok ? `${result.alphaDiscrepancyDeg.toFixed(1)}°` : "—", off, ok ? tr("{n} off", { n: "|" }).split("|") : undefined)}
        </div>
        {missing && <div style={{ ...small, color: "var(--color-text-muted)" }}>{tr("Needed: {list}", { list: missing })}</div>}
        {result?.error && <div style={{ ...small, color: "var(--color-danger-solid)" }}>{result.error}</div>}
        {off && <div style={{ ...small, color: "var(--color-danger-solid)" }}>{tr("Over 5° off: is this really the same structure?")}</div>}
        {ok && result.dipNote && <div style={small}>{result.dipNote}</div>}
        {ok && (result.refNearPerpendicular || result.unkNearPerpendicular) && <div style={S.warn}>{tr("One structure is within ≈ 5° of perpendicular to the hole axis — beta (and therefore this result) is only weakly constrained here.")}</div>}
      </div>

      <MoreFold summary={tr("Field references ({n})", { n: fieldStructuralRefs.length })} style={{ marginBottom: 0 }}>
        <div style={{ display: "flex", gap: 14, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ ...card, gap: 4, flex: "1 1 250px", minWidth: 0, maxHeight: 110, overflowY: "auto", padding: "7px 10px" }}>
            {fieldStructuralRefs.map((r) => (
              <div key={r.id} style={{ ...small, display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={r.azimuthRef ? tr("Measured {rawDipDirDeg}° from {azimuthRef} north{v}; {dipDirDeg}° grid, converted at {convertedAt}", { rawDipDirDeg: r.rawDipDirDeg, azimuthRef: r.azimuthRef, v: r.azimuthDate ? ` on ${r.azimuthDate}` : "", dipDirDeg: r.dipDirDeg, convertedAt: r.convertedAt }) : tr("Grid north")}>{r.label || w.NONAME} — {r.dipDirDeg}°/{r.dipDeg}°{r.azimuthRef ? tr(" (from {rawDipDirDeg}° {v})", { rawDipDirDeg: r.rawDipDirDeg, v: r.azimuthRef === "magnetic" ? "MN" : "TN" }) : ""}{r.notes ? ` · ${r.notes}` : ""}</span>
                <Trash2 aria-label={tr("Remove reference \"{label}\"", { label: r.label })} title={tr("Remove reference \"{label}\"", { label: r.label })} role="button" tabIndex={0} onKeyDown={activateOnKey} size={13} style={{ cursor: "pointer", flexShrink: 0, color: "var(--color-danger-icon)" }} onClick={() => removeFieldRef(r.id)} />
              </div>
            ))}
            {!fieldStructuralRefs.length && <div style={{ ...small, color: "var(--color-text-muted)" }}>{tr("No saved field measurements yet.")}</div>}
          </div>
          <div style={{ ...row, alignItems: "flex-end" }}>
            <Field label={w.LABEL}><input placeholder={tr("Label (e.g. Regional bedding)")} value={newRefLabel} onChange={(e) => setNewRefLabel(e.target.value)} style={{ ...sel, width: 130 }} /></Field>
            {box(w.DIP_DIR, newRefDipDir, text(setNewRefDipDir), 96)}
            {box(w.DIP, newRefDip, text(setNewRefDip), 64)}
            <AzimuthRefPicker value={newRefNorth} onChange={setNewRefNorth} selectStyle={{ ...sel, maxWidth: 150 }} labelStyle={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }} rowStyle={{ display: "flex", flexDirection: "column", gap: 2 }} />
            <button type="button" onClick={addReference} title={tr("Add to the library")} aria-label={tr("Add field reference")} className="gs-btn">{tr("Add")}</button>
          </div>
        </div>
        {newRefMsg && <div role="status" style={{ ...small, marginTop: 6 }}>{newRefMsg}</div>}
      </MoreFold>
    </div>
  );
  const heading = tr("Core orientation calculator"), needHole = ok && !canSave && !depthCheck.error ? tr("Pick a hole and depth (not manual entry) to save") : undefined;
  return <StepDialog title={heading} onClose={onClose} at={0} onAt={() => {}} inlineHint cancelLabel={tr("Close")} zIndex={200} width="min(960px, 95vw)" overlayProps={backdropProps(onClose)}
    steps={[{ key: "orient", label: heading, render, hint: needHole, primary: { label: tr("Save as Structure pick"), onClick: save, disabled: !canSave } }]}
    help={<DialogHelpCard lines={[
      tr("Finds a non-oriented structure's true dip/dip direction from a second structure on the same core run whose true attitude you know (a field/outcrop reading). Alpha and beta of both are measured against the SAME scribed line, as logged."),
      tr("Measure both betas from the same scribed line (bottom- or top-of-hole, or any line) — the answer doesn't depend on which. Works for vertical holes too."),
    ]} />} />;
}

const row = { display: "flex", gap: 12, flexWrap: "wrap" };
const card = { display: "flex", flexDirection: "column", gap: 8, border: "1px solid var(--color-border)", borderRadius: 6, padding: "10px 12px", boxSizing: "border-box", minWidth: 0 };
const o_sign = (v) => `${v >= 0 ? "+" : ""}${v}°`;
const sel = { minWidth: 0, boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "6px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)" };
const num = { flex: 1, minWidth: 0, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "6px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)" };
// TASKS.csv #3926 — a NumberInput's wrapper takes the row's share (flex 1), its input the wrapper's width
const numWrap = { flex: 1, minWidth: 0 }, numFill = { ...num, width: "100%", boxSizing: "border-box" };
