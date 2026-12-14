// TASKS.csv #2288 (review #2174, WA gold; Matt's decision 2026-11-09) — Maps > Project CRS on a project with no CRS: keep the coordinates
// as a named local mine grid (#2180) and, optionally, tie that grid to a real CRS with 2-3 control points (local -> CRS, a least-squares
// similarity, lib/localGrid.js) or an origin, a rotation and a scale. The tie brings files that carry their own CRS into the grid.
import React, { useMemo, useState } from "react";
import CrsPicker from "./CrsPicker.jsx";
import { useStore } from "../lib/store.jsx";
import { tieFromControlPoints, tieFromOrigin, localToWorld, tieOf, singularTieOf } from "../lib/localGridTie.js"; // singularTieOf: #4633
import { pointTransform, crsName } from "../lib/reproject.js";
import { formatLonLat } from "../lib/projectCrs.js";
import { smallSel } from "../lib/sidebarStyles.js";
import { t as tr } from "../lib/i18n.js";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read

const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45 };
const row = { display: "flex", alignItems: "center", gap: 6, marginTop: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" };
const num = (v) => (v === "" || v == null ? NaN : Number(v));

export default function LocalGridPanel() {
  const { project, collars = [], setLocalGrid, setLocalGridTie, setLocalGridDatum } = useStore();
  const lg = project.localGrid || null, saved = tieOf(project);
  const bad = singularTieOf(project), stored = saved || bad; // TASKS.csv #4633 — a singular stored tie is not used, but its control points fill the form
  const [name, setName] = useState(lg?.name || "");
  const [epsg, setEpsgTie] = useState(stored?.epsg || null);
  const [mode, setMode] = useState(stored?.mode || "points");
  const [text, setText] = useState(stored?.controlText || "");
  const [o, setO] = useState(() => ({ lx: "", ly: "", wx: "", wy: "", rot: "0", scale: "1", ...(stored?.mode === "origin" && stored.origin ? { lx: String(stored.origin.lx), ly: String(stored.origin.ly), wx: String(stored.origin.wx), wy: String(stored.origin.wy), rot: String(stored.rotationDeg), scale: String(stored.scale) } : {}) }));
  const [msg, setMsg] = useState(null);
  const [rl, setRl] = useState(lg?.rlOffset != null ? String(lg.rlOffset) : ""), [north, setNorth] = useState(lg?.northDeg != null ? String(lg.northDeg) : ""); // #2691 / #2661
  const fit = useMemo(() => {
    if (!epsg) return null;
    try {
      return { tie: mode === "points" ? tieFromControlPoints(text, epsg) : tieFromOrigin({ lx: num(o.lx), ly: num(o.ly), wx: num(o.wx), wy: num(o.wy), rotationDeg: num(o.rot), scale: num(o.scale), epsg }) };
    } catch (e) { return { error: e.message }; }
  }, [epsg, mode, text, o]);
  // where the collars' centre lands through the tie: the check that the tie is the right one
  const landing = useMemo(() => {
    if (!fit?.tie || !collars.length) return null;
    const cs = collars.filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y));
    if (!cs.length) return null;
    const w = localToWorld(fit.tie, cs.reduce((s, c) => s + c.x, 0) / cs.length, cs.reduce((s, c) => s + c.y, 0) / cs.length);
    const t = pointTransform(fit.tie.epsg, 4326), ll = t ? t(w.x, w.y) : null;
    return ll && Number.isFinite(ll[0]) ? { lon: ll[0], lat: ll[1] } : null;
  }, [fit, collars]);

  if (!lg) {
    return (
      <div style={{ border: "1px solid var(--color-border)", borderRadius: 6, padding: "8px 10px", marginTop: 10 }}>
        <div style={note}>{tr("No CRS chosen. Keep a local mine grid as one: imports stop asking; tie it to a real CRS later.")}</div>
        <button className="gs-btn gs-btn--block" style={{ marginTop: 6, marginBottom: 0, justifyContent: "center" }} type="button" onClick={() => setLocalGrid("")}>{tr("Keep the coordinates as a local mine grid")}</button>
      </div>
    );
  }
  const save = () => {
    if (!fit?.tie) return;
    setLocalGridTie(fit.tie);
    setMsg(tr("Tied to {crs} (EPSG:{epsg}). Files with their own coordinate system are brought into the local grid through it on import.", { crs: crsName(fit.tie.epsg) || "", epsg: fit.tie.epsg }));
  };
  return (
    <div style={{ border: "1px solid var(--color-border)", borderRadius: 6, padding: "8px 10px", marginTop: 10 }}>
      <div style={{ fontWeight: 600, color: "var(--color-text)", fontSize: "var(--font-size-sm)" }}>{tr("Local mine grid")}</div>
      <label style={row}>{tr("Name")}<input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setLocalGrid(name)} placeholder={tr("e.g. Wallaby mine grid")} aria-label={tr("Local grid name")} style={{ ...smallSel, flex: 1, minWidth: 0 }} /></label>
      {/* TASKS.csv #2691 / #2661 — the grid's RL datum and, with no tie, its north */}
      <label style={row} title={tr("Grid RL = elevation + this offset (a +1000 mine datum: RL 1,250 is 250 m above sea level). Blank: RLs are elevations.")}>{tr("RL datum: grid RL = elevation +")}<NumberInput allowEmpty value={rl === "" ? null : rl} onChange={(v) => { const s = v == null ? "" : String(v); setRl(s); setLocalGridDatum({ rlOffset: s }); }} placeholder={tr("blank")} aria-label={tr("RL datum offset (m)")} style={{ ...smallSel, width: 80 }} />{tr("m")}</label>
      <label style={row} title={tr("For an untied grid: grid north's turn from true north, east positive. True-north surveys are converted with it.")}>{tr("Grid north is")}<NumberInput allowEmpty value={north === "" ? null : north} disabled={!!saved} onChange={(v) => { const s = v == null ? "" : String(v); setNorth(s); setLocalGridDatum({ northDeg: s }); }} placeholder={saved ? tr("from the tie") : tr("blank")} aria-label={tr("Grid north from true north (degrees, east positive)")} style={{ ...smallSel, width: 80 }} />{tr("° east of true north")}</label>
      {north !== "" && !(Math.abs(Number(north)) <= 180) && <div style={{ ...note, color: "var(--color-warn-text)" }}>{tr("Between -180 and 180°.")}</div>}
      {bad && <div role="alert" style={{ ...note, marginTop: 8, color: "var(--color-warn-text)" }}>{tr("The saved tie is not used: every point lands in one place.")}</div>}{/* #4633 */}
      <div style={{ ...note, marginTop: 8 }}>{saved
        ?tr("Tied to {crs} (EPSG:{epsg}): rotation {rot}°, scale {scale}{rms}.", { crs: crsName(saved.epsg) || "", epsg: saved.epsg, rot: saved.rotationDeg.toFixed(4), scale: saved.scale.toFixed(6), rms: saved.rmsM != null ? tr(", {rms} m RMS over {n} control points", { rms: saved.rmsM.toFixed(3), n: saved.n }) : "" })
        : bad ? null : tr("Not tied to a real CRS. A tie (optional) brings files with their own CRS into this grid; CRS exports need one.")}</div>
      <div style={{ marginTop: 6 }}><CrsPicker label={tr("Tie to")} value={epsg} onChange={setEpsgTie} height={140} hideMap /></div>
      <label style={row}>{tr("From")}<select value={mode} onChange={(e) => setMode(e.target.value)} style={{ ...smallSel, flex: 1 }} aria-label={tr("How the tie is given")}>
        <option value="points">{tr("2-3 control points (least squares)")}</option>
        <option value="origin">{tr("An origin, a rotation and a scale")}</option>
      </select></label>
      {mode === "points" ? (
        <>
          <div style={{ ...note, marginTop: 6 }}>{tr("One point per line: local easting, northing, then its easting and northing in the CRS above (a pin or hole surveyed in both).")}</div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} spellCheck={false} placeholder={"32000 808000 412345.6 6612345.6\n32500 808400 412810.2 6612770.9"} aria-label={tr("Control points")} style={{ ...smallSel, width: "100%", boxSizing: "border-box", marginTop: 4, fontFamily: "monospace" }} />
        </>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, marginTop: 6 }}>
          {[["lx", tr("Local E")], ["ly", tr("Local N")], ["wx", tr("CRS E")], ["wy", tr("CRS N")], ["rot", tr("Rotation (°, anticlockwise)")], ["scale", tr("Scale")]].map(([k, l]) => (
            <label key={k} style={{ ...note, display: "flex", flexDirection: "column" }}>{l}<NumberInput allowEmpty value={o[k] === "" || o[k] == null ? null : o[k]} onChange={(v) => setO((p) => ({ ...p, [k]: v == null ? "" : String(v) }))} style={smallSel} aria-label={l} /></label>
          ))}
        </div>
      )}
      {fit?.error && epsg && <div style={{ ...note, color: "var(--color-warn-text)", marginTop: 4 }}>{fit.error}</div>}
      {fit?.tie && (
        <div style={{ ...note, color: "var(--color-text-secondary)", marginTop: 6 }}>
          {tr("Rotation {rot}°, scale {scale}", { rot: fit.tie.rotationDeg.toFixed(4), scale: fit.tie.scale.toFixed(6) })}
          {fit.tie.rmsM != null && <>{" · "}{tr("{rms} m RMS; residuals {list} m", { rms: fit.tie.rmsM.toFixed(3), list: fit.tie.residuals.map((r) => r.toFixed(3)).join(", ") })}</>}
          {fit.tie.n === 2 && fit.tie.mode === "points" && <>{" · "}{tr("two points fit exactly: a third shows whether the tie is right")}</>}
          {Math.abs(fit.tie.scale - 1) > 0.01 && <span style={{ color: "var(--color-warn-text)" }}>{" · "}{tr("the scale is {pct}% off 1: a unit (feet?) or a wrong point", { pct: (Math.abs(fit.tie.scale - 1) * 100).toFixed(1) })}</span>}
          {landing && <div>{tr("The collars' centre would be at {at}.", { at: formatLonLat(landing) })}</div>}
        </div>
      )}
      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
        <button className="gs-btn" style={{ flex: 1 }} type="button" onClick={save} disabled={!fit?.tie}>{tr("Save the tie")}</button>
        {stored && <button className="gs-btn" type="button" onClick={() => { setLocalGridTie(null); setMsg(tr("The tie was removed: the grid stands on its own again.")); }}>{tr("Remove the tie")}</button>}
      </div>
      {msg && <div role="status" style={{ ...note, marginTop: 6 }}>{msg}</div>}
    </div>
  );
}
