// TASKS.csv #4070 — the Vein / dyke modelling pane of 3D Modelling, moved out of ModellingPanes.jsx VERBATIM by a script (Babel scope analysis): its props
// are exactly the identifiers of the moved JSX that ModellingPanes declares, module imports are re-imported, and what only it used moved with it.
// So the panes can be converted to steps (StepPane) in parallel without every change landing in one file. The `toolPane === "vein"` test inside
// is ModellingPanes' own, kept as it was.
import { useMemo, useState } from "react";
import { Layers3, Waves } from "../../../components/icons.js";
import { traceLines, tracedEvidence } from "../../../lib/traceFit.js"; // TASKS.csv #4103 — a vein or dyke from any imported line
import { terrainGroundAt } from "../../../lib/viewer/geomath.js";
import { traceFailureWord } from "../TraceFitBlock.jsx";
import TraceFitColumn from "./TraceFitColumn.jsx";
import { buildVeinFromLine } from "../veinLine.js";
import { sheetName } from "./veinSheetName.js"; // TASKS.csv #5985
import AdvancedFold, { changedOf } from "../../../components/AdvancedFold.jsx"; // TASKS.csv #5287 — the Fine-tune fold says what differs from the usual
import StepPane, { StepNumbers } from "../../../components/StepPane.jsx";
import { Field } from "../../../components/toolParts.jsx"; // TASKS.csv #5779
import { PanelFigures, UnitBox } from "../../../components/tileParts.jsx"; // TASKS.csv #5853
import CoreCodes from "./CoreCodes.jsx"; // TASKS.csv #6014
import ResultSquares from "./ResultSquares.jsx";
import { Pair, amber, box, num } from "./paneParts.jsx";
import { veinResult } from "../../../lib/paneSteps.js";
import { VeinGroups, VeinMiss, veinPartRows } from "./VeinParts.jsx"; // TASKS.csv #5585, #5586
import { t as tr } from "../../../lib/i18n.js";

