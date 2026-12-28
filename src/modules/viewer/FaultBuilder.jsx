// TASKS.csv #4006 — the Faults pane's own builder: a fault surface from EVERY kind of fault evidence (the other fault tools each read one kind).
// Each kind is ticked and counted; each item (a structure, a logged code, a mapped or drawn line, a section string) goes to a named fault or is
// left out; one fault or several. A fault with no measured orientation takes a plane fitted through its points, or the dip you give. The
// extent: through the model box, a finite fault (its evidence plus a margin), or until another fault. Solved by the same implicit route as
// Structures (GemPy), one surface a fault; then the model check (its points the surface misses by more than N m) and Use in the stack.
import React, { useEffect, useMemo, useState } from "react";
import { t as tr } from "../../lib/i18n.js";
import { setPaneIntent } from "../../lib/guide/paneIntent.js"; // TASKS.csv #4221
import { requestModuleAction } from "../../lib/menuRequests.js";
import { useStore } from "../../lib/store.jsx";
import StepPane from "../../components/StepPane.jsx"; // TASKS.csv #4070, #5949 — one column of cards
import { Field, Segmented } from "../../components/toolParts.jsx";
import { PictureChoice, StepBox, UnitBox } from "../../components/tileParts.jsx";
import { Pair, amber, amberBox, box, muted } from "./panes/paneParts.jsx";
import ResultSquares from "./panes/ResultSquares.jsx";
import TraceFitColumn from "./panes/TraceFitColumn.jsx";
import { BuiltFaults, ExtentPicture, count } from "./FaultParts.jsx";
import { faultSpec } from "../../lib/faultEvidence.js";
import { traceLines, tracedEvidence } from "../../lib/traceFit.js"; // TASKS.csv #4103 — a line traced over the relief, any imported line
import { terrainGroundAt } from "../../lib/viewer/geomath.js";
import { traceFailureWord } from "./TraceFitBlock.jsx";
import { gatherFaultEvidence, keepInsideWorld, downDipReach } from "./faultGather.js";
import { planeOf, buildFaultPlanes, FAULT_CHECK_M } from "./faultRun.js"; // TASKS.csv #4053 — the sheeted-planes build, shared with an AI app's build_fault
import { buildMeshQuery, closestPointOnMesh } from "../../lib/meshQuery.js";
import { colorForStructure } from "../../lib/layers.js";
import { metresBlock } from "../../lib/metresBlock.js"; // TASKS.csv #5367

