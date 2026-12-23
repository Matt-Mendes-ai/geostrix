// TASKS.csv #1985 — gravity reductions of a point survey in the Python engine (python-sidecar/app/geophys/pfields.py "gravred"):
// observed gravity less the normal gravity at each station (Boule, WGS84, closed form at the station's height) is the free-air
// anomaly; less the Bouguer plate (2 pi G rho h) or less the gravity of the loaded terrain (Harmonica's prism layer: every terrain
// node a prism from sea level to the ground) it is the Bouguer anomaly. The results are new point surveys beside the readings.
import React, { useMemo, useRef, useState } from "react";
import { runPfieldsJob } from "../lib/desktopJobs.js"; // TASKS.csv #4712: out of desktop.js
import { getProj4Def, reprojectXY } from "../lib/reproject.js";
import { terrainGrid, looksAbsoluteGravity, alreadyBouguer, grs67FreeAir, stationList, gravityStations, gravityUnitScale, conventionSuffix } from "../lib/gravityReduction.js"; // grs67FreeAir: #2867; stationList: #4648; gravityStations: #4932; gravityUnitScale: #4933
import { surveyKey } from "../lib/geophysSurveys.js";
import { replaceSurveyPoints } from "../lib/geophysSurveyTools.js"; // TASKS.csv #3590
import { t as tr } from "../lib/i18n.js";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 G4 — '0,05' and '0.05' both read
import MoreFold from "./MoreFold.jsx"; // TASKS.csv #4089 — the standing notes behind More
import ShortNote from "./ShortNote.jsx"; // TASKS.csv #4089 — a run's long note as its first sentence
import { useStartProjectJob } from "../lib/store.jsx"; // TASKS.csv #3953 — the stable starter only (no re-render on store writes)
import { landed, noJob } from "../lib/projectJobs.js"; // TASKS.csv #3953 — the surveys land only in the project they were made for
import { MetresNote } from "./MetresOnly.jsx";
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340

const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45, marginTop: 4 };
const lbl = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, fontSize: "var(--font-size-sm)", marginTop: 5 };

