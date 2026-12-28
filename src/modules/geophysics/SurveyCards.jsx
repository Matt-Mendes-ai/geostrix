// TASKS.csv #5947 — the loaded point surveys, a card each: name and figures, eye and ⋯ (rename, export, remove), its tools as chips that open in the card, and Fine-tune (method, units, what z
// means). One survey stands open; of several, the first, the others on their line (a radiometric file makes six). Out of GeophysicsModule.jsx.
import React, { Suspense, useState } from "react";
import { Eye, EyeOff } from "../../components/icons.js";
import { RightMark } from "../../components/foldMarks.jsx";
import { t as tr } from "../../lib/i18n.js";
import { retryLazy } from "../../lib/lazyRetry.js";
import { version as APP_VERSION } from "../../../package.json"; // TASKS.csv #529
import AdvancedFold from "../../components/AdvancedFold.jsx";
import FeetGridNote from "../../components/FeetGridNote.jsx"; // TASKS.csv #5352
import { MoreMenu } from "../../components/toolParts.jsx";
import { PickBox } from "../../components/tileParts.jsx";
import { SURVEY_METHODS, SURVEY_METHOD_GROUPS, surveyKey } from "../../lib/geophysSurveys.js";
import { unitsForMethod, Z_MEANINGS, aglToElevation, renameSurvey, eqsApplies, surveyExportRows } from "../../lib/geophysSurveyTools.js";
import { askConfirm } from "../../lib/confirmDialog.js";
import { requestModuleAction } from "../../lib/menuRequests.js";
import { rangeText } from "../../lib/layers.js";
import { terrainElevationAt } from "../../lib/inversion.js";
import { stampLines, withStamp, stampEpsg } from "../../lib/provenance.js";
import { toExportCsv } from "../../lib/tabular.js";
import { saveFile } from "../../lib/desktop.js";

const EqsGridBox = retryLazy(() => import("../../components/EqsGridBox.jsx")); // TASKS.csv #1985
const GravityReductionBox = retryLazy(() => import("../../components/GravityReductionBox.jsx")); // TASKS.csv #1985
const LineProfileBox = retryLazy(() => import("../../components/LineProfileBox.jsx")); // TASKS.csv #4252 — a flight line as value against distance

export default function SurveyCards({ g, folded = false }) { // folded: an import is being answered above
  const { paneSurveys, otherSurveys } = g;
  const [open, setOpen] = useState({}); // survey -> opened or folded by the user
  return <>
    {paneSurveys.map((sv, i) => <SurveyPoints key={sv.key} sv={sv} g={g} open={open[sv.key] ?? (!folded && i === 0)} onOpen={(on) => setOpen((o) => ({ ...o, [sv.key]: on }))} />)}
    {otherSurveys.length > 0 && <details className="cp-note"><summary style={{ cursor: "pointer" }}>{tr("Other surveys in the project ({n})", { n: otherSurveys.length })}</summary><div style={{ marginTop: 4 }}>{otherSurveys.map((sv) => sv.key).join(", ")}. {tr("Their method, rename and export are under Point survey.")}</div></details>}{/* #3814 */}
  </>;
}

