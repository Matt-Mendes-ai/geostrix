// TASKS.csv #4070 — the Implicit surface pane of 3D Modelling, moved out of ModellingPanes.jsx VERBATIM by a script (Babel scope analysis): its props
// are exactly the identifiers of the moved JSX that ModellingPanes declares, module imports are re-imported, and what only it used moved with it.
// So the panes can be converted to steps (StepPane) in parallel without every change landing in one file. The `toolPane === "implicit"` test inside
// is ModellingPanes' own, kept as it was.
import { Layers3, Mountain } from "../../../components/icons.js";
import InfoButton from "../../../components/InfoButton.jsx";
import AdvancedFold, { changedOf } from "../../../components/AdvancedFold.jsx"; // TASKS.csv #5287 — the Fine-tune fold says what differs from the usual
import NumberInput from "../../../components/NumberInput.jsx"; // TASKS.csv #3926
import StepPane from "../../../components/StepPane.jsx";
import { Field } from "../../../components/toolParts.jsx"; // TASKS.csv #5779
import { Chips, Head, Pair, RunFigures, Tick, box, onlySurface, runTitle } from "./paneParts.jsx";
import ResultSquares from "./ResultSquares.jsx"; // TASKS.csv #5853
import { t as tr } from "../../../lib/i18n.js";
import { isCrossCuttingRole } from "../../../lib/layers.js";
import { implicitResult } from "../../../lib/paneSteps.js";
import { metresBlock } from "../../../lib/metresBlock.js"; // TASKS.csv #5340

