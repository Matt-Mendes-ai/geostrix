// TASKS.csv #3089 — Grade x thickness on a long section (the 'Long section' view of Grade x thickness): the plane, the thickness, the
// cell and search, a contour interval per panel; then the three stacked panels as one figure, shown here and exported as PNG / PDF, added
// to the Layout, and the pierce points as CSV. The holes' totals come from the modal (Best intercepts' rules at the user's cut-off).
import { useMemo, useState } from "react";
import { t as tr } from "../lib/i18n.js";
import { useStore } from "../lib/store.jsx";
import { saveFile } from "../lib/desktop.js";
import { toCsv, FORMULA_LEAD } from "../lib/tabular.js";
import { sectionFrame, projectPierces, sectionGrids, sectionGridsOK, sectionSpacing, contourLevels, pierceRows, hasHorizontalWidth } from "../lib/longSection.js"; // sectionGridsOK: #3122
import { layoutLongSection, drawLongSection } from "../lib/longSectionFigure.js";
import { imagePdf, dataUrlBytes } from "../lib/imagePdf.js";
import { gridMethodText } from "../lib/planGridExport.js"; // TASKS.csv #4759
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import MoreFold from "./MoreFold.jsx"; // TASKS.csv #4090 — the how behind a closed More

const KIND_WORD = { true: "true", horizontal: "horizontal", downhole: "downhole" }; // in the figure (English, as every export)

