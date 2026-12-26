// TASKS.csv #4070 — the Structural modelling pane of 3D Modelling, moved out of ModellingPanes.jsx VERBATIM by a script (Babel scope analysis): its props
// are exactly the identifiers of the moved JSX that ModellingPanes declares, module imports are re-imported, and what only it used moved with it.
// So the panes can be converted to steps (StepPane) in parallel without every change landing in one file. The `toolPane === "structural"` test inside
// is ModellingPanes' own, kept as it was.
import { ArrowDownToLine, Compass, Layers3, Target } from "../../../components/icons.js";
import StepPane from "../../../components/StepPane.jsx";
import { Field } from "../../../components/toolParts.jsx"; // TASKS.csv #5779
import PicksNet from "./PicksNet.jsx";
import { RunFigures, box, muted, runTitle } from "./paneParts.jsx";
import { customAlphaPicks, zoneAlphaPicks } from "../../../lib/alphaPicks.js";
import { betaReferenceCounts } from "../../../lib/coreOrientation.js";
import { t as tr } from "../../../lib/i18n.js";
import { tx } from "../../../lib/i18nRich.js";
import { structuralResult } from "../../../lib/paneSteps.js";
import { useStore } from "../../../lib/store.jsx";
import { useMemo } from "react";

function AlphaOnlyHint({ layers, fallback }) {
  const { customLayers = [] } = useStore();
  const z = useMemo(() => zoneAlphaPicks(layers?.structzone).length, [layers?.structzone]);
  const c = useMemo(() => customAlphaPicks(customLayers), [customLayers]);
  if (!z && !c.length) return fallback;
  const where = [z ? tr("{n} from Structural zones", { n: z }) : null, ...[...new Set(c.map((p) => p.source))].map((s) => tr("{n} from {source}", { n: c.filter((p) => p.source === s).length, source: s }))].filter(Boolean).join("; ");
  return <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.45, marginBottom: 8 }}>{tr("No oriented structure picks. These tools need a dip direction: oriented core (alpha and beta) or a Structure planes import. Angles to the core axis ({where}) are alpha-only: the Stereonet, Downhole plot and sections still show them.", { where })}</div>;
}

