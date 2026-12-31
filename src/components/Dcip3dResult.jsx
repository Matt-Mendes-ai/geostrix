// TASKS.csv #5984 (Matt's yes to the drawings, 2026-12-28) — the project's 3D DC / IP results in the main area, as the 2D lines have theirs: the live 3D view with the colour range under it,
// a plan and a section, and the readings the model fits poorly. The same for a run just made and for a model of a project opened again: everything comes from the models themselves
// (lib/dcip3dReadings.js). A model made before its readings were kept has no Data fit, and says so.
import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useStore } from "../lib/store.jsx";
import { useKeptPane, scopeOf } from "../lib/keptState.js";
import { savedRuns, readingsOf, rolesOf } from "../lib/dcip3dReadings.js";
import { showOnly, lookAt } from "../lib/dcip3dShow.js";
import { t as tr } from "../lib/i18n.js";
import { Segmented } from "./toolParts.jsx";
import { RowPick } from "./tileParts.jsx";
import { ElectrodeKey } from "./Dcip3dDraw.jsx";
import Dcip3dRange from "./Dcip3dRange.jsx";
import Dcip3dSlices from "./Dcip3dSlices.jsx";
import Dcip3dDataFit, { saveReadings } from "./Dcip3dDataFit.jsx";
import { runName, RESULT, propertyName } from "./Dcip3dCard.jsx";
import Dcip3dLineTest, { saveLineTest, testName } from "./Dcip3dLineTest.jsx"; // TASKS.csv #6112
import { hasLineTest, lineTestOf } from "../lib/dcip3dLineTest.js";

// tool: the 3D tool open beside it: its last result is the one shown until another is picked
export default function Dcip3dResult({ slot, tool }) {
  const { voxelModels, updateVoxelModel, getProjectToken, project } = useStore();
  const [at, setAt] = useKeptPane(scopeOf(getProjectToken()), RESULT, {});
  const runs = useMemo(() => savedRuns(voxelModels), [voxelModels]);
  const seen = (r) => ["dc", "ip"].filter((k) => r[k] && r[k].visible !== false), last = (list) => list.filter((r) => seen(r).length).at(-1) || list.at(-1); // the last one that is on in the 3D view
  const run = runs.find((r) => r.key === at.key) || last(runs.filter((r) => r.tool === tool)) || last(runs) || null, on = run ? seen(run) : [];
  const picked = run?.[at.field] ? at.field : on[0] || (run?.dc ? "dc" : "ip"), tab = (at.tab === "fit" && !readingsOf(run?.[picked])) || (at.tab === "test" && !(hasLineTest(run) && readingsOf(run.ip))) ? "3d" : at.tab || "3d";
  const field = tab === "3d" && on.length === 1 ? on[0] : picked; // over the scene: the one the scene shows
  const model = run?.[field] || null, data = readingsOf(model), any = data || readingsOf(run?.dc) || readingsOf(run?.ip), place = slot ? (tab === "3d" ? "3d" : "plots") : null;
  useLayoutEffect(() => { if (!slot || !run) return undefined; slot.dataset.view = place; return () => { delete slot.dataset.view; }; }, [slot, place, !run]); // GeophysicsModule reads it: the scene is shown or not
  const remotes = any ? rolesOf(any).remotes.length > 0 : false, area = at.area || "in";
  const look = (all, of = run) => lookAt(of, all);
  useEffect(() => { if (!at.zoom || !run || tab !== "3d") return; showOnly(voxelModels, model, updateVoxelModel); setAt((a) => ({ ...a, zoom: false, area: "in" })); look(false); }, [at.zoom, run?.key, tab]); // a run that has just ended: its area comes into view
  if (!run) return null;
  const pick = (key) => { const next = runs.find((r) => r.key === key); showOnly(voxelModels, next[field] || next.dc || next.ip, updateVoxelModel); setAt((a) => ({ ...a, key, reading: null, area: "in" })); if (tab === "3d") look(false, next); };
  const setField = (f) => { showOnly(voxelModels, run[f], updateVoxelModel); setAt((a) => ({ ...a, key: run.key, field: f, reading: null })); };
  const areaSwitch = remotes && <Segmented label={null} name={tr("Zoom")} options={[["in", tr("Receivers' area")], ["all", tr("All")]]} value={tab === "3d" ? at.area : area /* over the scene: only once asked for; it opens as the project stood */} again onChange={(v) => { setAt((a) => ({ ...a, area: v })); if (tab === "3d") look(v === "all"); }} />;
  const range = <Dcip3dRange key={`range ${model.id}`} model={model} models={voxelModels} onUpdate={updateVoxelModel} />;
  const unkept = tr("Readings not kept: run again.");
  const body = (
    <div className="ge-view d3-view" data-dcip3d={tab}>
      <div className="cp-bar ge-view-bar d3-bar">
        <RowPick value={run.key} aria-label={tr("Result")} onChange={(e) => pick(e.target.value)}>{runs.map((r) => <option key={r.key} value={r.key}>{runName(r, runs)}</option>)}</RowPick>
        <i />
        {tab === "fit" && <button type="button" className="gs-btn" onClick={() => saveReadings({ model, data, project, name: runName(run, runs) })}>{tr("CSV")}</button>}
        {tab === "test" && lineTestOf(run.ip) && <button type="button" className="gs-btn" onClick={() => saveLineTest({ model: run.ip, project, name: runName(run, runs) })}>{tr("CSV")}</button>}
        <Segmented label={null} name={tr("View")} options={[["3d", tr("3D")], ["section", tr("Section")], ["fit", tr("Data fit"), data ? undefined : unkept, !data], ...(hasLineTest(run) ? [["test", testName(), readingsOf(run.ip) ? undefined : unkept, !readingsOf(run.ip)]] : [])]} value={tab} onChange={(v) => { if (v === "3d") showOnly(voxelModels, model, updateVoxelModel); setAt((a) => ({ ...a, key: run.key, field, tab: v })); }} />
        {run.dc && run.ip && tab !== "test" && <Segmented label={null} name={tr("Property")} options={[["dc", propertyName(run.dc)], ["ip", propertyName(run.ip)]]} value={field} onChange={setField} />}
      </div>
      {tab === "3d" ? <Foot>{(any || areaSwitch) && <div className="d3-key">{areaSwitch}{any && <ElectrodeKey roles={rolesOf(any)} unmeasured={!!model.unmeasured} />}</div>}{range}</Foot>
        : <div className="cp-main" data-tiles="">{tab === "section" ? <><Dcip3dSlices key={model.id} model={model} data={any} all={area === "all"} areaSwitch={areaSwitch} low={field === "dc"} />{range}</>
          : tab === "test" ? <Dcip3dLineTest key={run.key} run={run} /> : <Dcip3dDataFit key={model.id} model={model} data={data} picked={at.reading} onPick={(i) => setAt((a) => ({ ...a, reading: i }))} />}</div>}
    </div>
  );
  return slot ? createPortal(body, slot) : body;
}

// under the scene: its height is what the 3D view leaves free (app.css --d3-foot)
function Foot({ children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const host = ref.current?.closest(".ge-body")?.parentElement;
    if (!host || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => host.style.setProperty("--d3-foot", `${ref.current?.offsetHeight || 0}px`));
    ro.observe(ref.current);
    return () => { ro.disconnect(); host.style.removeProperty("--d3-foot"); };
  }, []);
  return <div className="d3-foot" data-tiles="" ref={ref}>{children}</div>;
}