export default function LongSectionGT({ holes, zeros, symbol, shownGrade, gtLabel, cut, field, inp, note }) {
  const { addLayoutImage, goToModule } = useStore();
  const pierces = useMemo(() => [...(holes || []), ...(zeros || []).map((z) => ({ ...z, thicknessM: 0, meanGrade: 0, dir: null }))].filter((p) => Number.isFinite(p.x) && Number.isFinite(p.z)), [holes, zeros]);
  const fitFrame = useMemo(() => sectionFrame(pierces, { mode: "fit" }), [pierces]);
  const [mode, setMode] = useState(() => (fitFrame.error ? "azimuth" : "fit"));
  const [azText, setAzText] = useState("");
  const [kind, setKind] = useState("true");
  const frame = useMemo(() => (mode === "fit" ? fitFrame : sectionFrame(pierces, { mode: "azimuth", azimuthDeg: azText === "" ? NaN : Number(azText) })), [mode, fitFrame, pierces, azText]);
  const level = !frame.error && !hasHorizontalWidth(frame); // #5036 — a level plane has no horizontal width
  const used = level && kind === "horizontal" ? "true" : kind;
  const points = useMemo(() => (frame.error ? [] : projectPierces(pierces, frame, used)), [frame, pierces, used]);
  const spacing = useMemo(() => (points.length >= 2 ? sectionSpacing(points) : null), [points]);
  const [cell, setCell] = useState(""), [radius, setRadius] = useState("");
  const cellM = Number(cell) > 0 ? Number(cell) : spacing ? Math.max(1, Math.round(spacing / 4)) : null;
  const radiusM = Number(radius) > 0 ? Number(radius) : spacing ? Math.round(spacing * 2.5) : null;
  const [steps, setSteps] = useState(["", "", ""]);
  const [fig, setFig] = useState(null), [msg, setMsg] = useState(null);

  const kindLabel = { true: tr("true (normal to the plane)"), horizontal: tr("horizontal (level, across strike)"), downhole: tr("downhole (as logged)") };
  // TASKS.csv #3122 — the plan's ordinary kriging and standard deviation on the section too; the method in force is the one chosen when Draw was pressed
  const [method, setMethod] = useState("idw"), [showSd, setShowSd] = useState(true);
  // TASKS.csv #3123 — the mask (the pierce points' outline, or a distance from a pierce point) and the hole-id labels
  const [maskKind, setMaskKind] = useState("outline"), [maskText, setMaskText] = useState(""), [labels, setLabels] = useState(false);
  const maskM = maskKind === "distance" ? (Number(maskText) > 0 ? Number(maskText) : radiusM || 0) : 0;
  const fallbackNote = points.noDir > 0 && used !== "downhole" ? `; ${points.noDir} hole(s) without a direction: downhole thickness` : ""; // #5049
  const draw = async () => {
    let grid;
    if (method === "ok") {
      const k = await import("../lib/planKriging.js");
      grid = sectionGridsOK(points, { cell: cellM, radius: radiusM, maskM }, k);
    } else grid = sectionGrids(points, { cell: cellM, radius: radiusM, maskM });
    if (!grid) { setFig(null); setMsg(tr("Nothing to grid: at least two pierce points and a cell and search are needed.")); return; }
    const ok = grid.method === "ok";
    if (grid.maskM > 0 && maskKind !== "distance") setMaskKind("distance"); // #5047 — no outline to mask by
    const vals = [grid.thickness, grid.grade, grid.gt];
    const levels = vals.map((v, k) => contourLevels(v, { step: steps[k] }));
    const kw = KIND_WORD[used];
    const panels = [
      { title: `(a) Thickness, ${kw} (m)`, values: grid.thickness, levels: levels[0], unit: "m" },
      { title: `(b) Grade (${shownGrade})`, values: grid.grade, levels: levels[1], unit: shownGrade },
      { title: `(c) Grade × thickness (${gtLabel})`, values: grid.gt, levels: levels[2], unit: gtLabel },
    ];
    // the standard deviation of the GT kriging as a fourth panel: lowest beside the pierce points, highest where they are farthest apart
    if (ok && showSd && grid.sdGT) panels.push({ title: `(d) GT kriging standard deviation (${gtLabel})`, values: grid.sdGT, levels: contourLevels(grid.sdGT, {}), unit: gtLabel });
    // what the kriging fitted, said as the plan says it (a variable with no fit stays inverse distance)
    const fitMsg = (what, vg) => (vg?.fit ? tr("{what}: variogram nugget {n}, sill {s}, range {r} m, r² {q} ({p} pairs).", { what, n: +vg.fit.nugget.toPrecision(3), s: +vg.fit.sill.toPrecision(3), r: Math.round(vg.fit.range), q: vg.fit.rSquared != null ? +vg.fit.rSquared.toFixed(2) : "—", p: vg.nPairs }) : tr("{what}: no variogram could be fitted (too few holes or pairs, no range, or one value): estimated by inverse distance.", { what }));
    const L = layoutLongSection(grid, { width: 1600, count: panels.length });
    const c = document.createElement("canvas"); c.width = L.width; c.height = L.height;
    drawLongSection(c.getContext("2d"), L, grid, panels, { points, azimuth: frame.strikeAz, labels,
      method: `${symbol}: intercepts at ${cut} ${shownGrade}; ${points.length} pierce points, ${gridMethodText(grid)} (${+grid.cell.toFixed(1)} m cells, ${grid.radius} m search).`,
      note: `Long section along ${Math.round(frame.strikeAz)}°${mode === "fit" ? ` (strike of the intercepts' best-fit plane, dip ${Math.round(frame.dip)}°)` : ""}; contours stop ${grid.maskM > 0 ? `${Math.round(grid.maskM)} m from a pierce point` : "at the pierce points' outline (dashed)"}${fallbackNote}. Not a resource estimate.` });
    setFig({ png: c.toDataURL("image/png"), jpeg: c.toDataURL("image/jpeg", 0.92), w: c.width, h: c.height, grid, levels, ok });
    setMsg(grid.vgGT ? [fitMsg("GT", grid.vgGT), fitMsg(tr("Thickness"), grid.vgTh)].join(" ") : null);
  };
  const base = `gt_long_section_${symbol}`;
  const savePng = () => fig && saveFile({ suggestedName: `${base}.png`, filters: [{ name: "PNG", extensions: ["png"] }], content: dataUrlBytes(fig.png) });
  const savePdf = () => fig && saveFile({ suggestedName: `${base}.pdf`, filters: [{ name: "PDF", extensions: ["pdf"] }], content: imagePdf(dataUrlBytes(fig.jpeg), fig.w, fig.h, { title: `Grade x thickness long section, ${symbol}` }) });
  const toLayout = () => { if (!fig) return; addLayoutImage({ label: `GT long section, ${symbol} (${Math.round(frame.strikeAz)}°)`, src: fig.png, naturalW: fig.w, naturalH: fig.h }); goToModule("layout"); };
  const saveCsv = () => {
    if (!points.length) return;
    const header = `# Grade x thickness long-section pierce points (GeoStrix): ${symbol}, intercepts at ${cut} ${shownGrade}; section along ${Math.round(frame.strikeAz)} deg${mode === "fit" ? `, the intercepts' best-fit plane dipping ${Math.round(frame.dip)} deg` : ""}; thickness used: ${KIND_WORD[used]}${fallbackNote}; GT = the intercepts' grade x length over their sampled metres, scaled as the thickness is; a hole assayed with no intercept is a 0`;
    saveFile({ suggestedName: `${base}_pierce_points.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: [header, toCsv(pierceRows(points, { gradeLabel: shownGrade, gtLabel, kind: used }), { escapeFormulae: FORMULA_LEAD })].join("\n"), encoding: "text" });
  };

  return (
    <>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
        <label style={field}>{tr("Section plane")}<select value={mode} onChange={(e) => { setMode(e.target.value); setFig(null); }} style={{ ...inp, width: "auto" }} aria-label={tr("Section plane")}>
          <option value="fit" disabled={!!fitFrame.error}>{fitFrame.error ? tr("Along the intercepts' best-fit plane (they do not define one)") : tr("Along the intercepts' best-fit plane (strike {s}°, dip {d}°)", { s: Math.round(fitFrame.strikeAz), d: Math.round(fitFrame.dip) })}</option>
          <option value="azimuth">{tr("A vertical plane at a typed azimuth")}</option>
        </select></label>
        {mode === "azimuth" && <label style={field} title={tr("The direction along strike, read left to right on the section (degrees from grid north).")}>{tr("Azimuth along strike (°)")}<NumberInput allowEmpty value={azText === "" || azText == null ? null : azText} placeholder={fitFrame.error ? tr("azimuth") : String(Math.round(fitFrame.strikeAz))} onChange={(n) => { setAzText(n == null ? "" : String(n)); setFig(null); }} style={inp} aria-label={tr("Azimuth along strike (°)")} /></label>}
        <label style={field}>{tr("Thickness")}<select value={used} onChange={(e) => { setKind(e.target.value); setFig(null); }} style={{ ...inp, width: "auto" }} aria-label={tr("Long section thickness")}>
          {Object.entries(kindLabel).map(([k, l]) => <option key={k} value={k} disabled={k === "horizontal" && level}>{l}</option>)}
        </select></label>
        <label style={field}>{tr("Cell (m)")}<NumberInput min="0" allowEmpty value={cell === "" || cell == null ? null : cell} placeholder={cellM ? String(cellM) : ""} onChange={(n) => setCell(n == null ? "" : String(n))} style={inp} aria-label={tr("Long section cell (m)")} /></label>
        <label style={field} title={tr("No pierce point within this distance of a node leaves it out. Blank = 2.5 times their typical spacing on the section.")}>{tr("Search radius (m)")}<NumberInput min="0" allowEmpty value={radius === "" || radius == null ? null : radius} placeholder={radiusM ? String(radiusM) : ""} onChange={(n) => setRadius(n == null ? "" : String(n))} style={inp} aria-label={tr("Long section search radius (m)")} /></label>
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
        {[tr("Thickness interval (m)"), tr("Grade interval ({u})", { u: shownGrade }), tr("GT interval ({u})", { u: gtLabel })].map((l, k) => (
          <label key={k} style={field} title={tr("Blank: a round interval (1, 2 or 5 x 10^n) giving about six bands.")}>{l}<NumberInput min="0" allowEmpty value={steps[k] === "" || steps[k] == null ? null : steps[k]} placeholder={tr("round")} onChange={(n) => setSteps((p) => p.map((v, q) => (q === k ? (n == null ? "" : String(n)) : v)))} style={inp} aria-label={l} /></label>
        ))}
        <label style={field}>{tr("Method")}<select value={method} onChange={(e) => { setMethod(e.target.value); setFig(null); }} style={{ ...inp, width: "auto" }} aria-label={tr("Section estimation method")} title={tr("Ordinary kriging weighs the nearest holes by 2D variograms fitted to their GT and thickness; inverse distance by distance alone. Both estimate the same nodes.")}>{/* #3122 */}
          <option value="idw">{tr("Inverse distance (squared)")}</option>
          <option value="ok">{tr("Ordinary kriging (a 2D variogram of each)")}</option>
        </select></label>
        {method === "ok" && <label style={{ ...field, flexDirection: "row", alignItems: "center", gap: 5 }} title={tr("The square root of each node's kriging variance: it depends on hole positions and the variogram, not their values, and shows where the kriged plan is least sure.")}><input type="checkbox" checked={showSd} onChange={(e) => { setShowSd(e.target.checked); setFig(null); }} />{tr("Add a panel of the GT kriging standard deviation")}</label>}
        <label style={field}>{tr("Panels stop at")}<select value={maskKind} onChange={(e) => { setMaskKind(e.target.value); setFig(null); }} style={{ ...inp, width: "auto" }} aria-label={tr("Where the panels stop")} title={tr("The convex outline of the pierce points spans the gap between two separate patches of drilling; a distance from the nearest pierce point does not.")}>{/* #3123 */}
          <option value="outline">{tr("the outline of the pierce points")}</option>
          <option value="distance">{tr("a distance from the nearest pierce point")}</option>
        </select></label>
        {maskKind === "distance" && <label style={field}>{tr("Distance (m)")}<NumberInput min="0" allowEmpty value={maskText === "" || maskText == null ? null : maskText} placeholder={radiusM ? String(radiusM) : ""} onChange={(n) => { setMaskText(n == null ? "" : String(n)); setFig(null); }} style={inp} aria-label={tr("Mask distance (m)")} /></label>}
        <label style={{ ...field, flexDirection: "row", alignItems: "center", gap: 5 }}><input type="checkbox" checked={labels} onChange={(e) => { setLabels(e.target.checked); setFig(null); }} />{tr("Label with hole ids")}</label>{/* #3123 */}
        <button type="button" disabled={frame.error || points.length < 2 || !cellM || !radiusM} onClick={draw} className="gs-btn gs-btn--primary">{tr("Draw the long section")}</button>
      </div>
      {frame.error === "azimuth" && <div style={note}>{tr("Type the azimuth along strike: none is chosen for you.")}</div>}
      {!frame.error && (
        <div style={note}>{/* TASKS.csv #4090 — the count and the cautions in view; how the points are placed and the blank defaults behind More */}
          {tr("{n} pierce point(s), {z} of them holes with no intercept (read as 0).", { n: points.length, z: (zeros || []).length })}
          {mode === "azimuth" && used !== "downhole" ? " " + tr("Against a typed vertical plane, thickness is measured across that plane, not the true thickness of a dipping lode; the best-fit plane gives that.") : ""}
          {points.noDir > 0 && used !== "downhole" ? " " + tr("{n} hole(s) have no direction across their intercept (no survey): their downhole thickness is used.", { n: points.noDir }) : ""}
          <MoreFold>{tr("{n} pierce point(s) on the section ({z} hole(s) assayed with no intercept, read as 0), each at its intercepts' length-weighted mid-point, projected on the vertical plane along {s}°.", { n: points.length, z: (zeros || []).length, s: Math.round(frame.strikeAz) })}
            {" "}{tr("Thickness: {k}; GT counts the sampled metres only.", { k: kindLabel[used] })}
            {spacing ? " " + tr("Pierce points typically {s} m apart on the section: blank cell = a quarter of that, blank search = 2.5 times it.", { s: Math.round(spacing) }) : ""}</MoreFold>
        </div>
      )}
      {msg && <div role="status" style={note}>{msg}</div>}
      {fig && (
        <>
          <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{fig.grid.maskM > 0 ? tr("{n} of {t} nodes estimated, within {m} m of a pierce point. Intervals: thickness {a} m, grade {b} {gu}, GT {c} {tu}.", { n: fig.grid.estimated.toLocaleString(), t: (fig.grid.nx * fig.grid.ny).toLocaleString(), m: Math.round(fig.grid.maskM), a: fig.levels[0][0] ?? "—", b: fig.levels[1][0] ?? "—", gu: shownGrade, c: fig.levels[2][0] ?? "—", tu: gtLabel }) : tr("{n} of {t} nodes estimated, inside the pierce points' outline. Intervals: thickness {a} m, grade {b} {gu}, GT {c} {tu}.", { n: fig.grid.estimated.toLocaleString(), t: (fig.grid.nx * fig.grid.ny).toLocaleString(), a: fig.levels[0][0] ?? "—", b: fig.levels[1][0] ?? "—", gu: shownGrade, c: fig.levels[2][0] ?? "—", tu: gtLabel })}{/* #3123 — the distance mask says its distance */}</div>
          <img src={fig.png} alt={tr("Grade × thickness long section: thickness, grade and GT")} style={{ width: "100%", border: "1px solid var(--color-border)", borderRadius: 6, background: "#fff" }} />
          {fig.grid.estimated > 0 && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" onClick={savePng} className="gs-btn gs-btn--sm">{tr("Export PNG")}</button>
              <button type="button" onClick={savePdf} className="gs-btn gs-btn--sm">{tr("Export PDF")}</button>
              <button type="button" onClick={toLayout} className="gs-btn gs-btn--sm">{tr("Add to Layout")}</button>
              <button type="button" onClick={saveCsv} className="gs-btn gs-btn--sm">{tr("Export the pierce points (CSV)")}</button>
            </div>
          )}
          <div style={note}><b>{tr("Not a resource estimate.")}</b>{/* #4090: the caveat in view, the method behind More */}<MoreFold>{fig.ok ? tr("Ordinary kriging of the pierce points' thickness and GT on the section, grade as GT over thickness; no declustering or classification. Between pierce points the numbers are the method's; the panels stop where the drilling does, and an assayed hole with no intercept counts as 0.") : tr("Inverse-distance interpolation of the pierce points' thickness and GT on the section, grade as GT over thickness; no declustering, variogram or classification. Between pierce points the numbers are the method's; the panels stop where the drilling does, and an assayed hole with no intercept counts as 0.")}</MoreFold>{/* #3122 */}</div>
        </>
      )}
    </>
  );
}