export default function VeinPane({ implicitSurfaces, paneHeader, runVeinModel, setVeinCellSize, setVeinDip, setVeinDipDir, setVeinSearchRadius, setVeinTarget, toolPane, veinBusy, veinCellSize, veinDip, veinDipDir, veinSearchRadius, veinTarget, vein_units, runContext, props = {} }) {
  const [codesFold, setCodesFold] = useState({}); // TASKS.csv #6014 — the Core codes card, open or not, per vein
  const veinName = tr("Vein or dyke"), lineName = tr("Use a line…"); // each list and its label
  const typedDip = veinDip !== "" && veinDipDir !== "" && Number.isFinite(Number(veinDip)) && Number.isFinite(Number(veinDipDir)); // as the build asks: both
  // TASKS.csv #4103 — "Use a line…": any imported line (KML / KMZ / shapefile / GeoJSON / drawn), whatever its attributes, draped on the terrain and fitted (a plane, or an order 2 / 3 surface)
  const [lineSel, setLineSel] = useState({ id: "", order: 1, heights: "auto", mapDip: false });
  const lines = useMemo(() => traceLines(props.mapLayers), [props.mapLayers]);
  const chosen = lineSel.id ? lines.find((l) => l.id === lineSel.id) || null : null;
  const traced = useMemo(() => (chosen ? tracedEvidence(chosen, { ground: props.terrain ? (x, y) => terrainGroundAt(props.terrain, x, y) : () => NaN, order: lineSel.order, heights: lineSel.heights, mapDip: lineSel.mapDip }) : null), [chosen, props.terrain, lineSel.order, lineSel.heights, lineSel.mapDip]);
  const [lineMsg, setLineMsg] = useState("");
  const buildLine = () => {
    const r = buildVeinFromLine({ res: traced, line: chosen, order: lineSel.order, terrain: props.terrain, traces: props.tracesRef?.current || [], addSurface: props.addWorldMeshSurface });
    setLineMsg(r.ok ? "" : tr("{name}: nothing to build inside its extent.", { name: chosen?.name || "" }));
  };
  const pickLine = (id) => { setLineSel({ id, order: 1, heights: "auto", mapDip: false }); if (id) setVeinTarget(""); setLineMsg(""); };
  return (<>
{toolPane === "vein" && (<>
        {paneHeader("Vein / dyke modelling", Waves, "model", true /* #4070 */)}
        {(() => { /* TASKS.csv #5779 (Matt: "Build as drawn") — one column: the vein (or a line), its dip, Fine-tune, Build vein, the figures of the landing */
          const vr = veinResult(implicitSurfaces), m = (x) => (x == null ? "—" : num(`${Number(x).toFixed(2)} m`));
          const changed = changedOf([[tr("Search"), veinSearchRadius, 0], [tr("Cell size"), veinCellSize, 0]]), auto = (v) => (v > 0 ? v : null); // 0 is automatic: an untouched box says so
          const solid = vr && [...implicitSurfaces].reverse().find((s) => s.params?.target === vr.target && (vr.line || s.params.part === "solid")); // #5853: what the squares act on
          const shape = vr && { label: tr("Shape"), value: vr.shape === "planar" ? tr("Planar") : tr("Curved") };
          const dipTile = vr && [tr("Dip"), num(`${Math.round(vr.dip)}° → ${Math.round(vr.dipDir)}°`), vr.coreCodes ? tr("Core: {codes}", { codes: vr.coreCodes.join(", ") }) : null, null, vr.source]; // the codes: #6014
          return (
            <StepPane id="vein" label={tr("Vein / dyke modelling")} column
              steps={[
                { key: "vein", label: tr("Vein"), body: (<>
        {vein_units.length === 0 && <div style={amber}>{tr("No Veins log or cross-cutting code yet.") /* #4224 (7) */}</div>}{/* #2226 */}
        <Field label={veinName} title={tr("The list holds the Veins log and every lithology code whose role is cross-cutting in Modelling codes. A unit that is missing: set its role there.") /* TASKS.csv #3779 (8) — how a unit gets into the list */}>
          <select aria-label={veinName} value={veinTarget} onChange={(e) => { setVeinTarget(e.target.value); setLineSel((p) => ({ ...p, id: "" })); setLineMsg(""); }} style={box}>
            <option value="">{tr("Choose a vein / dyke…")}</option>
            {vein_units.map((u) => <option key={u} value={u}>{u.startsWith("litho:") ? tr("{code} (Lithology)", { code: u.slice(6) }) : u.startsWith("mcode:") ? tr("{code} (Modelling code)", { code: u.slice(6) }) : u}</option>)}{/* #2226; modelling codes: #2533 */}
          </select>
        </Field>
        {lines.length > 0 && (
          <div data-vein-line="" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Field label={tr("Or a line")}>
            <select aria-label={lineName} value={lineSel.id} onChange={(e) => pickLine(e.target.value)} style={box}>
              <option value="">{lineName}</option>
              {lines.map((l) => <option key={l.id} value={l.id}>{tr("{name} — {layer}, {km} km", { name: l.name, layer: l.layerName, km: (l.lengthM / 1000).toFixed(1) })}</option>)}
            </select>
            </Field>
            {chosen && traced?.ok && <TraceFitColumn id={chosen.id} name={chosen.name} fit={traced.fit} sel={lineSel} hasZ={chosen.hasZ} setSel={(patch) => setLineSel((p) => ({ ...p, ...patch }))} onRemove={() => pickLine("")} />}
            {chosen && traced && !traced.ok && <div style={amber}>{traceFailureWord(traced.why, chosen.name)}</div>}
            {lineMsg && <div style={amber}>{lineMsg}</div>}
          </div>
        )}
        {!chosen && <Pair>
          <UnitBox label={tr("Dip (°)")} title={tr("Optional: blank fits the vein's attitude from the intercept midpoints. Required when all intercepts lie on one section line, which cannot fix a plane.")} min={0} max={90} value={veinDip === "" || veinDip == null ? null : veinDip} placeholder={tr("fit")} onChange={(v) => setVeinDip(v == null ? "" : String(v))} />
          <UnitBox label={tr("Dip direction (°)")} title={tr("Optional. Dip DIRECTION (not strike), 0-360. Only used when a dip is also entered.")} min={0} max={360} value={veinDipDir === "" || veinDipDir == null ? null : veinDipDir} placeholder={tr("fit")} onChange={(v) => setVeinDipDir(v == null ? "" : String(v))} />
        </Pair>}
                </>) },
                ...(veinTarget && !chosen && runContext ? [{ key: "codes", bare: true, body: <CoreCodes vein={veinTarget} runContext={runContext} tracesSeq={props.tracesSeq} typed={typedDip} fold={codesFold} setFold={setCodesFold} /> }] : []), // TASKS.csv #6014
              ]}
              needsMetres action={chosen ? { label: tr("Build the vein surface"), onClick: buildLine, disabled: !traced?.ok, icon: <Layers3 size={14} /> /* TASKS.csv #4103 — a line has no logged intervals: its own action */ }
                : { label: veinBusy ? tr("Building…") : tr("Build vein"), onClick: () => { setCodesFold((f) => ({ ...f, [veinTarget]: undefined })); runVeinModel(veinTarget); }, disabled: !veinTarget || veinBusy, icon: <Layers3 size={14} />,
                title: tr("Hangingwall, footwall and closed solid") }}
              result={{ key: vr?.key ?? null, title: vr && `Vein: ${vr.target}${vr.sheetOf ? ` · ${sheetName(vr.sheetOf.join(" / "))}` : ""}`, body: vr && (vr.line ? <><PanelFigures tiles={[ /* TASKS.csv #4103 — a surface from a traced line: no intercepts and no thickness */
                [tr("Points used"), num(Number(vr.line.points).toLocaleString())], dipTile, [tr("Misfit"), m(vr.rmsM), null, null, tr("Contact misfit (RMS)")],
              ]} /><StepNumbers rows={[shape]} /></> : <><VeinMiss missM={vr.missM} /><PanelFigures tiles={[
                [tr("True thickness"), m(vr.meanM), <>{m(vr.minM)} – {m(vr.maxM)}</>, null, tr("Mean and range")],
                dipTile,
                [tr("Intercepts"), num(Number(vr.intercepts).toLocaleString())],
                [tr("Misfit"), m(vr.rmsM), null, vr.missM != null ? "some" : null, tr("Contact misfit (RMS)")],
              ]} /><StepNumbers rows={[shape, ...veinPartRows(vr.parts, vr.barren, vr.above, vr.faults, vr.twice, vr.waste)]} /><VeinGroups parts={vr.parts} patchy={vr.patchy} far={vr.far} two={vr.two} /></>), after: <ResultSquares surface={solid} panel={props.panel} /> }}
              fineTune={!chosen && <AdvancedFold changes={changed} summary={tr("Fine-tune…")} note="" style={{ marginBottom: 0 }} data-fine-tune="vein">
        <Pair>
          <UnitBox label={tr("Search (m)")} title={tr("In-plane search radius for the midplane and thickness, and how far the vein may extend past the outermost intercept. Empty = auto (about 1.5x the median intercept spacing).")} min={0} value={auto(veinSearchRadius)} placeholder={tr("auto")} onChange={(v) => setVeinSearchRadius(v ?? 0)} />
          <UnitBox label={tr("Cell size (m)")} title={tr("Grid spacing across the vein plane. Empty = auto (about 1/12 of the search radius).")} min={0} value={auto(veinCellSize)} placeholder={tr("auto")} onChange={(v) => setVeinCellSize(v ?? 0)} />
        </Pair>
              </AdvancedFold>} />
          );
        })()}
        </>)}
  </>);
}