// zMeaning (#4932): the survey's z meaning ("elevation" | "agl" | "none" | null): a height above ground is no elevation until converted
// units (#4933): the survey's units; its values are scaled to mGal (µGal / 1,000) before they are classified and reduced, unknown units refused
export default function GravityReductionBox({ survey, rows, epsg, terrain, setLayers, updateGeophysSurvey, numInput, method = null, zMeaning = null, units = "" }) {
  const startProjectJob = useStartProjectJob(); // TASKS.csv #3953
  const pts = useMemo(() => rows.filter((r) => surveyKey(r) === survey && Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.value)), [rows, survey]);
  const withZ = useMemo(() => gravityStations(pts, zMeaning), [pts, zMeaning]); // #4932 — the survey's z meaning, not every finite z
  const scale = gravityUnitScale(units); // #4933 — to mGal; null: not gravity's units
  const mg = (r) => r.value * (scale ?? 1);
  const median = useMemo(() => { const v = pts.map(mg).sort((a, b) => a - b); return v[v.length >> 1]; }, [pts, scale]); // mg reads scale
  const looksAbsolute = looksAbsoluteGravity(median);
  const [input, setInput] = useState(looksAbsolute ? "observed" : "freeair");
  const [correction, setCorrection] = useState(terrain ? "topo" : "plate");
  const [density, setDensity] = useState("2670");
  // TASKS.csv #5489 — heights below 0. Asked only when something is below 0; terrain below 0 is chosen by hand. A station below 0 is on
  // dry land, on the sea floor or a ship's (its height the water depth); terrain alone is dry land or water
  const [below, setBelow] = useState("");
  const terrainBelow = useMemo(() => !!terrain && Array.prototype.some.call(terrain.elevations || [], (v) => v < 0), [terrain]);
  const stationBelow = withZ.some((r) => r.z < 0);
  const askBelow = correction === "none" ? input === "observed" && stationBelow /* a ship's normal gravity is at 0 */ : stationBelow || (correction === "topo" && terrainBelow);
  const belowChoices = stationBelow ? [["dry", tr("Dry land")], ["floor", tr("Sea floor")], ["ship", tr("Ship (depth listed)")]] : [["dry", tr("Dry land")], ["water", tr("Water")]];
  const belowSea = belowChoices.some(([v]) => v === below) ? below : correction === "topo" && terrainBelow ? "" : "dry";
  const [normal, setNormal] = useState("wgs84"); // TASKS.csv #2867 — or "grs67" (the Canadian gravity database's convention)
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);
  const [anyway, setAnyway] = useState(false); // #2841
  const abort = useRef(null);
  // TASKS.csv #2841 — labelled a Bouguer anomaly: a Bouguer correction on it would take the plate off twice, so Reduce waits for a choice
  const twice = alreadyBouguer(method, median) && input === "freeair" && correction !== "none";
  const run = async () => {
    setMsg(null);
    if (twice && !anyway) return;
    if (correction === "topo" && metresBlock()) { setMsg({ ok: false, text: metresBlock() }); return; } // TASKS.csv #5340: distances to the terrain are across and up
    if (scale == null) { setMsg({ ok: false, text: tr("Unknown units \"{u}\": set mGal or µGal.", { u: units }) }); return; } // #4933
    if (!withZ.length) { setMsg({ ok: false, text: tr("No elevations: each station needs a height.") }); return; }
    if (input === "observed" && !(await getProj4Def(epsg)) ) { setMsg({ ok: false, text: tr("The project's coordinate system (EPSG:{code}) is not one GeoStrix can convert to latitude, which the normal gravity needs.", { code: epsg }) }); return; }
    if (correction === "topo" && !terrain) { setMsg({ ok: false, text: tr("A topographic correction needs a terrain (Maps > Terrain).") }); return; }
    const ll = withZ.map((r) => (input === "observed" ? reprojectXY(r.x, r.y, epsg, 4326) : { x: 0, y: 0 }));
    const grs = input === "observed" && normal === "grs67"; // #2867 — the free-air anomaly here; the engine then reduces it
    const req = {
      op: "gravred", input: grs ? "freeair" : input, correction, density: Number(density) || 2670, ...(askBelow ? { belowSea } : {}),
      lon: ll.map((q) => q?.x ?? 0), lat: ll.map((q) => q?.y ?? 0), height: withZ.map((r) => r.z), g: grs ? withZ.map((r, i) => grs67FreeAir(mg(r), ll[i]?.y ?? 0, askBelow && belowSea === "ship" ? Math.max(0, r.z) : r.z)) : withZ.map(mg /* #4933 — in mGal */),
      ...(correction === "topo" ? { terrain: terrainGrid(terrain), easting: withZ.map((r) => r.x), northing: withZ.map((r) => r.y) } : {}),
    };
    abort.current = new AbortController();
    const ac = abort.current, job = startProjectJob ? startProjectJob({ label: tr("Gravity reductions"), cancel: () => ac.abort() }) : noJob(tr("Gravity reductions")); // TASKS.csv #3953 — closing its project stops the engine
    setBusy(tr("Starting the Python engine…"));
    const t0 = Date.now();
    const res = await runPfieldsJob(req, { signal: abort.current.signal, onProgress: (p) => setBusy(p.message || tr("Working…")) });
    setBusy(null);
    if (!(await landed(job))) return; // TASKS.csv #3953 — into the project it started in
    job.end();
    if (!res.ok) { setMsg({ ok: !!res.cancelled, text: res.cancelled ? tr("Cancelled.") : tr("The gravity reduction failed: {message}", { message: res.error }) }); return; }
    const d = res.data, dens = Number(density) || 2670;
    const out = [];
    // #4940 — a GRS67 run's surveys are named apart from a WGS84 run's, and each records where it came from
    const conv = conventionSuffix({ input, normal });
    const faName = `${survey} — ${tr("free-air anomaly")}${conv}`;
    const bName = (correction === "topo" ? `${survey} — ${tr("Bouguer anomaly (ρ {d}, terrain)", { d: dens })}` : `${survey} — ${tr("Bouguer anomaly (ρ {d}, plate)", { d: dens })}`) + conv;
    const from = { source: survey, ...(input === "observed" ? { normalGravity: grs ? "grs67" : "wgs84" } : {}), ...(askBelow ? { belowSea } : {}) };
    // #4648 — a station off the terrain has no Bouguer value (null): it is left out of that survey
    const mk = (vals, name) => withZ.flatMap((r, i) => (vals[i] == null ? [] : [{ x: r.x, y: r.y, z: r.z, value: +Number(vals[i]).toFixed(3), _src: name, ...(r.line != null ? { line: r.line } : {}) }]));
    if (input === "observed") out.push(...mk(d.freeAir, faName));
    if (d.bouguer) out.push(...mk(d.bouguer, bName));
    if (!out.length) { setMsg({ ok: false, text: tr("Nothing to add: free-air readings and no Bouguer correction.") }); return; }
    setLayers((l) => ({ ...l, geophys_pts: replaceSurveyPoints(l.geophys_pts, out).rows }));
    if (input === "observed") updateGeophysSurvey(faName, { method: "grav_fa", units: "mGal", ...from });
    if (d.bouguer) updateGeophysSurvey(bName, { method: "grav", units: "mGal", ...from });
    const stat = (a) => { const s = a.slice().sort((x, y) => x - y); return `${s[Math.floor(0.02 * (s.length - 1))].toFixed(1)} … ${s[Math.floor(0.98 * (s.length - 1))].toFixed(1)}`; };
    // #4648 — what the terrain could not give, shown outside the folded note
    const named = (ix) => stationList(withZ, ix, (r) => pts.indexOf(r) + 1);
    const warn = [
      d.offTerrain?.length ? tr("No terrain, no Bouguer: {names}.", { names: named(d.offTerrain) }) : "",
      d.gapNodes ? tr("{n} terrain gap node(s) filled.", { n: d.gapNodes.toLocaleString() }) : "",
      d.gapStations?.length ? tr("Fill adds over 0.1 mGal at: {names}.", { names: named(d.gapStations) }) : "",
    ].filter(Boolean).join(" ");
    const reduced = input === "observed" ? withZ.length : d.bouguer.filter((v) => v != null).length; // #4648 — off-terrain stations gained nothing
    setMsg({ ok: true, warn, text: [
      tr("{n} station(s) reduced in {s} s.", { n: reduced.toLocaleString(),s: Math.round((Date.now() - t0) / 1000) }),
      input === "observed" ? (grs ? tr("Free-air anomaly (observed less GRS67 normal gravity, plus 0.3086 mGal/m × the station's height): {r} mGal (2-98 %), the survey \"{name}\".", { r: stat(d.freeAir), name: faName })
        : tr("Free-air anomaly (observed less WGS84 normal gravity at each station's height): {r} mGal (2-98 %), the survey \"{name}\".", { r: stat(d.freeAir), name: faName })) : "",
      d.bouguer ? tr("Bouguer anomaly, density {d} kg/m³, {how}: {r} mGal (2-98 %), the survey \"{name}\".", { d: dens, how: correction === "topo" ? tr("less the gravity of the terrain's prisms") : tr("less the Bouguer plate"), r: stat(d.bouguer.filter((v) => v != null)), name: bName }) : "",
      askBelow ? `${tr("Below sea level")}: ${belowChoices.find(([v]) => v === belowSea)?.[1]}.` : "",
      correction === "topo" && Number.isFinite(d.nearestEdgeM) ? tr("Terrain reaches {near} km past the nearest station ({med} km for half); widen it if close.", { near: (d.nearestEdgeM / 1000).toFixed(1), med: (d.medianEdgeM / 1000).toFixed(1) }) : "",
      pts.length > withZ.length ? tr("{n} reading(s) with no elevation were left out.", { n: (pts.length - withZ.length).toLocaleString() }) : "",
      tr("Ellipsoid heights give the disturbance."),
    ].filter(Boolean).join(" ") });
  };
  return (
    <div style={{ border: "1px solid var(--color-border)", borderRadius: 6, padding: 7, marginTop: 6 }} aria-label={tr("Gravity reductions")}>
      <label style={lbl}>{tr("The readings are")}
        <select value={input} onChange={(e) => setInput(e.target.value)} style={{ ...numInput, width: "auto" }} aria-label={tr("The readings are")}>
          <option value="observed">{tr("observed gravity (absolute, mGal)")}</option>
          <option value="freeair">{tr("a free-air anomaly (mGal)")}</option>
        </select></label>
      {input === "observed" && <label style={lbl}>{tr("Normal gravity")}
        <select value={normal} onChange={(e) => setNormal(e.target.value)} style={{ ...numInput, width: "auto" }} aria-label={tr("Normal gravity")}>
          <option value="wgs84">{tr("WGS84, at each station's height")}</option>
          <option value="grs67">{tr("GRS67 and 0.3086 mGal/m (Canadian gravity database)")}</option>
        </select></label>}
      {input === "observed" && <MoreFold style={{ ...note, marginBottom: 0 }}>{tr("Match a public survey's convention before comparing or merging: the Geological Survey of Canada uses GRS67 and 0.3086 mGal/m, 0.8-0.9 mGal above WGS84.")}</MoreFold>}{/* #4089 */}
      {input === "observed" && !looksAbsolute && <div style={{ ...note, color: "var(--color-warn-text)" }}>{tr("These values (median {m}) do not look like absolute gravity, which is about 978,000-983,000 mGal.", { m: Math.round(median).toLocaleString() })}</div>}
      <label style={lbl}>{tr("Bouguer correction")}
        <select value={correction} onChange={(e) => setCorrection(e.target.value)} style={{ ...numInput, width: "auto" }} aria-label={tr("Bouguer correction")}>
          <option value="none">{tr("none (free air only)")}</option>
          <option value="plate">{tr("Bouguer plate")}</option>
          <option value="topo" disabled={!terrain}>{tr("the terrain's prisms (complete)")}</option>
        </select></label>
      {correction !== "none" && <label style={lbl}>{tr("Density (kg/m³)")}<NumberInput allowEmpty min={1000} max={4000} step={10} value={density} onChange={(v) => setDensity((v == null ? "" : String(v)))} style={{ ...numInput, width: 70 }} aria-label={tr("Density (kg/m³)")} /></label>}
      {correction !== "none" && <MoreFold style={{ ...note, marginBottom: 0 }}>{tr("2,670 kg/m³ is the conventional crustal density; use the rocks' own where known.")}</MoreFold>}{/* #4089 */}
      {askBelow && <label style={lbl}>{tr("Below sea level")}
        <select value={belowSea} onChange={(e) => setBelow(e.target.value)} style={{ ...numInput, width: "auto" }} aria-label={tr("Below sea level")}>
          {!belowSea && <option value="">{tr("Choose…")}</option>}
          {belowChoices.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select></label>}
      {twice && <div style={{ ...note, color: "var(--color-warn-text)" }}>{tr("Labelled a Bouguer anomaly: a Bouguer correction would remove the plate twice. If it is free-air, change the survey's method above, or tick below.")}</div>}
      {twice && <label style={{ ...lbl, justifyContent: "flex-start" }}><input type="checkbox" checked={anyway} onChange={(e) => setAnyway(e.target.checked)} />{tr("These readings are a free-air anomaly: reduce them")}</label>}
      {correction === "topo" && metresBlock() && <MetresNote />}
      {!busy ? <button className="gs-btn gs-btn--block" style={{ marginTop: 6, marginBottom: 0 }} type="button" onClick={run} disabled={(twice && !anyway) || (askBelow && !belowSea) || (correction === "topo" && !!metresBlock())}>{tr("Reduce")}</button>
        : <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 6 }}><span style={{ ...note, marginTop: 0, flex: 1 }}>{busy}</span><button className="gs-btn" type="button" onClick={() => abort.current?.abort()}>{tr("Cancel")}</button></div>}
      {msg && (msg.ok ? <ShortNote text={msg.text} style={{ ...note, color: "var(--color-text-secondary)" }} /> /* #4089 — a run's long note: its first sentence */
        : <div role="status" style={{ ...note, color: "var(--color-danger-text)" }}>{msg.text}</div>)}
      {msg?.warn && <div role="status" style={{ ...note, color: "var(--color-warn-text)" }}>{msg.warn}</div>}
    </div>
  );
}
