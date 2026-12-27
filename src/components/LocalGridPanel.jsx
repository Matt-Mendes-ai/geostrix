// TASKS.csv #2288 (review #2174, WA gold; Matt's decision 2026-11-09) — Maps > Project CRS on a project with no CRS: keep the coordinates
// as a named local mine grid (#2180) and, optionally, tie that grid to a real CRS with 2-3 control points (local -> CRS, a least-squares
// similarity, lib/localGrid.js) or an origin, a rotation and a scale. The tie brings files that carry their own CRS into the grid.
import React, { useMemo, useState } from "react";
import CrsPicker from "./CrsPicker.jsx";
import { useStore } from "../lib/store.jsx";
import { tieFromControlPoints, tieFromOrigin, localToWorld, tieOf, singularTieOf } from "../lib/localGridTie.js"; // singularTieOf: #4633
import { pointTransform, crsName } from "../lib/reproject.js";
import { formatLonLat } from "../lib/projectCrs.js";
import { t as tr } from "../lib/i18n.js";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
import { PictureChoice, UnitBox } from "./tileParts.jsx"; // TASKS.csv #5779 (group 11), style A
import { amber, line, LinkMark, NameBox, OriginPicture, PointsBox, PointsPicture, TieFigures, TieLine, UnlinkMark } from "./MineGridParts.jsx";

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
  const [edit, setEdit] = useState(false), [picking, setPicking] = useState(!stored?.epsg); // a saved tie is folded behind its pencil; the CRS list is open until one is chosen
  const folded = !!saved && !edit;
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

  const stack = { display: "flex", flexDirection: "column", gap: 10, marginBottom: 10 };
  if (!lg) {
    return (
      <div data-tiles="" style={stack}><div className="tl-card">
        <div style={line}>{tr("No CRS chosen: a local mine grid. Imports stop asking; tie it to a CRS later.")}</div>
        <button className="gs-btn gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }} type="button" onClick={() => setLocalGrid("")}>{tr("Keep the coordinates as a local mine grid")}</button>
      </div></div>
    );
  }
  const save = () => {
    if (!fit?.tie) return;
    setLocalGridTie(fit.tie); setEdit(false); setPicking(false);
    setMsg(tr("Tied to {crs} (EPSG:{epsg}). Files with their own CRS come into the local grid through it.", { crs: crsName(fit.tie.epsg) || "", epsg: fit.tie.epsg }));
  };
  const pencil = () => { if (folded) return setEdit(true); if (picking) setEdit(false); setPicking(!picking); }; // a saved tie: its points, then the CRS list, then folded again
  const shown = folded ? saved : fit?.tie;
  return (
    <div data-tiles="" data-local-grid="" style={stack}>
      <div className="tl-card">
        <NameBox label={tr("Local grid's name")} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim() !== (lg?.name || "")) setLocalGrid(name); }} placeholder={tr("e.g. Wallaby mine grid")} />
        {/* TASKS.csv #2691 / #2661 — the grid's RL datum and, with no tie, its north */}
        <div className="tl-two">
          <UnitBox label={tr("RL datum (m)")} title={tr("Grid RL = elevation + this offset (a +1000 mine datum: RL 1,250 is 250 m above sea level). Blank: RLs are elevations.")}
            value={rl === "" ? null : rl} onChange={(v) => { const s = v == null ? "" : String(v); setRl(s); setLocalGridDatum({ rlOffset: s }); }} placeholder={tr("blank")} />
          <UnitBox label={tr("North, east of true (°)")} title={tr("For an untied grid: grid north's turn from true north, east positive. True-north surveys are converted with it.")}
            value={north === "" ? null : north} disabled={!!saved} onChange={(v) => { const s = v == null ? "" : String(v); setNorth(s); setLocalGridDatum({ northDeg: s }); }} placeholder={saved ? tr("from the tie") : tr("blank")} />
        </div>
        {north !== "" && !(Math.abs(Number(north)) <= 180) && <div style={amber}>{tr("Between -180 and 180°.")}</div>}
      </div>
      {bad && <div role="alert" style={amber}>{tr("Tie ignored: points coincide.")}</div>}{/* #4633 */}
      <div className="tl-card">
        {epsg && !picking && <TieLine name={crsName(epsg) || `EPSG:${epsg}`} code={epsg} end={folded && (saved.mode === "points" ? tr("{n} points", { n: saved.n }) : tr("Origin and angle"))} open={!folded} onEdit={pencil} />}
        {(!epsg || picking) && <CrsPicker label={tr("Tie to")} value={epsg} onChange={(v) => { setEpsgTie(v); setPicking(false); }} height={140} hideMap />}
        {!folded && <>
          <PictureChoice label={tr("Tie from")} value={mode} onChange={setMode} options={[
            ["points", tr("2-3 points"), tr("2-3 control points (least squares)"), <PointsPicture key="p" />], ["origin", tr("Origin and angle"), tr("An origin, a rotation and a scale"), <OriginPicture key="o" />]]} />
          {mode === "points"
            ? <PointsBox label={tr("A line each: local E, N, then CRS E, N")} name={tr("Control points")} value={text} onChange={setText} placeholder={"32000 808000 412345.6 6612345.6\n32500 808400 412810.2 6612770.9"} />
            : <div className="tl-two">
              {[["lx", tr("Local E")], ["ly", tr("Local N")], ["wx", tr("CRS E")], ["wy", tr("CRS N")], ["rot", tr("Rotation (°, anticlockwise)")], ["scale", tr("Scale")]].map(([k, l]) => (
                <label key={k} className="tl-field"><span>{l}</span><div className="tl-box" dir="ltr"><NumberInput allowEmpty value={o[k] === "" || o[k] == null ? null : o[k]} onChange={(v) => setO((p) => ({ ...p, [k]: v == null ? "" : String(v) }))} aria-label={l} /></div></label>
              ))}
            </div>}
          {fit?.error && epsg && <div style={amber}>{fit.error}</div>}
        </>}
        {shown && <TieFigures tie={shown} />}
        {landing && !folded && <div style={line}>{tr("The collars' centre would be at {at}.", { at: formatLonLat(landing) })}</div>}
        {stored && <button className="gs-btn gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }} type="button" onClick={() => { setLocalGridTie(null); setEdit(false); setMsg(tr("The tie was removed: the grid stands on its own again.")); }}><UnlinkMark />{tr("Remove the tie")}</button>}
        {msg && <div role="status" style={line}>{msg}</div>}
      </div>
      {!folded && <button className="gs-btn gs-btn--primary gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }} type="button" onClick={save} disabled={!fit?.tie}><LinkMark />{tr("Save the tie")}</button>}
    </div>
  );
}