export default function ImplicitPane({ panel /* #5853 */, clusterGuard, clusterNote, implicitSurfaces, collars, emptyPaneHint, gempyTitle, implicitCount, implicitBusy, implicitTarget, includeSectionContacts, leftOutCodes, leftOutNote, lithoGroupCrossCuts, lithoGroupKey, lithoGroupRole, lithoGroups, litho_units, mcodeNames, mcodeRole, modellingCodeList, paneHeader, rawRole, runImplicitModel, sections, sensBudget, sensN, sensSigmaDeg, sensSigmaPos, setImplicitTarget, setIncludeSectionContacts, setSensBudget, setSensN, setSensSigmaDeg, setSensSigmaPos, toolPane }) {
  return (<>
{toolPane === "implicit" && (<>
        {paneHeader("Implicit surface", Mountain, "model", true /* #4070 */)}
        {(() => { /* TASKS.csv #5779 (Matt: "Build as drawn") — one column: the unit, Fine-tune (the drawn contacts, the spread), Build, the run's figures */
          const ir = implicitResult(implicitSurfaces), changed = changedOf([[tr("Drawn contacts"), includeSectionContacts, true]]), drawn = (sections || []).reduce((n, s) => n + (s.contacts?.length || 0), 0);
          return (
            <StepPane id="implicit" label={tr("Implicit surface")} column
              top={<>{clusterNote(true) /* #3268; one line (#4070) */}
                {!litho_units.length && emptyPaneHint(tr("No lithology log yet: import one (Add data).") /* #4260 (6) — the cards' one door */)}</>}
              steps={[
                { key: "unit", label: tr("Unit"), body: (<>
        <Field label={tr("Unit")} title={tr("Models one unit's top contact from litho intervals with GemPy (Python engine), oriented by structure picks or else by the contacts' own shape.")}>
          <select aria-label={tr("Unit to model")} value={implicitTarget} onChange={(e) => setImplicitTarget(e.target.value)} style={box}>
            <option value="">{tr("Choose a unit…")}</option>
            {litho_units.filter((u) => !mcodeRole.has(u)).map((u) => { // #2532 — a code listed under Modelling codes is offered there, once
              const role = rawRole(u);
              return <option key={u} value={u}>{u}{role !== "stratigraphic" ? ` (${tr(role)}${isCrossCuttingRole(role) ? `, ${tr("cross-cutting")}` : ""})` : ""}</option>;
            })}
            {/* TASKS.csv #176 — groups under their own optgroup; a mixed-role group gets no role
                suffix (no guessing), a cross-cutting group is still offered HERE (this tool has no
                non-crossing constraint), just labelled. */}
            {/* TASKS.csv #3876 (#3767) — a group with a Modelling codes twin (the same name: its role set there) is offered once, under Modelling codes */}
            {lithoGroups.some((g) => !mcodeNames.has(g.name)) && (
              <optgroup label={tr("Groups")}>
                {lithoGroups.filter((g) => !mcodeNames.has(g.name) && !leftOutCodes.includes(g.name)).map((g) => {
                  const role = lithoGroupRole(g);
                  const xcut = lithoGroupCrossCuts(g);
                  const empty = !(g.codes || []).length;
                  return <option key={g.id} value={lithoGroupKey(g)} disabled={empty}>{g.name} [{(g.codes || []).join("+") || tr("no codes yet")}]{xcut ? tr(" (cross-cutting)") : role && role !== "stratigraphic" ? ` (${tr(role)})` : ""}</option>;
                })}
              </optgroup>
            )}
            {modellingCodeList.length > 0 && (
              <optgroup label={tr("Modelling codes")}>
                {modellingCodeList.map((c) => <option key={c.name} value={`mcode:${c.name}`}>{c.name}{c.role !== "stratigraphic" ? ` (${tr(c.role)})` : ""}</option>)}
              </optgroup>
            )}
          </select>
        </Field>
        {implicitCount && <Chips items={[[tr("Holes"), implicitCount.holes.toLocaleString()], [tr("Intervals"), implicitCount.intervals.toLocaleString()]]} />}
        {leftOutNote}
                </>) },
              ]}
              needsMetres action={{ label: implicitBusy ? tr("Building surfaces…") : tr("Build surfaces") /* #4070: a model-making primary says Build + what */, onClick: clusterGuard(() => runImplicitModel(implicitTarget)) /* #4122 */, disabled: !implicitTarget || implicitBusy, icon: <Layers3 size={14} aria-hidden="true" />,
                title: gempyTitle(!collars.length ? tr("No holes with collars yet: import collars first.") : !implicitTarget ? tr("Choose a unit first.") : null) }}
              result={{ key: ir?.runId ?? null, title: ir && runTitle(ir), body: ir && <RunFigures r={ir} />, after: <ResultSquares surface={onlySurface(implicitSurfaces, ir)} panel={panel} /> }}
              fineTune={<AdvancedFold changes={changed} summary={tr("Fine-tune…")} note="" style={{ marginBottom: 0 }} data-fine-tune="implicit">
        <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
        <Tick checked={includeSectionContacts} onChange={setIncludeSectionContacts} title={tr("Also feed drawn cross-section contacts (Draw upper contact, in the section pop-out) tagged as this unit's upper contact into the run as extra interface points")}>{tr("Contacts drawn on sections")} <b>{drawn.toLocaleString()}</b></Tick>
        {/* TASKS.csv #52 (a) — sensitivity spread: N+1 GemPy runs, so it has its own button. Copy says "spread", never "confidence" — see lib/surfaceSpread.js's header. */}
        <Head end={<InfoButton title={tr("Sensitivity spread")} width={380} text={tr("Re-runs the model with every contact moved at random (position sigma, m) and every orientation tipped (orientation sigma, degrees), then colours the surface by how far the runs land: pale = stable, dark = moves a lot, grey = no surface in some run. A spread under the sigmas you enter — not a probability or a confidence. A pick's 'uncertainty_m' column overrides the position sigma.")} />}>{tr("Spread")}</Head>
        <Pair>
          {[
            [tr("Position ± (m)"), sensSigmaPos, setSensSigmaPos, "2"],
            [tr("Orientation ± (°)"), sensSigmaDeg, setSensSigmaDeg, "5"],
          ].map(([label, val, set, eg]) => <Field key={label} label={label} title="1 σ"><NumberInput min={0} allowEmpty value={val === "" || val == null ? null : val} placeholder={tr("e.g. {n}", { n: eg })} onChange={(v) => set(v == null ? "" : String(v))} style={box} /></Field>)}
          <Field label={tr("Runs")}><NumberInput min={3} max={50} allowEmpty value={sensN === "" || sensN == null ? null : sensN} onChange={(v) => setSensN(v == null ? "" : String(v))} style={box} /></Field>
          <Field label={tr("Time limit (s)")}><NumberInput min={10} step={30} allowEmpty value={sensBudget === "" || sensBudget == null ? null : sensBudget} onChange={(v) => setSensBudget(v == null ? "" : String(v))} style={box} /></Field>
        </Pair>
            {(() => {
              const sp = Number(sensSigmaPos), sd = Number(sensSigmaDeg);
              const ready = implicitTarget && !implicitBusy && sensSigmaPos !== "" && sensSigmaDeg !== "" && sp >= 0 && sd >= 0 && (sp > 0 || sd > 0);
              return (
                <button
                  onClick={() => runImplicitModel(implicitTarget, { ensemble: { n: Math.min(50, Math.max(3, Number(sensN) || 8)), sigmaPos: sp, sigmaDeg: sd, budgetS: Math.max(10, Number(sensBudget) || 300) } })}
                  disabled={!ready || !!metresBlock()}
                  title={!implicitTarget ? tr("Choose a unit above first") : (sensSigmaPos === "" || sensSigmaDeg === "") ? tr("Enter both sigmas — there is deliberately no default") : tr("Run the model, then the realizations")}
                  className="gs-btn" style={{ justifyContent: "center", opacity: ready ? 1 : 0.5, cursor: ready ? "pointer" : "default" }}
                >{tr("Build with spread")}</button>
              );
            })()}
        </div>
              </AdvancedFold>} />
          );
        })()}

        </>)}
  </>);
}