export default function StructuralPane({ implicitSurfaces, emptyPaneHint, gempyTitle, implicitBusy, layers, modelArea, paneHeader, runStructuralModel, setCoreOrientOpen, setStereonetOpen, setStructuralTarget, setTadpoleOpen, structCounts, struct_types, structuralTarget, surfaceStructures, toolPane, visibleHoles }) {
  return (<>
{toolPane === "structural" && (<>
        {paneHeader("Structural modelling", Compass, "model", true /* #4070 */)}
        {(() => { /* TASKS.csv #5779 (Matt: "Build as drawn") — one column: the type with its picks on a small stereonet, the picks' own tools (stereonet, tadpole, core orientation) in view, Build, the run's figures */
          const sr = structuralResult(implicitSurfaces), only = modelArea === "checked", at = structCounts.get(structuralTarget) || { n: 0, k: 0 };
          const oriented = (layers.structure || []).some((s) => s.dip != null && s.azimuth != null && !isNaN(s.dip) && !isNaN(s.azimuth)), square = { flex: "1 1 0", minWidth: 0 };
          const b = betaReferenceCounts(layers.structure || []);
          const beta = ["bottom", "top"].filter((ref) => b[ref] > 0); // #2055
          return (
            <StepPane id="structural" label={tr("Structural modelling")} column
              steps={[
                { key: "type", label: tr("Type"), body: (<>
        {!struct_types.length && <AlphaOnlyHint layers={layers} fallback={emptyPaneHint(tr("No structure picks loaded — import downhole structure planes on the StrixViewer tab (Add layer › Structure planes), or load the sample project."))} />}{/* #1686 */}
        <Field label={tr("Structure type")} title={tr("Models a surface from one structure-plane type (e.g. a fault or shear) using each pick's position and dip/azimuth.")}>
          <select aria-label={tr("Structure type")} value={structuralTarget} onChange={(e) => setStructuralTarget(e.target.value)} style={box}>
            <option value="">{tr("Choose a structure type…")}</option>
            {struct_types.map((u) => { const c = structCounts.get(u) || { n: 0, k: 0, an: 0, ak: 0 }; return <option key={u} value={u} disabled={!(only ? c.ak : c.k)}>{u === structuralTarget ? u /* its count is beside the net */ : only ? tr("{type} · {k} of {n} oriented in the model area ({k2} of {n2} in the project)", { type: u, k: c.ak, n: c.an, k2: c.k, n2: c.n }) : tr("{type} · {k} of {n} oriented", { type: u, k: c.k, n: c.n })}</option>; })}{/* #1553 */}
          </select>
        </Field>
        {structuralTarget && <PicksNet rows={layers.structure} type={structuralTarget} shown={only ? visibleHoles : null} note={only ? { note: tr("in the model area"), title: tr("{k} of {n} in the project", { k: at.k.toLocaleString(), n: at.n.toLocaleString() }) } : null} />}
        <div style={{ display: "flex", gap: 6 }}>
          {/* TASKS.csv #141 / #277 — the picks' own checks before a run: the stereonet (what is the orientation population) and the tadpole plot (where in the hole) */}
          <button type="button" data-btn-own="" className="gs-mapstrip-btn" style={square} onClick={() => setStereonetOpen(true)} disabled={!oriented && !(surfaceStructures || []).some((st) => (st.rows || []).length)} // #428: outcrop data alone is enough
            title={tr("Pole-plot / great-circle stereonet of the Structure layer's downhole picks and/or outcrop measurements")}><Target size={16} aria-hidden="true" /><span>{tr("Stereonet")}</span></button>
          <button type="button" data-btn-own="" className="gs-mapstrip-btn" style={square} onClick={() => setTadpoleOpen(true)} disabled={!oriented}
            title={tr("Downhole tadpole plot — depth vs alpha/dip with an azimuth tail, plus lithology and structure-frequency tracks, per hole")}><ArrowDownToLine size={16} aria-hidden="true" /><span>{tr("Downhole")}</span></button>
          {/* the alpha-beta method (coreOrientation.js), for drilling that was not oriented */}
          <button type="button" data-btn-own="" className="gs-mapstrip-btn" style={square} onClick={() => setCoreOrientOpen(true)}
            title={tr("Recover a non-oriented core pick's true dip/dip-direction by calibrating against a known field/outcrop structural reading")}><Compass size={16} aria-hidden="true" /><span>{tr("Orient core")}</span></button>
        </div>
        {beta.map((ref) => <div key={ref} role="note" title={tr("{n} of these picks were oriented from alpha / beta, beta from the {ref}-of-hole line, as chosen on import. From the other line each would plot elsewhere, by tens of degrees for some.", { n: b[ref].toLocaleString(), ref: ref === "bottom" ? tr("bottom") : tr("top") })} style={{ ...muted, color: "var(--color-text-secondary)" }}>{ref === "bottom" ? tx("Beta from the bottom line: {n} picks", { n: <b>{b.bottom.toLocaleString()}</b> }) : tx("Beta from the top line: {n} picks", { n: <b>{b.top.toLocaleString()}</b> })}</div>)}
                </>) },
              ]}
              needsMetres action={{ label: implicitBusy ? tr("Building structures…") : tr("Build structures"), onClick: () => runStructuralModel(structuralTarget), disabled: !structuralTarget || implicitBusy, icon: <Layers3 size={14} aria-hidden="true" />,
                title: gempyTitle(!struct_types.length ? tr("No structure picks with an orientation yet.") : !structuralTarget ? tr("Choose a structure type first.") : null) }}
              result={{ key: sr?.runId ?? null, title: sr && runTitle(sr), body: sr && <RunFigures r={sr} /> }} />
          );
        })()}

        </>)}
  </>);
}