function SurveyPoints({ sv, g, open, onOpen }) {
  const { rows, geophysSurveys, updateGeophysSurvey, setGeophysSurveys, setLayers, setXyzError, setError, goToModule, addRaster, defaultElevation, project, terrain, apparentMethods } = g;
  const [tool, setTool] = useState(null); // "eqs" | "profile" | "gravity": what is open in the card
  const [renaming, setRenaming] = useState(false); // TASKS.csv #3319 — rename on the card
  const key = sv.key, meta = geophysSurveys[key] || {}, noValue = !!meta.positionsOnly; // noValue: TASKS.csv #3511 — no method, units, equivalent sources or gravity reduction for a survey with no measured value
  const item = { justifyContent: "flex-start", width: "100%" }, count = sv.count.toLocaleString(), withZ = sv.withZ.toLocaleString();
  const lines = sv.lines ? (sv.ties ? tr(", {n} traverse and {m} tie lines", { n: sv.lines - sv.ties, m: sv.ties }) /* #4237 */ : ", " + tr("{n} line(s)", { n: sv.lines })) : "";
  const figures = meta.positionsOnly ? tr("{count} points{v}, {withZ} with elevation · positions only, no measured value", { count, v: lines, withZ }) /* TASKS.csv #3447 */
    : tr("{count} points{v}, {withZ} with elevation · values {v2}{v3}", { count, v: lines, withZ, v2: Number.isFinite(sv.min) ? tr("{a} to {b}", (([a, b]) => ({ a, b }))(rangeText(sv.min, sv.max, true))) /* #2402 — 57,392 to 57,571, not 5.739e+4 */ : "—", v3: meta.units ? ` ${meta.units}` : "" });
  // TASKS.csv #3319 — its points and its method / units / legend move to the new name
  const rename = (to) => {
    setRenaming(false);
    const name = String(to || "").trim();
    if (!name || name === key) return;
    if (g.surveyList.some((s) => s.key === name)) { setXyzError({ info: false, text: tr("A survey named \"{name}\" is already loaded: choose another name.", { name }) }); return; }
    const out = renameSurvey(rows, geophysSurveys, key, name);
    setLayers((l) => ({ ...l, geophys_pts: renameSurvey(l.geophys_pts, {}, key, name).rows }));
    setGeophysSurveys(out.surveys);
  };
  const remove = async () => {
    if (!(await askConfirm(tr("Remove the {count} points of \"{key}\"?", { count, key })))) return;
    setLayers((l) => ({ ...l, geophys_pts: (l.geophys_pts || []).filter((r) => surveyKey(r) !== key) }));
    setGeophysSurveys((m) => { const { [key]: _gone, ...rest } = m || {}; return rest; }); // TASKS.csv #3330 (2) — its Method, units and legend go with its last point: a later import under that name inherited them
    const about = (e) => (e && typeof e === "object" && String(e.text || "").includes(`"${key}"`) ? null : e);
    setXyzError(about); setError(about); // #3442 (3) — 'Imported … from "x"' goes with x
  };
  const eye = meta.hidden ? tr("Show survey \"{key}\" in the 3D view", { key }) : tr("Hide survey \"{key}\" in the 3D view", { key });
  const chip = (id, text) => <button data-btn-own="" type="button" className="gs-chip" aria-expanded={tool === id} aria-pressed={tool === id} onClick={() => setTool(tool === id ? null : id)}>{text}</button>;
  const eqs = eqsApplies(meta.method), gravity = ["grav", "grav_fa"].includes(meta.method) || (Number.isFinite(sv.min) && sv.min > 900000); // #1985: or values that look like absolute gravity
  return (
    <div className="tl-card" data-survey-points={key} data-open={open || undefined} style={open ? undefined : { gap: 3, paddingBlock: 6 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        {renaming
          ? <input autoFocus defaultValue={key} aria-label={tr("New name for \"{key}\"", { key })} style={{ flex: 1, minWidth: 0 }} onBlur={(e) => rename(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === "Enter") rename(e.currentTarget.value); if (e.key === "Escape") setRenaming(false); }} />
          : <button type="button" data-btn-own="" className="cp-head" style={{ flex: 1, minWidth: 0 }} aria-expanded={open} title={key} onClick={() => onOpen(!open)}><span><b>{key}</b></span><RightMark /></button>}
        {/* TASKS.csv #3325 — show / hide this survey in the 3D view and its legend (two clouds on the same points shared one mass) */}
        <button data-btn-own="" type="button" className="gs-card-icon" aria-pressed={!meta.hidden} aria-label={eye} title={eye} onClick={() => updateGeophysSurvey(key, { hidden: !meta.hidden })}>{meta.hidden ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}</button>
        <MoreMenu down title={tr("Options")} data-points-more="">
          <button className="gs-btn" type="button" style={item} aria-label={tr("Rename survey \"{key}\"", { key })} onClick={(e) => { e.currentTarget.closest("details").open = false; setRenaming(true); }}>{tr("Rename…")}</button>
          <button className="gs-btn" type="button" style={item} aria-label={tr("Export the points of \"{key}\" (CSV)", { key })} onClick={(e) => { e.currentTarget.closest("details").open = false; exportSurvey(key, g); }}>{tr("Export CSV…")}</button>{/* #1094 */}
          <button className="gs-btn" type="button" style={item} aria-label={tr("Remove survey \"{key}\"", { key })} onClick={(e) => { e.currentTarget.closest("details").open = false; remove(); }}>{tr("Remove…")}</button>
        </MoreMenu>
      </div>
      <div style={{ fontSize: "var(--font-size-sm)", lineHeight: 1.35, color: "var(--color-text-secondary)" }}>{figures}</div>
      {open && <>
        <FeetGridNote of={meta} project={project} />{/* #5352 */}
        {/* TASKS.csv #4135 — on the card, not behind its Fine-tune fold: a gravity or magnetic survey's next steps */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {/* TASKS.csv #1152 — interpretation lines over this survey, drawn in the 3D view */}
          <button data-btn-own="" type="button" className="gs-chip" onClick={() => { goToModule("viewer"); requestModuleAction("interpret-lines", { survey: key }); }} title={tr("Draw faults, contacts and lineaments over this survey in the 3D view; they become a map layer")}>{tr("Draw interpretation lines…")}</button>
          {!noValue && (eqs === "ok" || eqs === "assume") /* derived points at depth (Euler, Niblett-Bostick, lidar, FDEM models): no button, as before */ && chip("eqs", tr("Grid with equivalent sources…"))}
          {!noValue && sv.lines > 0 && chip("profile", tr("Profile of a line…")) /* TASKS.csv #4252 */}
          {!noValue && gravity && chip("gravity", tr("Gravity reductions…")) /* TASKS.csv #1985 */}
        </div>
        {!noValue && tool && <Suspense fallback={null}>
          {tool === "eqs" && <EqsGridBox survey={key} rows={rows} units={meta.units || ""} method={meta.method || null} /* #2639 */ addRaster={addRaster} rasters={g.rasters} /* #5963 */ defaultElevation={defaultElevation} />}
          {tool === "profile" && <LineProfileBox survey={key} rows={rows} units={meta.units || ""} />}
          {tool === "gravity" && <GravityReductionBox survey={key} method={meta.method || null} /* #2841 */ units={meta.units || ""} rows={rows} zMeaning={meta.zMeaning || null} /* #4932 */ epsg={project?.epsg} terrain={terrain} setLayers={setLayers} updateGeophysSurvey={updateGeophysSurvey} />}
        </Suspense>}
        <AdvancedFold summary={!noValue && !meta.method ? tr("Fine-tune: method not set…") : tr("Fine-tune…")} note={[meta.method && tr(SURVEY_METHODS[meta.method]?.label || meta.method), meta.units].filter(Boolean).join(" · ")} data-fine-tune="survey" style={{ marginBottom: 0 }}>{/* TASKS.csv #4102 */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {!noValue && <>
              <PickBox label={tr("Method")} name={tr("Method of \"{key}\"", { key })} value={meta.method || ""} short={meta.method ? tr(SURVEY_METHODS[meta.method]?.label || meta.method) : tr("Method…")}
                onChange={(v) => updateGeophysSurvey(key, { method: v, unitsGuessed: false /* #3739 — the geologist chose */, ...unitsForMethod(meta, v) })}>
                <option value="">{tr("Method…")}</option>
                {Object.entries(SURVEY_METHOD_GROUPS).map(([group, name]) => <optgroup key={group} label={tr(name)}>{Object.entries(SURVEY_METHODS).filter(([, m]) => m.group === group).map(([k, m]) => <option key={k} value={k}>{tr(m.label)}</option>)}</optgroup>)}{/* #1151 */}
              </PickBox>
              <label className="tl-field" title={meta.unitsGuessed ? tr("Assumed from the column name: the file states no unit. Check it, or type the right one.") : undefined}><span>{tr("Units")}{meta.unitsGuessed && <em> {tr("assumed")}</em>}</span>
                <div className="tl-box" style={{ border: meta.unitsGuessed ? "1px dashed var(--color-border)" : "1px solid var(--color-border)" /* #4965: one shorthand either way */ }}><input value={meta.units || ""} placeholder={tr("units")} aria-label={tr("Units of \"{key}\"", { key })} onChange={(e) => updateGeophysSurvey(key, { units: e.target.value, unitsGuessed: false })} /></div></label>
            </>}
            {apparentMethods.has(meta.method) && <div className="cp-note">{meta.depthOf === "signal" ? tr("Apparent values at the depth each reading senses (half of its signal comes from above, in uniform ground), not rock properties there: compare them with an inversion, not with the core.") : tr("Apparent values at plotting points (pseudo-depths), not rock properties at those elevations: compare them with an inversion, not with the core.")}</div>}{/* TASKS.csv #3808 */}
            <PickBox label="Z" name={tr("What z means in \"{key}\"", { key })} value={meta.zMeaning || (sv.withZ ? "elevation" : "none")} onChange={(v) => updateGeophysSurvey(key, { zMeaning: v })} options={Object.entries(Z_MEANINGS).map(([k, label]) => [k, tr(label)])} />{/* #1974 */}
            {/* TASKS.csv #3321 — not for a survey that is not a potential field (IP, resistivity, EM, radiometrics ...): said in one line */}
            {!noValue && eqs === "no" && <div className="cp-note">{tr("Equivalent sources: for magnetic and gravity surveys only (a field measured on or above the ground); this survey is {label}.", { label: tr(SURVEY_METHODS[meta.method]?.label || meta.method) })}</div>}
            {meta.zMeaning === "agl" && <>
              <button className="gs-btn gs-btn--block" style={{ marginBottom: 0 }} type="button" disabled={!terrain} onClick={() => convertAgl(key, g)}
                title={terrain ? tr("elevation = terrain + the height in z (the heights are kept, so this can be redone after loading a better terrain)") : tr("Load a terrain first")}>
                {sv.withAgl ? tr("Recompute elevations from the terrain") : tr("Convert heights to elevations (terrain + height)")}
              </button>
              {!terrain && <div className="cp-note">{tr("Needs a terrain: load or build one under Maps > Terrain (a DEM, a fetch, or the project's own collars).")}</div> /* TASKS.csv #2244 — the disabled button said why only on hover */}
            </>}
          </div>
        </AdvancedFold>
      </>}
    </div>
  );
}

// TASKS.csv #1094 — one survey's points as CSV (x, y, z, the value as "<method>_<unit>", line / fiducial / label), stamped
function exportSurvey(key, { geophysSurveys, rows, project }) {
  const meta = geophysSurveys[key] || {}, pts = rows.filter((r) => surveyKey(r) === key);
  const { rows: out, valueName } = surveyExportRows(pts, meta);
  const stamp = stampLines({ tool: "Geophysics survey points", version: APP_VERSION, epsg: stampEpsg(project) /* #2195 */, params: [
    `Survey: ${key} | ${pts.length} point(s) | method: ${meta.method ? SURVEY_METHODS[meta.method]?.label || meta.method : "not set"} | units: ${meta.units || "not set"}${meta.unitsGuessed ? " (assumed from the column name; the file states none)" : ""}`,
    `${valueName ? `${valueName}: the value as stored in GeoStrix (after any diurnal correction or levelling applied at import)` : "no value column: positions only"} | z: ${Z_MEANINGS[meta.zMeaning] || "as imported"}${pts.some((r) => Number.isFinite(r.zAgl)) ? " | height_agl: the radar-altimeter height the elevation was computed from" : ""}`,
  ] });
  saveFile({ suggestedName: `${String(key).replace(/\.[^.]+$/, "").replace(/[^a-z0-9_-]+/gi, "_")}_points.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: withStamp(toExportCsv(out), stamp) });
}

// #451 — radar-altimeter heights -> elevations on the loaded terrain
function convertAgl(key, { terrain, rows, setLayers, setError }) {
  if (!terrain) return;
  const { rows: out, done, outside } = aglToElevation(rows, key, (x, y) => terrainElevationAt(terrain, x, y));
  setLayers((l) => ({ ...l, geophys_pts: out }));
  setError({ info: true, text: tr("\"{key}\": {done} point(s) now at terrain + their height above ground{v}. The original heights are kept on each point.", { key, done: done.toLocaleString(), v: outside ? tr("; {outside} outside the terrain have no elevation (not drawn)", { outside }) : "" }) });
}
