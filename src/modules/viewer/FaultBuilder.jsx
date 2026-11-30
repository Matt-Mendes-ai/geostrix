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
import { smallSel } from "../../lib/sidebarStyles.js";
import NumberInput from "../../components/NumberInput.jsx";
import StepPane from "../../components/StepPane.jsx"; // TASKS.csv #4070 — the builder as steps
import { faultSpec } from "../../lib/faultEvidence.js";
import { traceLines, tracedEvidence } from "../../lib/traceFit.js"; // TASKS.csv #4103 — a line traced over the relief, any imported line
import { terrainGroundAt } from "../../lib/viewer/geomath.js";
import TraceFitBlock, { traceFailureWord } from "./TraceFitBlock.jsx";
import { gatherFaultEvidence, keepInsideWorld, downDipReach } from "./faultGather.js";
import { planeOf, buildFaultPlanes, FAULT_CHECK_M } from "./faultRun.js"; // TASKS.csv #4053 — the sheeted-planes build, shared with an AI app's build_fault
import { buildMeshQuery, closestPointOnMesh } from "../../lib/meshQuery.js";
import { colorForStructure } from "../../lib/layers.js";

const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 };
const warn = { ...note, color: "var(--color-warn-text)" };
const KINDS = ["pick", "logged", "outcrop", "mapped", "drawn", "string", "traced"];
const kindName = (k) => ({ pick: tr("Oriented fault picks"), logged: tr("Logged fault intervals"), outcrop: tr("Outcrop fault measurements"), mapped: tr("Mapped fault lines"), drawn: tr("Drawn fault lines"), string: tr("Section fault strings"), traced: tr("Lines you chose") })[k];
const MAX_FAULTS = 6;
const LINE_KINDS = new Set(["mapped", "drawn", "string"]);
// "{n} point" / "{n} points" etc.: each form its own key
const count = (n, what) => ({
  point: n === 1 ? tr("{n} point", { n }) : tr("{n} points", { n }),
  orientation: n === 1 ? tr("{n} orientation", { n }) : tr("{n} orientations", { n }),
  item: n === 1 ? tr("{n} item", { n }) : tr("{n} items", { n }),
})[what];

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
  const buildWaits = faults.some((f) => f.spec && !f.spec.ok && f.spec.why === "no-orientation") ? tr("Build waits for a dip and dip direction (step 2): points on one line fix no strike.") : tr("Build waits for evidence given to a fault (step 1).");
  const setSel = (id, patch) => setTraceSel((p) => p.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  const dropLine = (id) => { setTraceSel((p) => p.filter((q) => q.id !== id)); setAssign((p) => { const { [id]: _gone, ...rest } = p; return rest; }); };
  const pickLine = (id) => {
    if (!id) return;
    const free = faults.findIndex((f) => !f.items.length), target = free >= 0 ? free : Math.min(names.length, MAX_FAULTS - 1); // the first fault with nothing in it, else a new one
    if (target >= names.length) setNames((p) => [...p, tr("Fault {n}", { n: p.length + 1 })]);
    setTraceSel((p) => [...p, { id, order: 1, heights: "auto", mapDip: false }]);
    setAssign((p) => ({ ...p, [id]: target }));
  };
  // one chosen line's fit, in words, with its choices (TraceFitBlock, shared with the Vein / dyke pane)
  const tracedBlock = (it) => {
    const t = traced.find((q) => q.line.id === it.id);
    return <TraceFitBlock id={it.id} name={it.name} fit={it.fit} sel={t?.sel || {}} hasZ={!!t?.line.hasZ} setSel={(patch) => setSel(it.id, patch)} onRemove={() => dropLine(it.id)} />;
  };
  const traceFailures = traced.filter((t) => !t.res.ok);
  const linePicker = allLines.length ? (
    <div data-trace-pick="" style={{ marginTop: 6 }}>
      <select value="" onChange={(e) => pickLine(e.target.value)} style={{ ...smallSel, width: "100%" }} aria-label={tr("Use a line…")}>
        <option value="">{tr("Use a line…")}</option>
        {allLines.filter((l) => !traceSel.some((q) => q.id === l.id)).map((l) => <option key={l.id} value={l.id}>{tr("{name} — {layer}, {km} km", { name: l.name, layer: l.layerName, km: (l.lengthM / 1000).toFixed(1) })}</option>)}
      </select>
      {traceFailures.map((t) => (
        <div key={t.line.id} style={{ ...warn, display: "flex", gap: 6, alignItems: "center" }}>
          <span style={{ flex: 1 }}>{traceFailureWord(t.res.why, t.line.name)}</span>
          <button type="button" className="gs-btn gs-btn--sm" onClick={() => dropLine(t.line.id)}>{tr("Remove the line")}</button>
        </div>
      ))}
    </div>
  ) : null;
  const kindRows = (<>
    {!items.length && !traceFailures.length && <div style={note}>{tr("No fault evidence yet.")}</div>}
    {!items.length && <div data-fault-draw="" style={{ ...note, marginTop: 4 }}>{tr("Draw one on a section: Draw a section, click its two ends on the plan, then Fault › Draw fault in the Section window.")} <button type="button" className="gs-btn gs-btn--sm" onClick={() => requestModuleAction("draw-section", {})}>{tr("Draw a section")}</button></div>}{/* TASKS.csv #4221 */}
    {KINDS.filter((k) => byKind[k].length).map((k) => (
      <div key={k} data-fault-kind={k} style={{ marginTop: 4 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 5, fontWeight: 500 }} title={!off[k] && LINE_KINDS.has(k) && byKind[k].length > 1 ? tr("Each line starts left out: give it its fault.") : undefined}>
          <input type="checkbox" checked={!off[k]} onChange={(e) => setOff((p) => ({ ...p, [k]: !e.target.checked }))} />
          {kindName(k)} <span style={note}>{byKind[k].length}</span>
        </label>
        {!off[k] && <div style={{ maxHeight: 140, overflowY: "auto", paddingLeft: 18 }}>
          {byKind[k].map((it) => (
            <React.Fragment key={it.id}><div data-fault-item={it.id} style={{ display: "flex", alignItems: "center", gap: 6, ...note, color: "var(--color-text-secondary)" }}>
              <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={it.name}>
                {it.name} · {it.points.length === 1 ? tr("{n} point", { n: 1 }) : tr("{n} points", { n: it.points.length })}{it.orientations.length ? ` · ${tr("{n} with a dip", { n: it.orientations.length })}` : ""}{it.dipSource === "default" ? ` · ${tr("default dip {d}°", { d: it.orientations[0]?.dip })}` : ""}{it.level != null ? ` · ${tr("RL {z} m", { z: it.level })}` : ""}
              </span>
              <select value={faultOf(it)} onChange={(e) => { const v = Number(e.target.value); if (v === names.length) setNames((p) => [...p, tr("Fault {n}", { n: p.length + 1 })]); setAssign((p) => ({ ...p, [it.id]: v })); }} style={{ ...smallSel, flex: "0 0 auto", maxWidth: 110 }} aria-label={tr("The fault {item} belongs to", { item: it.name })}>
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
  const faultCards = faults.filter((f) => f.items.length).map((f) => (
    <div key={f.i} data-fault={f.i} style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid var(--color-divider)" }}>
      <input value={f.name} onChange={(e) => setNames((p) => p.map((x, i) => (i === f.i ? e.target.value : x)))} aria-label={tr("Fault name")} style={{ ...smallSel, width: "100%", fontWeight: 500 }} />
      {f.spec?.ok && <div style={note}>{tr("{points} and {orientations} from {items}.", { points: count(f.spec.points.length, "point"), orientations: count(f.spec.orientations.length, "orientation"), items: count(f.items.length, "item") })}{f.spec.said.some((x) => x.key === "fitted") ? ` ${tr("Fitted plane {dip}° → {dir}°.", { dip: Math.round(f.spec.plane.dip), dir: Math.round(f.spec.plane.dipDir) })}` : ""}</div>}
      {f.spec && !f.spec.ok && f.spec.why === "no-orientation" && <div style={warn}>{tr("Points on one line: give a dip and dip direction.")}</div>}
      {f.spec && (!f.spec.ok || f.spec.said.some((x) => x.key === "user-dip")) && (
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3, ...note }}>
          {tr("Dip")} <NumberInput value={dips[f.i]?.dip ?? null} allowEmpty min={0} max={90} onChange={(v) => setDips((p) => ({ ...p, [f.i]: { ...(p[f.i] || {}), dip: v } }))} aria-label={tr("Dip")} style={{ width: 48 }} />
          {tr("towards")} <NumberInput value={dips[f.i]?.dipDir ?? null} allowEmpty min={0} max={360} onChange={(v) => setDips((p) => ({ ...p, [f.i]: { ...(p[f.i] || {}), dipDir: v } }))} aria-label={tr("Dip direction")} style={{ width: 52 }} />°
        </div>
      )}
      {f.spec?.guess && <div style={warn}>{tr("A guess: few points or one hole. Check it against the logs.")}</div>}
    </div>
  ));
  const shapeBody = nOk > 0 ? (<>
    <label style={{ display: "block", ...note }}>{tr("Shape")}
      <select value={shape} onChange={(e) => setShape(e.target.value)} style={{ ...smallSel, display: "block", width: "100%", marginTop: 2 }} aria-label={tr("Shape")}>
        <option value="planes">{tr("Sheeted planes")}</option>
        <option value="curved">{tr("One curved surface (GemPy)")}</option>
      </select>
    </label>
    {shape === "planes" && <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3, ...note }}>{tr("One sheet when closer than")} <NumberInput value={gapM} min={1} onChange={(v) => setGapM(v ?? 25)} aria-label={tr("Sheet spacing (m)")} style={{ width: 48 }} /> m</div>}
    <label style={{ display: "block", marginTop: 8, ...note }}>{tr("Extent")}
      <select value={extent} onChange={(e) => setExtent(e.target.value)} style={{ ...smallSel, display: "block", width: "100%", marginTop: 2 }} aria-label={tr("Extent")}>
        <option value="box">{tr("Through the model box")}</option>
        <option value="finite">{tr("Finite: evidence plus a margin")}</option>
        <option value="until" disabled={!faultSurfaces.length}>{tr("Until another fault")}</option>
      </select>
    </label>
    {extent === "finite" && <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3, ...note }}>{tr("Margin")} <NumberInput value={marginM} min={0} onChange={(v) => setMarginM(v ?? 0)} aria-label={tr("Margin (m)")} style={{ width: 60 }} /> m</div>}
    {extent === "until" && <select value={until} onChange={(e) => setUntil(e.target.value)} style={{ ...smallSel, width: "100%", marginTop: 3 }} aria-label={tr("The fault it ends at")}>
      <option value="">{tr("Choose a fault surface…")}</option>
      {faultSurfaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select>}
  </>) : null; // nothing placed in a fault yet: nothing to shape, and Build stays off
  const resultBody = built.length > 0 ? (
    <div data-fault-built="">
      <div style={{ display: "flex", alignItems: "center", gap: 6, ...note }}>{tr("Check: points missed by more than")} <NumberInput value={checkN} min={0} onChange={(v) => setCheckN(v ?? 10)} aria-label={tr("Distance (m)")} style={{ width: 48 }} /> m</div>
      {built.map((s) => {
        const fit = s.params?.contactFit, c = checks[s.id], inStack = (stackFaults || []).includes(`surf|${s.id}`);
        return (
          <div key={s.id} data-fault-surface={s.id} style={{ padding: "3px 0" }}>
            <div style={{ fontWeight: 500 }}>{s.name}{s.params.faultEvidence.guess ? <>{" "}<span style={{ ...warn, marginLeft: 6 }}>{tr("a guess")}</span></> : null}</div>{/* #4221: 'Fault 1a guess' as text */}
            {fit && <div style={note}>{tr("Miss {t} m typical, {w} m worst ({points}).", { points: count(fit.points, "point"), t: fit.typicalMissM, w: fit.worstMissM })}</div>}
            {c && <div style={c.over ? warn : note}>{tr("{over} of {points} over {m} m off.", { over: c.over, points: count(c.n, "point"), m: c.at })}</div>}
            {inStack && <div style={note}>{tr("In the Strat. stack's faults: build the stack there.")}</div>}{/* #4221 */}
            <div style={{ display: "flex", gap: 6, marginTop: 3 }}>
              <button type="button" className="gs-btn gs-btn--sm" onClick={() => check(s)}>{tr("Check")}</button>
              <button type="button" className="gs-btn gs-btn--sm" disabled={inStack} onClick={() => addToStack(s)}>{inStack ? tr("In the stack") : tr("Use in the stack")}</button>
            </div>
          </div>
        );
      })}
    </div>
  ) : null;
  // TASKS.csv #4070 (Matt's layout C): the builder as steps. 1 Evidence (the kinds, ticked and counted, each item given its fault), 2 Faults (a card each: name, dip), 3 Shape -> Build, then the built
  // surfaces (Check, Use in the stack) as the Result. A pane with no evidence is one step. The tool rows that repeated the ribbon went (FaultsPanel keeps the ones the ribbon has not, in its fold).
  return (
    <div data-fault-builder="">
      <StepPane id="faults" label={tr("Faults")}
        steps={items.length ? [
          { key: "evidence", label: tr("Evidence"), question: tr("Which evidence?"), body: kindRows },
          { key: "faults", label: tr("Faults"), question: tr("Which faults?"), body: <>{faultCards}</> },
          { key: "shape", label: tr("Shape"), question: tr("How far does each run?"), body: <>{shapeBody}{nOk === 0 && <div style={warn}>{buildWaits}</div>/* #4221 */}{said.map((m) => <div key={m} style={warn}>{m}</div>)}</> },
        ] : [{ key: "evidence", label: tr("Evidence"), question: tr("Which evidence?"), body: kindRows }]}
        action={items.length ? { label: nOk <= 1 ? tr("Build") : tr("Build {n} faults", { n: nOk }), onClick: build, disabled: nOk === 0 || (implicitBusy && shape === "curved"), title: nOk === 0 ? buildWaits : undefined /* #4221 */ } : null}
        result={items.length || built.length ? { key: built.length ? `${built.length}|${built[built.length - 1].id}` : null, body: resultBody } : null}
        fineTune={fineTune} />
    </div>
  );
}