const KINDS = ["pick", "logged", "outcrop", "mapped", "drawn", "string", "traced"];
const kindName = (k) => ({ pick: tr("Oriented fault picks"), logged: tr("Logged fault intervals"), outcrop: tr("Outcrop fault measurements"), mapped: tr("Mapped fault lines"), drawn: tr("Drawn fault lines"), string: tr("Section fault strings"), traced: tr("Lines you chose") })[k];
const MAX_FAULTS = 6;
const LINE_KINDS = new Set(["mapped", "drawn", "string"]);
export default function FaultBuilder(props) {
  const { tracesRef, tracesSeq, mapLayers, sections, terrain, surfaceStructures, originRef, implicitSurfaces, runStructuralModel, implicitBusy, setStackFaults, stackFaults, addWorldMeshSurface, fineTune } = props;
  const { layers = {}, generatedSurfaces = [] } = useStore() || {};
  const gathered = useMemo(() => gatherFaultEvidence({ traces: tracesRef?.current || [], layers, surfaceStructures, mapLayers, sections, terrain }), [tracesSeq, tracesRef, layers, surfaceStructures, mapLayers, sections, terrain]); // tracesSeq: the traces' version (tracesRef is a ref)
  // TASKS.csv #4103 — any imported line, chosen here whatever its attributes: draped on the terrain (or its own altitudes), a plane fitted through it, optionally a surface of order 2 or 3
  const [traceSel, setTraceSel] = useState([]); // [{ id, order (1 | 2 | 3), heights ("auto" | "terrain"), mapDip }]
  const allLines = useMemo(() => traceLines(mapLayers), [mapLayers]);
  const traced = useMemo(() => {
    const ground = terrain ? (x, y) => terrainGroundAt(terrain, x, y) : () => NaN;
    return traceSel.map((sel) => { const line = allLines.find((l) => l.id === sel.id); return line ? { sel, line, res: tracedEvidence(line, { ground, order: sel.order, heights: sel.heights, mapDip: sel.mapDip }) } : null; }).filter(Boolean);
  }, [traceSel, allLines, terrain]);
  const items = useMemo(() => [...gathered, ...traced.filter((t) => t.res.ok).map((t) => t.res.item)], [gathered, traced]);
  const [off, setOff] = useState({}); // kind -> true: not used
  const [assign, setAssign] = useState({}); // item id -> fault index (0..), or -1: left out; unset: fault 0
  const [names, setNames] = useState([tr("Fault {n}", { n: 1 })]);
  const [dips, setDips] = useState({}); // fault index -> { dip, dipDir } for a fault with no orientation
  const [extent, setExtent] = useState("box");
  // #4013 (Matt: "it should be straight planes ... sheeted planes") — flat, parallel sheets by default; one curved GemPy surface on request
  const [shape, setShape] = useState("planes");
  const [gapM, setGapM] = useState(25); // sheets closer than this along their normal are one sheet
  const [marginM, setMarginM] = useState(200);
  const [until, setUntil] = useState("");
  const [said, setSaid] = useState([]);
  const [checkN, setCheckN] = useState(FAULT_CHECK_M);
  const [checks, setChecks] = useState({}); // surface id -> { n, over }
  useEffect(() => { if (names.length > MAX_FAULTS) setNames((p) => p.slice(0, MAX_FAULTS)); }, [names.length]);

  const byKind = useMemo(() => Object.fromEntries(KINDS.map((k) => [k, items.filter((it) => it.kind === k)])), [items]);
  // unset: Fault 1, except lines when there are several of a kind (each mapped or drawn line, or section string, is likely its own fault:
  // lumping a map's faults into one surface would be wrong), which start left out for you to give each its fault
  const faultOf = (it) => (off[it.kind] ? -1 : assign[it.id] ?? (LINE_KINDS.has(it.kind) && byKind[it.kind].length > 1 ? -1 : 0));
  const faults = names.map((name, i) => {
    const its = items.filter((it) => faultOf(it) === i);
    const d = dips[i] || {};
    return { i, name, items: its, spec: its.length ? faultSpec(its, { dip: d.dip ?? null, dipDir: d.dipDir ?? null }) : null };
  });
  const faultSurfaces = (implicitSurfaces || []).filter((s) => s.type === "fault");
  const built = (generatedSurfaces || []).filter((s) => s.params?.faultEvidence);

  const build = () => {
    const o = originRef?.current || { x: 0, y: 0, z: 0 }, msgs = [], specs = [];
    const other = extent === "until" ? (generatedSurfaces || []).find((s) => s.id === until) : null;
    if (extent === "until" && !other) msgs.push(tr("Choose the fault they end at."));
    if (shape === "planes") { buildPlanes(other, msgs); setSaid(msgs); return; }
    for (const f of faults) {
      if (!f.spec) continue;
      if (!f.spec.ok) { msgs.push(f.spec.why === "no-orientation" ? tr("{name}: points on one line; give a dip.", { name: f.name }) : tr("{name}: no evidence placed.", { name: f.name })); continue; }
      if (extent === "until" && !other) continue;
      const plane = planeOf(f.spec);
      const keepInside = keepInsideWorld({ extent, points: f.spec.points, plane, marginM, other: other ? { positions: other.vertices, indices: other.indices } : null });
      const kinds = {}; for (const it of f.items) kinds[it.kind] = (kinds[it.kind] || 0) + 1;
      const deep = f.items.some((it) => it.holes) ? null : downDipReach(f.spec.points, plane, extent === "finite" ? marginM : 0); // no holes: the box reaches down dip
      specs.push({
        label: `Fault: ${f.name}`, meshName: f.name, color: colorForStructure("FLT"), type: "fault", needsHoles: f.items.some((it) => it.kind === "pick" || it.kind === "logged"),
        points: f.spec.points.map((p) => ({ x: p.x - o.x, y: p.y - o.y, z: p.z - o.z })),
        orientations: f.spec.orientations.map((q) => ({ x: q.x - o.x, y: q.y - o.y, z: q.z - o.z, dip: q.dip, azimuth: q.azimuth })),
        keepInside,
        ...(deep ? { boxPts: [{ x: deep.x - o.x, y: deep.y - o.y, z: deep.z - o.z }] } : {}),
        params: { faultEvidence: { kinds, items: f.items.map((it) => it.name).slice(0, 30), extent, ...(extent === "finite" ? { marginM } : {}), ...(other ? { endsAt: other.name } : {}), guess: f.spec.guess, ...(f.spec.said.some((x) => x.key === "fitted") ? { orientationFitted: true } : {}) } },
      });
    }
    setSaid(msgs);
    if (specs.length) runStructuralModel?.(null, { faultSpecs: specs });
  };

  // #4013 — each fault as flat, parallel sheets (lib/sheetedPlanes.js via faultPlaneMeshes): no solver, so no sidecar and no wait. Each
  // sheet is a surface of its own, registered like an imported one, with what it was built from, its fit and its inputs (Use in the stack).
  // TASKS.csv #4053 — the build itself is faultRun.js's buildFaultPlanes (an AI app's build_fault runs the same function)
  const buildPlanes = (other, msgs) => { buildFaultPlanes({ faults, extent, marginM, gapM, other, dips, terrain, traces: tracesRef?.current || [], addSurface: addWorldMeshSurface, msgs }); };

  // the model check: how many of a built fault's points it misses by more than N m (world positions and the inputs kept on it)
  const check = (s) => {
    const q = buildMeshQuery(s.vertices, s.indices), pts = s.params?.inputs?.points || [];
    let over = 0, n = 0;
    for (const [x, y, z] of pts) { const near = q ? closestPointOnMesh(q, { x, y, z }) : null; if (!near) continue; n++; if (near.distance > checkN) over++; }
    setChecks((p) => ({ ...p, [s.id]: { n, over, at: checkN } }));
  };
  const addToStack = (s) => {
    const k = `surf|${s.id}`;
    setStackFaults?.((p) => (p.includes(k) || p.length >= 6 ? p : [...p, k]));
    setPaneIntent({ pane: "stack", faults: [k] }); // TASKS.csv #4221 — the stack opens on its faults block (it opened on step 3, 'Build stack (0 units)', with no word)
    requestModuleAction("open-pane", { pane: "stack" });
  };

  const nOk = faults.filter((f) => f.spec?.ok).length;
  // TASKS.csv #4221 (Kendal review) — Build was off with no word until a dip was typed: the reason, beside it and as its tooltip
  const buildWaits = faults.some((f) => f.spec && !f.spec.ok && f.spec.why === "no-orientation") ? tr("Needs a dip.") : tr("Needs evidence.");
  const setSel = (id, patch) => setTraceSel((p) => p.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  const dropLine = (id) => { setTraceSel((p) => p.filter((q) => q.id !== id)); setAssign((p) => { const { [id]: _gone, ...rest } = p; return rest; }); };
  const pickLine = (id) => {
    if (!id) return;
    const free = faults.findIndex((f) => !f.items.length), target = free >= 0 ? free : Math.min(names.length, MAX_FAULTS - 1); // the first fault with nothing in it, else a new one
    if (target >= names.length) setNames((p) => [...p, tr("Fault {n}", { n: p.length + 1 })]);
    setTraceSel((p) => [...p, { id, order: 1, heights: "auto", mapDip: false }]);
    setAssign((p) => ({ ...p, [id]: target }));
  };
  // one chosen line's fit, with its choices (TraceFitColumn, shared with the Vein / dyke pane)
  const tracedBlock = (it) => {
    const t = traced.find((q) => q.line.id === it.id);
    return <TraceFitColumn id={it.id} name={it.name} fit={it.fit} sel={t?.sel || {}} hasZ={!!t?.line.hasZ} setSel={(patch) => setSel(it.id, patch)} onRemove={() => dropLine(it.id)} surfaceOnly={false} />;
  };
  const traceFailures = traced.filter((t) => !t.res.ok);
  const linePicker = allLines.length ? (
    <div data-trace-pick="" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <Field label={tr("Or a line")}><select value="" onChange={(e) => pickLine(e.target.value)} style={box} aria-label={tr("Use a line…")}>
        <option value="">{tr("Use a line…")}</option>
        {allLines.filter((l) => !traceSel.some((q) => q.id === l.id)).map((l) => <option key={l.id} value={l.id}>{tr("{name} — {layer}, {km} km", { name: l.name, layer: l.layerName, km: (l.lengthM / 1000).toFixed(1) })}</option>)}
      </select></Field>
      {traceFailures.map((t) => (
        <div key={t.line.id} style={{ ...amberBox, display: "flex", gap: 6, alignItems: "center" }}>
          <span style={{ flex: 1 }}>{traceFailureWord(t.res.why, t.line.name)}</span>
          <button type="button" className="gs-btn gs-btn--sm" onClick={() => dropLine(t.line.id)}>{tr("Remove line")}</button>
        </div>
      ))}
    </div>
  ) : null;
  const kindRows = (<>
    {!items.length && !traceFailures.length && <div style={muted}>{tr("No fault evidence yet.")}</div>}
    {!items.length && <div data-fault-draw=""><button type="button" className="gs-btn gs-btn--block" style={{ marginBottom: 0 }} title={tr("Then Fault › Draw fault in the Section window.")} onClick={() => requestModuleAction("draw-section", {})}>{tr("Draw a section")}</button></div>}{/* TASKS.csv #4221 — the how-to is in Help (Faults) */}
    {KINDS.filter((k) => byKind[k].length).map((k) => (
      <div key={k} data-fault-kind={k} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-base)", fontWeight: 600 }} title={!off[k] && LINE_KINDS.has(k) && byKind[k].length > 1 ? tr("Each line starts left out: give it its fault.") : undefined}>
          <input type="checkbox" checked={!off[k]} onChange={(e) => setOff((p) => ({ ...p, [k]: !e.target.checked }))} />
          <span style={{ flex: 1, minWidth: 0 }}>{kindName(k)}</span><span style={{ ...muted, fontWeight: 400 }}>{byKind[k].length}</span>
        </label>
        {!off[k] && <div style={{ display: "flex", flexDirection: "column", gap: 5, ...(k !== "traced" && { maxHeight: 168, overflowY: "auto" }) /* a chosen line has its own card part: never cut */ }}>
          {byKind[k].map((it) => (
            <React.Fragment key={it.id}><div data-fault-item={it.id} style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div style={{ flex: 1, minWidth: 0 }} title={it.name}>
                <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "var(--font-size-base)" }}><bdi>{it.name}</bdi></div>
                <small style={{ display: "block" }}>{count(it.points.length, "point")}{it.orientations.length ? ` · ${tr("{n} with a dip", { n: it.orientations.length })}` : ""}{it.dipSource === "default" ? ` · ${tr("default dip {d}/{dir}", { d: it.orientations[0]?.dip, dir: String(Math.round(it.orientations[0]?.azimuth ?? 0) % 360).padStart(3, "0") })}` : ""}{/* the side: #5263 */}{it.level != null ? ` · ${tr("RL {z} m", { z: it.level })}` : ""}</small>
              </div>
              <select value={faultOf(it)} onChange={(e) => { const v = Number(e.target.value); if (v === names.length) setNames((p) => [...p, tr("Fault {n}", { n: p.length + 1 })]); setAssign((p) => ({ ...p, [it.id]: v })); }} style={{ ...box, width: "auto", flex: "0 0 auto", maxWidth: "50%" }} aria-label={tr("The fault {item} belongs to", { item: it.name })}>
                {names.map((n, i) => <option key={i} value={i}>{n}</option>)}
                {names.length < MAX_FAULTS && <option value={names.length}>{tr("New fault")}</option>}
                <option value={-1}>{tr("Leave out")}</option>
              </select>
            </div>{it.kind === "traced" && tracedBlock(it)}</React.Fragment>
          ))}
        </div>}
      </div>
    ))}
    {linePicker}
  </>);
  const setDip = (i, patch) => setDips((p) => ({ ...p, [i]: { ...(p[i] || {}), ...patch } }));
  const faultCards = faults.filter((f) => f.items.length).map((f) => (
    <div key={f.i} data-fault={f.i} className="tl-bare" style={{ gap: 5 }}>
      <div className="tl-box"><input value={f.name} onChange={(e) => setNames((p) => p.map((x, i) => (i === f.i ? e.target.value : x)))} aria-label={tr("Fault name")} /></div>
      {f.spec?.ok && <small>{tr("{points} and {orientations} from {items}.", { points: count(f.spec.points.length, "point"), orientations: count(f.spec.orientations.length, "orientation"), items: count(f.items.length, "item") })}{!metresBlock() && f.spec.said.some((x) => x.key === "fitted") ? ` ${tr("Fitted plane {dip}° → {dir}°.", { dip: Math.round(f.spec.plane.dip), dir: Math.round(f.spec.plane.dipDir) })}` : ""}</small>}
      {f.spec && !f.spec.ok && f.spec.why === "no-orientation" && <div style={amberBox}>{tr("Points on one line: give a dip and dip direction.")}</div>}
      {f.spec && (!f.spec.ok || f.spec.said.some((x) => x.key === "user-dip")) && (
        <Pair>
          <UnitBox label={tr("Dip (°)")} min={0} max={90} value={dips[f.i]?.dip ?? null} onChange={(v) => setDip(f.i, { dip: v })} />
          <UnitBox label={tr("Dip direction (°)")} min={0} max={360} value={dips[f.i]?.dipDir ?? null} onChange={(v) => setDip(f.i, { dipDir: v })} />
        </Pair>
      )}
      {f.spec?.guess && <div style={amberBox}>{tr("A guess: few points or one hole. Check it against the logs.")}</div>}
    </div>
  ));
  const extents = [["box", tr("Model box"), tr("Through the model box")], ["finite", tr("Finite"), tr("Finite: evidence plus a margin")], ["until", tr("Another fault"), tr("Until another fault"), !faultSurfaces.length]];
  const shapeBody = (<>
    <Segmented fill label={tr("Shape")} value={shape} onChange={setShape} options={[["planes", tr("Sheeted planes")], ["curved", tr("Curved (GemPy)"), tr("One curved surface (GemPy)")]]} />
    {shape === "planes" && <StepBox label={tr("One sheet under (m)")} name={tr("Sheet spacing (m)")} min={1} value={gapM} onChange={(v) => setGapM(v ?? 25)} />}
    <PictureChoice label={tr("Extent")} value={extent} onChange={setExtent} options={extents.map(([k, name, tip, none]) => [k, name, tip, <ExtentPicture key={k} k={k} />, none])} />
    {extent === "finite" && <StepBox label={tr("Margin (m)")} min={0} value={marginM} onChange={(v) => setMarginM(v ?? 0)} />}
    {extent === "until" && <select value={until} onChange={(e) => setUntil(e.target.value)} style={box} aria-label={tr("The fault it ends at")}>
      <option value="">{tr("Choose a fault surface…")}</option>
      {faultSurfaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select>}
  </>);
  const used = faults.filter((f) => f.items.length);
  // TASKS.csv #5949 (style A) — one column in place of the steps (#4070): the evidence (each kind ticked and counted, each item given its fault), a card for the faults (name, dip), how far each runs, Build,
  // then the built surfaces (Check, Use in the stack) as the result. A new result folds the choices to one line. A pane with no evidence is the first card alone.
  return (
    <div data-fault-builder="">
      <StepPane id="faults" label={tr("Faults")} column
        fold={<><b><bdi>{used.map((f) => f.name).join(", ") || tr("Evidence")}</bdi></b> <span>{used.length > 0 && extents.find(([k]) => k === extent)[1]}</span></>}
        steps={[
          { key: "evidence", label: tr("Evidence"), named: true, body: kindRows },
          used.length > 0 && { key: "faults", label: tr("Faults"), named: true, body: <>{faultCards}</> },
          nOk > 0 && { key: "shape", label: tr("Shape"), named: true, body: shapeBody }, // nothing placed in a fault yet: nothing to shape, and Build stays off
        ].filter(Boolean)}
        needsMetres action={items.length ? { label: nOk <= 1 ? tr("Build") : tr("Build {n} faults", { n: nOk }), onClick: build, disabled: nOk === 0 || (implicitBusy && shape === "curved"), title: nOk === 0 ? buildWaits : undefined /* #4221 */ } : null}
        result={{ key: built.length ? `${built.length}|${built[built.length - 1].id}` : null, title: tr("Faults"),
          body: built.length > 0 && <BuiltFaults built={built} checks={checks} checkN={checkN} setCheckN={setCheckN} check={check} inStack={(s) => (stackFaults || []).includes(`surf|${s.id}`)} addToStack={addToStack} />,
          after: <ResultSquares surface={built.length === 1 ? built[0] : null} panel={props.panel} /> }}
        fineTune={<>
          {fineTune}
          {items.length > 0 && nOk === 0 && <div style={amber}>{buildWaits}</div>/* #4221 */}{said.map((m) => <div key={m} style={amberBox}>{m}</div>)}
        </>} />
    </div>
  );
}
