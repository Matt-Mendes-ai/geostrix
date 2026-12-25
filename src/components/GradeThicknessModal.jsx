// TASKS.csv #2419 (review #2325, WA uranium; Matt's decision 2026-11-11: every deposit style) — Grade x thickness in plan. Per hole, the
// mineralized thickness and GT (metres x grade over the sampled metres) from Best intercepts' rules (cut-off, minimum length, internal
// dilution), optionally within one logged unit and reported as the element's oxide (offered, stated, never applied by itself: #2721);
// the holes as graduated circles on a plan; then a 2D estimate of GT and thickness, a contour at a GT cut-off the user types, and
// area x GT x density = metal, with the same honesty as Estimation. No default cut-off reads as a fact (#264): every cut-off is typed.
import { retryLazy } from "../lib/lazyRetry.js";
import React, { Suspense, useEffect, useMemo, useState } from "react"; // useEffect: #2756; Suspense / lazy: #3089
import { Download } from "./icons.js";
import { t as tr } from "../lib/i18n.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073
import MoreFold from "./MoreFold.jsx";
import { useStore } from "../lib/store.jsx";
import { openHelp } from "../lib/help.js"; // TASKS.csv #3452
import { desurveyHole } from "../lib/desurvey.js";
import { computeBestIntercepts, gradeUnitLabel } from "../lib/geochem.js";
import { excludeQAQC } from "../lib/qaqc.js";
import { holeTotals, planHoles, orientHoles, inclinedHoles, surfaceOrientation, NEAR_PARALLEL_DEG, clipAssaysToUnit, zeroControlHoles, planSpacing, planGrid, planSummary, outsideHoles, metalAmount, contourSegments, oxideOffer, gtUnitLabel } from "../lib/accumulation.js";
import { saveFile } from "../lib/desktop.js";
import { gridPanels } from "../lib/flatPanels.js"; // TASKS.csv #2650 — the plan grid cut into panels
import { toCsv, FORMULA_LEAD } from "../lib/tabular.js";
import { preferredElement, rememberElement } from "../lib/preferredElement.js"; // TASKS.csv #3016 — open on the lead commodity
import { useLeadCommodity } from "../lib/useLeadCommodity.js";
import { showGtOnPlan, gtContourLayer } from "../lib/planGt.js"; // TASKS.csv #2755 — the totals on the Maps plan, the contour as a map layer
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { arrMax } from "../lib/arrayStats.js"; // TASKS.csv #4624 — no Math.min / Math.max spread over a growing array
const LongSectionGT = retryLazy(() => import("./LongSectionGT.jsx")); // TASKS.csv #3089 — the long-section view, loaded when chosen

// TASKS.csv #2820 — a kriging standard deviation grid as a PNG, one pixel per node (north up), for an <image> under the plan; sdPixels
// comes with lib/planKriging.js, loaded on demand
function sdImageUrl(sdPixels, sd, nx, ny, max) {
  try {
    const c = document.createElement("canvas"); c.width = nx; c.height = ny;
    const ctx = c.getContext("2d"), img = ctx.createImageData(nx, ny);
    img.data.set(sdPixels(sd, nx, ny, max));
    ctx.putImageData(img, 0, 0);
    return c.toDataURL("image/png");
  } catch { return null; }
}

// TASKS.csv #3016 (WA iron review) — inArea(hole_id): the Model area's checked holes (Model settings), as Estimation and the Variogram read
// them; null = every hole. It took 4,800 holes of the whole field with a 4.2 s stall on a 228-hole Model area, and opened on Al, not Fe.
export default function GradeThicknessModal({ assays, assayElements, collars, survey, layers, inArea = null, onClose }) {
  const { desurveyMethod, addMapLayer, project } = useStore(); // addMapLayer: #2755; project: #2880 (the grid's CRS)
  const { structuralTrends, generatedSurfaces } = useStore(); // #5341 — where a body's orientation can be taken from
  const symbols = (assayElements || []).map((e) => e.symbol);
  const lead = useLeadCommodity(); // #3016
  const [symbol, setSymbolRaw] = useState(() => preferredElement(symbols, "gradeThickness", lead) || symbols[0] || "");
  const setSymbol = (v) => { setSymbolRaw(v); rememberElement("gradeThickness", v); };
  const unit = (assayElements || []).find((e) => e.symbol === symbol)?.unit || "ppm";
  const [gtView, setGtView] = useState("plan"); // TASKS.csv #3089 — "plan" | "long" (a long section, for a steep vein or lode)
  const [cutoff, setCutoff] = useState(""); // the intercepts' grade cut-off: typed (#264)
  const [minLength, setMinLength] = useState(0);
  const [dilution, setDilution] = useState(2); // Best intercepts' own default
  const [unitCode, setUnitCode] = useState("");
  const offer = oxideOffer(symbol, unit);
  const [asOxide, setAsOxide] = useState(false);
  const ox = asOxide && offer ? offer : null, f = ox ? ox.factor : 1;
  const gradeLabel = gradeUnitLabel(symbol, unit), shownGrade = ox ? `${gradeLabel} ${ox.oxide}` : gradeLabel, gtLabel = gtUnitLabel(gradeLabel, ox?.oxide);
  const codes = useMemo(() => [...new Set((layers?.litho || []).map((r) => String(r.value ?? "")).filter(Boolean))].sort(), [layers]);

  const lab = useMemo(() => { const a = excludeQAQC(assays || []); return inArea ? a.filter((r) => inArea(r.hole_id)) : a; }, [assays, inArea]); // #3016
  const areaHoles = useMemo(() => (inArea ? new Set(lab.map((r) => r.hole_id)).size : 0), [lab, inArea]);
  const positionAt = useMemo(() => {
    const byHole = new Map(); for (const s of survey || []) (byHole.get(s.hole_id) || byHole.set(s.hole_id, []).get(s.hole_id)).push(s);
    const cache = new Map(), col = new Map((collars || []).map((c) => [c.hole_id, c]));
    return (h, md) => {
      if (!cache.has(h)) { const c = col.get(h); let t = []; try { t = c ? desurveyHole(c, byHole.get(h) || [], desurveyMethod) || [] : []; } catch { t = []; } cache.set(h, t); }
      const t = cache.get(h); if (!t.length) return null;
      let k = 1; while (k < t.length - 1 && t[k].md < md) k++;
      const a = t[k - 1] || t[0], b = t[k] || a, w = b.md > a.md ? Math.min(1, Math.max(0, (md - a.md) / (b.md - a.md))) : 0;
      return { x: a.x + (b.x - a.x) * w, y: a.y + (b.y - a.y) * w, z: a.z + (b.z - a.z) * w };
    };
  }, [collars, survey, desurveyMethod]);
  const cut = cutoff === "" ? NaN : Number(cutoff);
  const totals = useMemo(() => {
    if (!symbol || !Number.isFinite(cut)) return null;
    const src = unitCode ? clipAssaysToUnit(lab, layers?.litho || [], unitCode) : lab;
    const rows = computeBestIntercepts(src, symbol, unit, Object.fromEntries((assayElements || []).map((e) => [e.symbol, e.unit])), { cutoff: cut / f, maxInternalDilution: Number(dilution) || 0, minLength: Number(minLength) || 0 });
    const hs = holeTotals(rows, positionAt).map((h) => ({ ...h, gt: h.gt * f, vertGt: h.vertGt * f, meanGrade: h.meanGrade == null ? null : h.meanGrade * f }));
    // drilled and assayed for the element but no intercept: a 0 (the estimate closes against it), placed at the hole's middle sample
    const hit = new Set(hs.map((h) => h.hole_id)), zeros = [];
    for (const [h, [a, b]] of zeroControlHoles(src, symbol, hit)) { const p = positionAt(h, (a + b) / 2); if (p) zeros.push({ hole_id: h, x: p.x, y: p.y, z: p.z, gt: 0, thicknessM: 0 }); } // z: #3089
    return { holes: hs, zeros };
  }, [symbol, unit, cut, f, minLength, dilution, unitCode, lab, layers, assayElements, positionAt]);

  // TASKS.csv #5341 — the body's dip and dip direction, both typed or taken from a suggestion; blank = flat
  const [dip, setDip] = useState(""), [dipDir, setDipDir] = useState("");
  const needDir = Number(dip) > 0 && dipDir === "";
  const body = useMemo(() => (Number(dip) > 0 && dipDir !== "" ? { dip: Number(dip), dipDir: Number(dipDir) } : null), [dip, dipDir]);
  const suggestions = useMemo(() => [
    ...(structuralTrends?.trends || []).map((t) => ({ name: t.name, dip: t.dip, dipDir: t.dipAzimuth })),
    ...(generatedSurfaces || []).map((s) => { const o = typeof s.vertices?.[0] === "number" ? surfaceOrientation(s.vertices, s.indices) : null; return o && { name: s.name, ...o }; }).filter(Boolean),
  ].map((s) => ({ name: s.name, dip: Math.round(s.dip), dipDir: Math.round(s.dipDir) % 360 })).filter((s) => s.dip < 90), [structuralTrends, generatedSurfaces]);

  // the plan estimate
  // #5313 — the plan (estimate, circles, contour, Maps plan) takes vertical thickness (through the body, #5341); the table below stays downhole
  const oriented = useMemo(() => (totals ? orientHoles(totals.holes, body) : []), [totals, body]);
  const left = useMemo(() => oriented.filter((h) => h.parallel).map((h) => h.hole_id), [oriented]); // nearly along the body: not used
  const planned = useMemo(() => (totals ? planHoles(totals.holes, body).filter((h) => Number.isFinite(h.x)) : []), [totals, body]);
  const pts = useMemo(() => (totals ? [...planned, ...totals.zeros] : []), [planned, totals]);
  const spacing = useMemo(() => planSpacing(pts), [pts]);
  const [cell, setCell] = useState(""), [radius, setRadius] = useState(""), [gtCut, setGtCut] = useState(""), [density, setDensity] = useState("");
  const cellM = Number(cell) > 0 ? Number(cell) : spacing ? Math.max(1, Math.round(spacing / 4)) : null;
  const radiusM = Number(radius) > 0 ? Number(radius) : spacing ? Math.round(spacing * 2.5) : null; // #2420's rule: a block between two holes reaches both
  const [run, setRun] = useState(0);
  useEffect(() => { setRun(0); }, [body]); // #5341 — a grid estimated for another orientation is not shown, or exported under this one's header
  const idwGrid = useMemo(() => (run && pts.length >= 2 && cellM && radiusM ? planGrid(pts, { cell: cellM, radius: radiusM, pad: radiusM / 2 }) : null), [run]); // computed on Run only (the inputs above are read then)
  // TASKS.csv #2756 — ordinary kriging beside inverse distance: each variable's own 2D variogram, the same nodes (lib/planKriging.js, loaded
  // on demand with the estimator's okEstimate). The method in force is the one chosen when Run was pressed.
  const [method, setMethod] = useState("idw"), [runMethod, setRunMethod] = useState("idw");
  const [ok, setOk] = useState(null);
  useEffect(() => {
    if (!run || runMethod !== "ok" || pts.length < 2 || !cellM || !radiusM) { setOk(null); return undefined; }
    let live = true;
    setOk({ busy: true });
    import("../lib/planKriging.js").then(({ planVariogram, planGridOK, sdSummary, sdPixels }) => {
      if (!live) return;
      const vgGT = planVariogram(pts, "gt", spacing), vgTh = planVariogram(pts, "thicknessM", spacing);
      const grid = planGridOK(pts, { cell: cellM, radius: radiusM, pad: radiusM / 2, vgGT: vgGT.fit, vgTh: vgTh.fit });
      // #2820 — each variable's kriging standard deviation, and GT's as a shaded image under the plan (one pixel per node)
      const sd = { gt: sdSummary(grid?.sdGT), thickness: sdSummary(grid?.sdTh) };
      setOk({ grid, vgGT, vgTh, sd, sdImage: grid?.sdGT && sd.gt ? sdImageUrl(sdPixels, grid.sdGT, grid.nx, grid.ny, sd.gt.max) : null });
    });
    return () => { live = false; };
  }, [run]); // as the inverse-distance grid: on Run only
  const grid = runMethod === "ok" ? ok?.grid ?? null : idwGrid;
  const [showSd, setShowSd] = useState(true); // #2820 — the GT kriging standard deviation shaded under the plan
  const gtc = gtCut === "" ? NaN : Number(gtCut);
  const summary = useMemo(() => (grid && Number.isFinite(gtc) ? planSummary(grid, gtc, density, unit) : null), [grid, gtc, density, unit]);
  const outside = useMemo(() => (grid && Number.isFinite(gtc) ? outsideHoles(grid, gtc, pts) : null), [grid, gtc, pts]); // TASKS.csv #5540
  // TASKS.csv #2650 — the same grid in square panels (a strip, an in-situ recovery pattern): a panel counts when its mean GT reaches the cut-off
  const [panelText, setPanelText] = useState("");
  const [planMsg, setPlanMsg] = useState(null); // #2755
  const panels = useMemo(() => (grid && Number.isFinite(gtc) && Number(panelText) > 0 && Number(density) > 0 ? gridPanels(grid, { panelM: Number(panelText), gtCut: gtc, density: Number(density) }) : null), [grid, gtc, panelText, density]);
  const contour = useMemo(() => (grid && Number.isFinite(gtc) ? contourSegments(grid, grid.gt, gtc) : []), [grid, gtc]);

  // plan drawing
  const W = 520, H = 360;
  const view = useMemo(() => {
    const P = pts.length ? pts : [];
    if (!P.length) return null;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const pad = Math.max(10, 0.05 * Math.max(x1 - x0, y1 - y0)); x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
    const s = Math.min((W - 20) / Math.max(1, x1 - x0), (H - 20) / Math.max(1, y1 - y0));
    const gmax = Math.max(1e-9, arrMax(P.map((p) => p.gt || 0)));
    return { X: (x) => 10 + (x - x0) * s, Y: (y) => H - 10 - (y - y0) * s, R: (g) => (g > 0 ? 3 + 11 * Math.sqrt(g / gmax) : 2.5) };
  }, [pts]);
  const fmt = (v, d = 1) => (v == null || !Number.isFinite(v) ? "—" : v.toLocaleString(undefined, { maximumFractionDigits: d }));
  // #5341 — what the export headers say about the orientation (export text stays English)
  const bodyText = body ? `vertical for a body dipping ${body.dip} degrees towards ${body.dipDir} (length x |hole direction . body normal| / |normal z|)` : "vertical for a flat body (each intercept's vertical extent)";
  const leftText = left.length ? ` Left out of the plan, within ${NEAR_PARALLEL_DEG} degrees of the body: ${left.join(", ")}.` : "";
  // TASKS.csv #2880 — the plan grid out: GT, thickness and, with kriging, each one's standard deviation per node, as CSV rows or GeoTIFF bands
  const exportGridCsv = async () => {
    if (!grid) return;
    const { planGridRows, gridMethodText } = await import("../lib/planGridExport.js");
    const rows = planGridRows(grid, `gt_${gtLabel.replace(/[^\w%]+/g, "_")}`);
    const header = [`# Grade x thickness plan grid (GeoStrix): ${symbol}${ox ? ` reported as ${ox.oxide} (x ${ox.factor})` : ""}, intercepts at ${cut} ${shownGrade}, ${gridMethodText(grid)}, ${Math.round(grid.cell)} m nodes, ${Math.round(grid.radius)} m search. Thickness and GT are ${bodyText}.${leftText} Nodes with no hole in reach are not listed. Not a resource estimate.`];
    saveFile({ suggestedName: `grade_thickness_${symbol}_plan_grid.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: [...header, toCsv(rows, { escapeFormulae: FORMULA_LEAD })].join("\n"), encoding: "text" });
  };
  const exportGridTiff = async () => {
    if (!grid) return;
    const [{ planGridTiff }, { saveGeoTIFF }, { tiedExportNote }] = await Promise.all([import("../lib/planGridExport.js"), import("../lib/gridExport.js"), import("../lib/tiedExport.js")]);
    const out = await planGridTiff(grid, project); if (!out) return; // #5738
    const g = out.g;
    saveGeoTIFF(`grade_thickness_${symbol}_plan_grid.tif`, out.buf);
    setPlanMsg(tr("GeoTIFF of the plan grid: {n} bands in this order: {names}; {nx} × {ny} nodes of {c} m, no data where no hole is in reach.", { n: g.bands.length, names: g.bands.map((b) => b.name).join(", "), nx: g.nx, ny: g.ny, c: Math.round(g.dx) }) + tiedExportNote(out.tie));
  };
  const exportCsv = () => {
    if (!totals) return;
    const rows = oriented.map((h) => ({ hole_id: h.hole_id, from_m: +h.from.toFixed(2), to_m: +h.to.toFixed(2), thickness_m: +h.thicknessM.toFixed(2), vertical_thickness_m: h.parallel || h.vertThicknessM == null ? "" : +h.vertThicknessM.toFixed(2), sampled_m: +h.sampledM.toFixed(2), [`gt_${gtLabel.replace(/[^\w%]+/g, "_")}`]: +h.gt.toPrecision(5), [`vertical_gt_${gtLabel.replace(/[^\w%]+/g, "_")}`]: h.parallel || h.vertGt == null ? "" : +h.vertGt.toPrecision(5), [`mean_grade_${shownGrade.replace(/[^\w%]+/g, "_")}`]: h.meanGrade == null ? "" : +h.meanGrade.toPrecision(4), top_rl: h.topRL == null ? "" : +h.topRL.toFixed(1), base_rl: h.baseRL == null ? "" : +h.baseRL.toFixed(1), x: h.x == null ? "" : +h.x.toFixed(1), y: h.y == null ? "" : +h.y.toFixed(1) }));
    const header = [`# Grade x thickness per hole (GeoStrix): ${symbol}${ox ? ` reported as ${ox.oxide} (x ${ox.factor})` : ""}, intercepts at ${cut} ${shownGrade}, min length ${Number(minLength) || 0} m, internal dilution ${Number(dilution) || 0} m${unitCode ? `, within ${unitCode}` : ""}; thickness in downhole metres; GT over the sampled metres; the vertical_ columns are what the plan estimate uses, ${bodyText}.${leftText}`];
    saveFile({ suggestedName: `grade_thickness_${symbol}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: [...header, toCsv(rows, { escapeFormulae: FORMULA_LEAD })].join("\n"), encoding: "text" });
  };

  const field = { display: "flex", flexDirection: "column", gap: 3, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" };
  const inp = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "4px 6px", color: "var(--color-text)", fontSize: "var(--font-size-sm)", width: 90 };
  const th = { textAlign: "start", padding: "5px 7px", background: "var(--color-bg-subtle)", borderBottom: "1px solid var(--color-border)", position: "sticky", top: 0, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", fontWeight: 600 };
  const td = { padding: "4px 7px", borderBottom: "1px solid var(--color-border-light)", whiteSpace: "nowrap", fontSize: "var(--font-size-sm)" };
  const note = { fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.5 };
  // TASKS.csv #4073 — the dialog as steps on the shared StepDialog: Intercepts, Estimate (the plan view only) and Result; the long section has no estimate step.
  const [stepAt, setStepAt] = useState(0);
  const col = { display: "flex", flexDirection: "column", gap: 10, width: "100%" };
  const row = { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" };
  const isLong = gtView === "long";
  const title = isLong ? tr("Grade × thickness on a long section") : tr("Grade × thickness in plan");
  const showOnPlan = () => { showGtOnPlan({ symbol: ox ? ox.oxide : symbol, label: gtLabel, title: `GT (${gtLabel}), intercepts at ${cut} ${shownGrade}${body ? `, ${body.dip}° → ${body.dipDir}°` : ""}`, holes: pts.map((h) => ({ hole_id: h.hole_id, x: h.x, y: h.y, gt: h.gt, thicknessM: h.thicknessM })) }); setPlanMsg(tr("The holes' GT is on the Maps tab's plan, as circles sized by GT (until the app is closed or you clear it there).")); };
  const canEstimate = !(needDir || pts.length < 2 || !cellM || !radiusM);
  const bodyNotes = (
    <>
      {needDir && <div style={note} role="status">{tr("Type the dip direction too.")}</div>}
      {!body && !needDir && totals && inclinedHoles(totals.holes) && <div style={note}>{tr("Assumes a flat body.")}</div>}
      {left.length > 0 && <div style={note} role="status">{tr("{n} hole(s) within {d}° of the body left out: {holes}.", { n: left.length, d: NEAR_PARALLEL_DEG, holes: left.slice(0, 20).join(", ") + (left.length > 20 ? ", …" : "") })}</div>}
    </>
  );
  const helpCard = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-accent-dark)", marginBottom: 6, cursor: "pointer" }}>{tr("How it works")}</summary>
        {gtView === "long" ? <div style={note}>{tr("For a steep vein or lode: each hole's intercept thickness and grade × thickness (GT), by the Best intercepts rules, at the intercepts' mid-point, projected on a vertical plane along strike and contoured in three panels (thickness, grade, GT), or four with the kriging standard deviation, within the drilled extent.")}</div> : <div style={note}>{tr("For a thin, flat body: each hole's mineralized thickness and grade × thickness (GT) from its intercepts, by the Best intercepts rules; GT and thickness are interpolated in plan and contoured at a GT cut-off you choose. The plan uses vertical thickness.")}</div>}
        {inArea && <div style={note}>{tr("Samples from the Model area's {n} checked holes (Model settings).", { n: areaHoles })}</div>}{/* #3016 */}
      <button data-btn-own="" type="button" className="gs-btn gs-btn--sm" style={{ marginTop: 6 }} data-dialog-help-page="grade-thickness" onClick={() => openHelp("grade-thickness")} aria-label={tr("Help: {name}", { name: tr("Grade × thickness") })} title={tr("Help for this tool (F1, works offline)")}>{tr("Help")}</button>{/* TASKS.csv #3452 — the help page of the tool */}
    </details>
  );
  const intercepts = {
    key: "intercepts", label: tr("Intercepts"), primary: { label: isLong ? tr("Next: result") : tr("Next: estimate"), disabled: !totals }, render: () => (
      <div style={col}>
        {/* TASKS.csv #3089 — Plan (a thin, flat body) or Long section (a steep vein or lode) */}
        <label style={{ ...field, flexDirection: "row", alignItems: "center", gap: 8 }}>{tr("View")}<select value={gtView} onChange={(e) => setGtView(e.target.value)} style={{ ...inp, width: "auto" }} aria-label={tr("Grade × thickness view")}>
          <option value="plan">{tr("Plan (a thin, flat body)")}</option>
          <option value="long">{tr("Long section (a steep vein or lode)")}</option>
        </select></label>
        <div style={row}>
          <label style={field}>{tr("Element")}<select value={symbol} onChange={(e) => { setSymbol(e.target.value); setCutoff(""); setGtCut(""); setAsOxide(false); }} style={inp} aria-label={tr("Element")}>{symbols.map((s) => <option key={s} value={s}>{s} ({gradeUnitLabel(s, (assayElements || []).find((e) => e.symbol === s)?.unit)})</option>)}</select></label>
          {offer && <label style={{ ...field, flexDirection: "row", alignItems: "center", gap: 5 }}><input type="checkbox" checked={asOxide} onChange={(e) => { setAsOxide(e.target.checked); setCutoff(""); setGtCut(""); }} />{tr("Report as {oxide} (× {f})", { oxide: offer.oxide, f: offer.factor })}</label>}
          <label style={field}>{tr("Intercept cut-off ({unit})", { unit: shownGrade })}<NumberInput allowEmpty min="0" value={cutoff} placeholder={tr("cut-off")} onChange={(v) => setCutoff(v == null ? "" : String(v))} style={inp} aria-label={tr("Intercept cut-off")} /></label>
          <label style={field}>{tr("Minimum length (m)")}<NumberInput allowEmpty min="0" value={minLength} onChange={(v) => setMinLength(v == null ? "" : String(v))} style={inp} /></label>
          <label style={field}>{tr("Max internal dilution (m)")}<NumberInput allowEmpty min="0" value={dilution} onChange={(v) => setDilution(v == null ? "" : String(v))} style={inp} /></label>
          {codes.length > 0 && <label style={field}>{tr("Within a logged unit")}<select value={unitCode} onChange={(e) => setUnitCode(e.target.value)} style={inp} aria-label={tr("Within a logged unit")}><option value="">{tr("(any)")}</option>{codes.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>}
        </div>
        {!Number.isFinite(cut) && <div style={note}>{tr("Type the intercepts' cut-off: none is chosen for you.")}</div>}
        {totals && (
            <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("{n} hole(s) with an intercept at {c} {u}; {z} hole(s) assayed for {el} with none (read as 0 in the plan estimate). GT in {gt}.", { n: totals.holes.length, c: cut, u: shownGrade, z: totals.zeros.length, el: symbol, gt: gtLabel })}{ox ? " " + tr("Grades and GT are {oxide}: {el} × {f}, the stoichiometric factor (Calc. element's preset).", { oxide: ox.oxide, el: symbol, f: ox.factor }) : ""}</div>
        )}
      </div>) };
  const estimate = {
    key: "estimate", label: tr("Estimate"), primary: { label: tr("Estimate GT and thickness"), onClick: () => { setRunMethod(method); setRun((n) => n + 1); setStepAt(2); }, disabled: !canEstimate }, render: () => (
      <div style={col}>
            <div className="ge-section-label" style={{ marginTop: 4 }}>{tr("Estimate in plan")}</div>
        <div style={row}>{/* #5341 */}
          <label style={field}>{tr("Body dip (°)")}<NumberInput allowEmpty min="0" max="89" value={dip} onChange={(v) => setDip(v == null ? "" : String(v))} style={inp} /></label>
          <label style={field}>{tr("Dip direction (°)")}<NumberInput allowEmpty min="0" max="360" value={dipDir} onChange={(v) => setDipDir(v == null ? "" : String(v))} style={inp} /></label>
          {suggestions.length > 0 && <label style={field}>{tr("Suggestions")}<select value="" onChange={(e) => { const s = suggestions[Number(e.target.value)]; if (s) { setDip(String(s.dip)); setDipDir(String(s.dipDir)); } }} style={{ ...inp, width: "auto" }}>
            <option value="">—</option>{suggestions.map((s, k) => <option key={k} value={k}>{`${s.name}: ${s.dip}° → ${s.dipDir}°`}</option>)}
          </select></label>}
        </div>
        {bodyNotes}
        <div style={row}>
              <label style={field}>{tr("Cell (m)")}<NumberInput allowEmpty min="0" value={cell} placeholder={cellM ? String(cellM) : ""} onChange={(v) => setCell(v == null ? "" : String(v))} style={inp} aria-label={tr("Plan cell (m)")} /></label>
              <label style={field} title={tr("No hole within this distance of a node leaves it unestimated (not barren). Blank = 2.5 times the typical hole spacing.")}>{tr("Search radius (m)")}<NumberInput allowEmpty min="0" value={radius} placeholder={radiusM ? String(radiusM) : ""} onChange={(v) => setRadius(v == null ? "" : String(v))} style={inp} aria-label={tr("Plan search radius (m)")} /></label>
              <label style={field}>{tr("GT cut-off ({u})", { u: gtLabel })}<NumberInput allowEmpty min="0" value={gtCut} placeholder={tr("cut-off")} onChange={(v) => setGtCut(v == null ? "" : String(v))} style={inp} aria-label={tr("GT cut-off")} /></label>
              <label style={field}>{tr("Density (t/m³)")}<NumberInput allowEmpty min="0" value={density} onChange={(v) => setDensity(v == null ? "" : String(v))} style={inp} aria-label={tr("Density (t/m³)")} /></label>
              <label style={field} title={tr("Optional: the side of a square panel (a strip, an in-situ recovery pattern); each panel counts when its mean GT reaches the GT cut-off.")}>{tr("Panel side (m)")}<NumberInput allowEmpty min="0" value={panelText} placeholder={tr("optional")} onChange={(v) => setPanelText(v == null ? "" : String(v))} style={inp} aria-label={tr("Panel side (m)")} /></label>{/* #2650 */}
              <label style={field} title={tr("Ordinary kriging weighs the nearest holes by 2D variograms fitted to their GT and thickness; inverse distance by distance alone.")}>{tr("Method")}<select value={method} onChange={(e) => setMethod(e.target.value)} style={{ ...inp, width: "auto" }} aria-label={tr("Plan estimation method")}>
                <option value="idw">{tr("Inverse distance (squared)")}</option>
                <option value="ok">{tr("Ordinary kriging (a 2D variogram of each)")}</option>
              </select></label>{/* #2756 */}
        </div>
            {runMethod === "ok" && ok?.busy && <div style={note}>{tr("Kriging the plan grid…")}</div>}{/* #2756 */}
            {spacing && <div style={note}>{tr("Holes typically {s} m apart: blank cell = a quarter of that, blank search = 2.5 times it.", { s: Math.round(spacing) })}</div>}
      </div>) };
  const result = {
    key: "result", label: tr("Result"), primary: isLong ? { label: tr("Close"), onClick: onClose } : { label: tr("Show on the Maps plan"), onClick: showOnPlan, disabled: needDir || !totals?.holes?.length }, render: () => (
      <div style={col}>
        {totals && (isLong ? <Suspense fallback={null}><LongSectionGT holes={totals.holes} zeros={totals.zeros} symbol={ox ? ox.oxide : symbol} shownGrade={shownGrade} gtLabel={gtLabel} cut={cut} field={field} inp={inp} note={note} /></Suspense> : (<>
            {bodyNotes}
                        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <div style={{ overflow: "auto", maxHeight: 360, flex: "1 1 330px", border: "1px solid var(--color-border)", borderRadius: 6 }}>
                <table style={{ borderCollapse: "collapse", width: "100%" }}>
                  <thead><tr>{[tr("Hole"), tr("Downhole thickness (m)"), tr("Downhole GT ({u})", { u: gtLabel }), tr("Grade ({u})", { u: shownGrade }), tr("Top RL"), tr("Base RL")].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
                  <tbody>{oriented.slice(0, 300).map((h) => <tr key={h.hole_id} title={h.sensitive ? tr("Sensitive to the dip") : undefined}><td style={{ ...td, fontWeight: 600 }}>{h.hole_id}</td><td style={td}>{fmt(h.thicknessM, 2)}</td><td style={td}>{fmt(h.gt, 3)}</td><td style={td}>{fmt(h.meanGrade, 3)}</td><td style={td}>{fmt(h.topRL, 1)}</td><td style={td}>{fmt(h.baseRL, 1)}</td></tr>)}</tbody>
                </table>
              </div>
              {view && (
                <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr("Plan of grade × thickness per hole")} style={{ border: "1px solid var(--color-border)", borderRadius: 6, background: "var(--color-bg-subtle)", direction: "ltr" }}>
                  {grid?.method === "ok" && showSd && ok?.sdImage && (() => { const x0 = grid.x0 - grid.cell / 2, x1 = grid.x0 + (grid.nx - 0.5) * grid.cell, y0 = grid.y0 - grid.cell / 2, y1 = grid.y0 + (grid.ny - 0.5) * grid.cell; /* #2820 */
                    return <image href={ok.sdImage} x={view.X(x0)} y={view.Y(y1)} width={view.X(x1) - view.X(x0)} height={view.Y(y0) - view.Y(y1)} preserveAspectRatio="none" style={{ imageRendering: "pixelated" }}><title>{tr("GT kriging standard deviation: palest beside the holes, darkest where they are farthest apart")}</title></image>; })()}
                  {contour.map((s, k) => <line key={`c${k}`} x1={view.X(s[0])} y1={view.Y(s[1])} x2={view.X(s[2])} y2={view.Y(s[3])} stroke="#c2410c" strokeWidth={1.5} />)}
                  {totals.zeros.map((p) => <circle key={`z${p.hole_id}`} cx={view.X(p.x)} cy={view.Y(p.y)} r={view.R(0)} fill="none" stroke="#8a94a3" strokeWidth={1}><title>{`${p.hole_id}: 0`}</title></circle>)}
                  {planned.map((h) => <circle key={h.hole_id} cx={view.X(h.x)} cy={view.Y(h.y)} r={view.R(h.gt)} fill="#2563eb" fillOpacity={0.45} stroke="#1e3a8a" strokeWidth={0.8}><title>{`${h.hole_id}: ${fmt(h.gt, 3)} ${gtLabel}, ${fmt(h.thicknessM, 2)} m`}</title></circle>)}
                </svg>
              )}
            </div>
            {grid && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{/* #2880 */}
              <button type="button" onClick={exportGridCsv} className="gs-btn gs-btn--sm" style={{ width: "auto", display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}><Download size={14} />{tr("Export the plan grid (CSV)")}</button>
              <button type="button" onClick={exportGridTiff} className="gs-btn gs-btn--sm" style={{ width: "auto", display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }} title={tr("GT, thickness and, with kriging, their standard deviations, one band each, in the project's CRS")}><Download size={14} />{tr("Export the plan grid (GeoTIFF)")}</button>
            </div>}
            <div style={{ display: "flex", gap: 8 }}><button type="button" onClick={exportCsv} className="gs-btn gs-btn--sm" style={{ width: "auto", display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}><Download size={14} />{tr("Export per-hole totals (CSV)")}</button>
              <button type="button" disabled={!contour.length} /* TASKS.csv #2755 */ onClick={() => { const l = gtContourLayer(contour, { level: gtc, label: gtLabel, symbol: ox ? ox.oxide : symbol, cellM: grid?.cell }); if (l) { addMapLayer(l); setPlanMsg(tr("Added \"{name}\" as a map layer: on the Maps plan and in StrixViewer, and exported like any other.", { name: l.name })); } }}
                className="gs-btn gs-btn--sm" style={{ width: "auto", cursor: contour.length ? "pointer" : "default" }} title={tr("The contour at the GT cut-off, as lines in a map layer of the project.")}>{tr("Add the GT contour as a map layer")}</button></div>
            {planMsg && <div role="status" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>{planMsg}</div>}
            {grid && (
              <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.6 }}>
                {grid.method === "ok" ? <div>{tr("{n} of {t} nodes estimated ({c} m cells{v}, {r} m search, ordinary kriging from the nearest {k} holes).", { n: grid.estimated.toLocaleString(), t: (grid.nx * grid.ny).toLocaleString(), c: +grid.cell.toFixed(1), v: grid.cell !== grid.cellAsked ? tr(", coarsened to stay under the node limit") : "", r: grid.radius, k: grid.maxSamples })}</div> : (
                <div>{tr("{n} of {t} nodes estimated ({c} m cells{v}, {r} m search, inverse distance squared).", { n: grid.estimated.toLocaleString(), t: (grid.nx * grid.ny).toLocaleString(), c: +grid.cell.toFixed(1), v: grid.cell !== grid.cellAsked ? tr(", coarsened to stay under the node limit") : "", r: grid.radius })}</div>
                )}
                {runMethod === "ok" && ok?.grid && [[ok.vgGT, tr("GT")], [ok.vgTh, tr("Thickness")]].map(([v, what]) => <div key={what}>{v.fit
                  ? tr("{what}: variogram nugget {n}, sill {s}, range {r} m, r² {q} ({p} pairs).", { what, n: Number(v.fit.nugget.toPrecision(3)).toLocaleString(), s: Number(v.fit.sill.toPrecision(3)).toLocaleString(), /* three figures, whatever the unit */ r: Math.round(v.fit.range), q: v.fit.rSquared == null ? "—" : v.fit.rSquared.toFixed(2), p: v.nPairs.toLocaleString() })
                    + ((v.fit.rSquared != null && v.fit.rSquared < 0.5) || v.fit.nuggetRatio >= 0.8 ? " " + tr("A weak or nugget-dominated fit: kriging adds little over inverse distance here.") : "")
                    + (v.rangeBeyond ? " " + tr("Its range lies past the reliable lags: extrapolated, not measured.") : "")
                  : tr("{what}: no variogram could be fitted (too few holes or pairs, no range, or one value): estimated by inverse distance.", { what })}</div>)}
                {grid.method === "ok" && ok?.sd && [[ok.sd.gt, tr("GT"), gtLabel], [ok.sd.thickness, tr("Thickness"), "m"]].filter(([s]) => s).map(([s, what, u]) => <div key={`sd${what}`}>{tr("{what}: kriging standard deviation {a}–{b} {u} (median {m}): lowest beside the holes, highest where they are farthest apart.", { what, a: Number(s.min.toPrecision(3)).toLocaleString(), b: Number(s.max.toPrecision(3)).toLocaleString(), m: Number(s.median.toPrecision(3)).toLocaleString(), u })}</div>)}{/* #2820 */}
                {grid.method === "ok" && ok?.sdImage && <label style={{ display: "flex", alignItems: "center", gap: 5 }} title={tr("The square root of each node's kriging variance: it depends on hole positions and the variogram, not their values, and shows where the kriged plan is least sure.")}><input type="checkbox" checked={showSd} onChange={(e) => setShowSd(e.target.checked)} />{tr("Shade the plan by the GT kriging standard deviation (darkest = least sure)")}</label>}{/* #2820 */}
                {grid.method === "ok" && (grid.clamped > 0 || grid.fallback > 0) && <div>{tr("{c} negative kriged value(s) set to 0; {f} node value(s) kept inverse distance (a singular system).", { c: grid.clamped.toLocaleString(), f: grid.fallback.toLocaleString() })}</div>}{/* #2756 */}
                {!Number.isFinite(gtc) ? <div>{tr("Type the GT cut-off for the contour and totals.")}</div> : summary && (
                  <div>{tr("At GT ≥ {c} {u}: {a} km² ({n} nodes), mean thickness {th} m, mean grade {g} {gu}{v}.", { c: gtc, u: gtLabel, a: fmt(summary.areaM2 / 1e6, 3), n: summary.nodes.toLocaleString(), th: fmt(summary.meanThicknessM, 2), g: fmt(summary.meanGrade == null ? null : summary.meanGrade, 3), gu: shownGrade, v: summary.tonnes != null ? tr("; {t} t at {d} t/m³, {m} {mu} of {el}", { t: fmt(summary.tonnes, 0), d: Number(density), m: fmt(metalAmount(summary.metal, summary.metalUnit)?.v, 3), mu: metalAmount(summary.metal, summary.metalUnit)?.u || "", /* #5540 */ el: ox ? ox.oxide : symbol }) : tr("; type a density for tonnes and metal") })}{outside?.share >= 0.01 && " " + tr("{p}% lies outside the holes, to {d} m.", { p: Math.round(100 * outside.share), d: Math.round(outside.farM) })}</div>
                )}
                {panels && <div>{panels.totals.orePanels ? tr("In {p} m panels: {n} of {m} reach GT ≥ {c} {u}: {a} km², {t} t at {g} {gu}, mean thickness {th} m.", { p: Number(panelText), n: panels.totals.orePanels, m: panels.totals.panels, c: gtc, u: gtLabel, a: fmt(panels.totals.area / 1e6, 3), t: fmt(panels.totals.tonnes, 0), g: fmt(panels.totals.grade, 3), gu: shownGrade, th: fmt(panels.totals.thick, 2) }) : tr("In {p} m panels: none of {m} reaches GT ≥ {c} {u}.", { p: Number(panelText), m: panels.totals.panels, c: gtc, u: gtLabel })}</div>}{/* #2650 */}
                <div style={{ ...note, marginTop: 4 }}><b>{tr("Not a resource estimate.")}</b>{" "}<MoreFold summary={tr("Why")} style={{ display: "inline-block", marginBottom: 0 }}>{grid.method === "ok" ? tr("Ordinary kriging of the holes' GT and thickness in plan, each with its own fitted 2D variogram; no declustering or classification. Between holes the numbers are the model's, not the data's. A node beyond the search radius of every hole is left out, not counted as barren; an assayed hole with no intercept counts as 0.") : tr("Inverse-distance interpolation of the holes' GT and thickness in plan; no declustering, variogram or classification. Between holes the numbers are the method's, not the data's. A node beyond the search radius of every hole is left out, not counted as barren; an assayed hole with no intercept counts as 0.")}</MoreFold></div>
              </div>
            )}
        </>))}
      </div>) };
  const steps = isLong ? [intercepts, result] : [intercepts, estimate, result];
  return <StepDialog title={title} width="min(900px, 95vw)" onClose={onClose} steps={steps} at={Math.min(stepAt, steps.length - 1)} onAt={setStepAt} help={helpCard} />;
}
