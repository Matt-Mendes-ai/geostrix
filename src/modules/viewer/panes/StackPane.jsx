// TASKS.csv #4070 — the Stratigraphic stack pane of 3D Modelling, moved out of ModellingPanes.jsx VERBATIM by a script (Babel scope analysis): its props
// are exactly the identifiers of the moved JSX that ModellingPanes declares, module imports are re-imported, and what only it used moved with it.
// So the panes can be converted to steps (StepPane) in parallel without every change landing in one file. The `toolPane === "stack"` test inside
// is ModellingPanes' own, kept as it was.
import { ChevronDown, ChevronUp, Layers, Layers3, Waves, X } from "../../../components/icons.js";
import AdvancedFold, { changedOf } from "../../../components/AdvancedFold.jsx"; // TASKS.csv #5287
import StepPane from "../../../components/StepPane.jsx";
import { Field, MoreMenu, Segmented } from "../../../components/toolParts.jsx"; // TASKS.csv #5779
import { RunFigures, box, menuItem, muted } from "./paneParts.jsx";
import LayerExportSelect from "../../../components/LayerExportSelect.jsx"; // TASKS.csv #5246
import FoldTrendOffer from "./FoldTrendOffer.jsx"; // TASKS.csv #5251
import FaultHints from "./FaultHints.jsx"; // TASKS.csv #5262
import InterpretationBar from "../InterpretationBar.jsx"; // TASKS.csv #5301
import { latestIncrop } from "../../../lib/incropLines.js";
import { iconAction } from "../../../lib/a11y.js";
import { t as tr } from "../../../lib/i18n.js";
import { isCrossCuttingRole, roleForLithology } from "../../../lib/layers.js";
import { stackResult } from "../../../lib/paneSteps.js";
import { pBtn } from "../../../lib/sidebarStyles.js";
import AddAllUnits from "../AddAllUnits.jsx";
import RemoveAllUnits from "../RemoveAllUnits.jsx";
import SortByHoles from "../SortByHoles.jsx";
import { useState } from "react";

import { packageStarts } from "../../../lib/viewer/stackPackages.js"; // TASKS.csv #4831
import { stackFaultRoom } from "../../../lib/stackFaultLimit.js"; // TASKS.csv #5281
const col = { display: "flex", flexDirection: "column", gap: 8 };

export default function StackPane({ removeImplicitSurface, unitField /* #5301 */, faultHints /* #5262 */, mapLayers, storeProject, setNotices, structuralTrends, setStructuralTrends, setStereonetOpen /* #5251 */, addAllC, addAllOpen, addAllStart, addStackUnit, clusterGuard, clusterNote, collars, emptyPaneHint, faultCandidates, faultK, gempyTitle, holesPlan, implicitBusy, implicitSurfaces, includeSectionContacts, isLithoGroupKey, isMcodeKey, layers, leftOutNote, lithoGroupCrossCuts, lithoGroupKey, lithoGroupRole, lithoGroups, litho_units, mcodeNames, mcodeRole, modellingCodeList, moveStackUnit, paneHeader, rawRole, removeStackUnit, resolveLithoTarget, runStackModel, sections, setAddAllOpen, setIncludeSectionContacts, setStackAdd, setStackBreaks, setStackFaultOffsets, setStackFaults, setStackMethod, setStackRelation, setStackUnits, stackAdd, stackBreaks, stackCodesOf, stackFaultOffsets, stackFaults, stackHoles, stackMethod, stackRelation, stackUnits, toolPane, twinInStack, unitRank, unitColour /* #5779: the 3D view's legend */ }) {
  const [sorting, setSorting] = useState(false); // the 'Sort by the holes' preview, opened from the "⋯"
  const nameOf = (u) => (isLithoGroupKey(u) ? resolveLithoTarget(u)?.name || u : isMcodeKey(u) ? u.slice(6) : u);
  // the colour the unit has in the 3D view's legend: its group's or its Modelling code's own, else the logged code's
  const colourOf = (u) => { const g = isLithoGroupKey(u) ? resolveLithoTarget(u) : null, c = g ? g.color : isMcodeKey(u) ? modellingCodeList.find((x) => x.name === u.slice(6))?.color : null; return c || unitColour("litho", (g?.codes || [])[0] ?? nameOf(u)); };
  const pickText = (c) => ` · ${c.built ? tr(c.n === 1 ? "{n} point" : "{n} points", { n: c.n }) : tr(c.n === 1 ? "{n} pick" : "{n} picks", { n: c.n })}${faultK[c.key] ? (faultK[c.key].random ? tr(" · k {k}, no preferred orientation", { k: Number(faultK[c.key].k).toFixed(1) }) : tr(" · k {k}", { k: Number.isFinite(faultK[c.key].k) ? Number(faultK[c.key].k).toFixed(0) : "∞" })) : ""}`;
  return (<>
{toolPane === "stack" && (<>
        {paneHeader("Stratigraphic stack", Layers, "model", true /* #4070 */)}
        {(() => { /* TASKS.csv #4070 (Matt's layout C) — the stack as steps: 1 Units (youngest first), 2 Faults, 3 Method -> Run, 4 Result in numbers; the
             explanations moved to the choices' tooltips and Help. TASKS.csv #5779 (Matt, 2026-12-26: "Strat. stack keeps its four steps, names shown on hover") */
          const sr = stackResult(implicitSurfaces), cake = stackMethod === "layercake", packages = stackBreaks.some((b) => stackUnits.slice(0, -1).includes(b));
          const incrop = latestIncrop(mapLayers); // #5246 — the incrop lines of the last run, out as a file
          const faultsFull = stackFaultRoom(stackFaults) === 0; // #5281 — six at most (GemPy); a seventh was silently ignored
          return (
            <StepPane id="stack" label={tr("Stratigraphic stack")}
              names tiles /* #5853 */
              top={<>{clusterNote(true) /* #3268; one line (#4070) */}<InterpretationBar surfaces={implicitSurfaces} removeSurface={removeImplicitSurface} unitField={unitField} /* #5301 */ />
                {!litho_units.length && emptyPaneHint(tr("No lithology log yet: import one (Add data).") /* #4260 (6) — the cards' one door */)}</>}
              steps={[
                { key: "units", label: tr("Units"), body: (<div style={col}>
        {leftOutNote}
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: 6, alignItems: "end" }}>{/* #4022: wraps rather than squeeze the list to "Add a" */}
          <div style={{ flex: "1 1 112px", minWidth: 0 }}><Field label={tr("Units, youngest first")}><select aria-label={tr("Add a unit to the stack")} value={stackAdd} onChange={(e) => { addStackUnit(e.target.value); setStackAdd(""); }} style={box}>
            <option value="">{tr("Add a unit…")}</option>
            {/* TASKS.csv #241 — cross-cutting units (fault/dyke/breccia) are hidden here, not just
                warned about in the paragraph above: they break the tool's own non-crossing guarantee,
                so they're unselectable rather than trusting the user to read the warning first. */}
            {/* TASKS.csv #1541 — a code whose group is already in the stack, or a group with a member already in it, is not offered: the
                same unit twice ('Intermediate volcanics' after two of its members) */}
            {(unitRank ? [...litho_units].sort((a, b) => (unitRank.get(a) ?? 1e9) - (unitRank.get(b) ?? 1e9)) : litho_units).filter((u) => !mcodeRole.has(u) && !stackUnits.includes(u) && !isCrossCuttingRole(rawRole(u)) && rawRole(u) !== "no recovery" && !lithoGroups.some((g) => stackUnits.includes(lithoGroupKey(g)) && (g.codes || []).includes(u))).map((u) => { // no recovery: #1369; #2532: the role set in Modelling codes, the code offered there once
              const role = rawRole(u);
              return <option key={u} value={u}>{u}{role === "overburden" ? tr(" (overburden)") : ""}</option>;
            })}
            {/* TASKS.csv #176 — groups with ANY cross-cutting member are excluded here, same rail as
                a raw cross-cutting code just above. */}
            {lithoGroups.some((g) => !mcodeNames.has(g.name) && !stackUnits.includes(lithoGroupKey(g)) && !lithoGroupCrossCuts(g) && !(g.codes || []).some((c) => stackUnits.includes(c))) && (
              <optgroup label={tr("Groups")}>
                {lithoGroups.filter((g) => !mcodeNames.has(g.name) /* #3876 (#3767): offered as its Modelling codes twin */ && !stackUnits.includes(lithoGroupKey(g)) && !lithoGroupCrossCuts(g) && !(g.codes || []).some((c) => stackUnits.includes(c))).map((g) => {
                  const empty = !(g.codes || []).length;
                  return <option key={g.id} value={lithoGroupKey(g)} disabled={empty}>{g.name} [{(g.codes || []).join("+") || tr("no codes yet")}]{lithoGroupRole(g) === "overburden" ? tr(" (overburden)") : ""}</option>;
                })}
              </optgroup>
            )}
            {/* TASKS.csv #599 — intrusion / cross-cutting / ignored codes break the stack's non-crossing rule: not offered */}
            {modellingCodeList.some((c) => !stackUnits.includes(`mcode:${c.name}`) && !twinInStack(c.name) && (c.role === "stratigraphic" || c.role === "overburden")) && (
              <optgroup label={tr("Modelling codes")}>
                {modellingCodeList.filter((c) => !stackUnits.includes(`mcode:${c.name}`) && !twinInStack(c.name) /* #3876 (#3767) */ && (c.role === "stratigraphic" || c.role === "overburden")).map((c) => <option key={c.name} value={`mcode:${c.name}`}>{c.name}{c.role === "overburden" ? tr(" (overburden)") : ""}</option>)}
              </optgroup>
            )}
          </select></Field></div>
          <button type="button" aria-expanded={addAllOpen} onClick={() => setAddAllOpen((v) => !v)} className="gs-btn gs-btn--sm" style={{ whiteSpace: "nowrap", padding: "5px 9px" }} title={tr("Add every modelling code, every logged code or the codes with enough logged metres, already in the order the holes give. You see the order before anything changes.")}>{tr("Add all…")}</button>{/* #3999 */}
          {stackUnits.length > 1 && <MoreMenu title={tr("More")} down fit data-stack-more="">
            <button type="button" className="gs-btn gs-btn--sm" aria-expanded={sorting} onClick={menuItem(() => setSorting((v) => !v))} title={tr("Put the units in the order the holes log them, youngest first, changing as little as it can. You see the moves before anything changes.")}>{tr("Sort by the holes")}</button>{/* #3994 */}
            <RemoveAllUnits stackUnits={stackUnits} setStackUnits={setStackUnits} setStackBreaks={setStackBreaks} />{/* #4022 */}
          </MoreMenu>}
        </div>
        {stackUnits.length === 0 && (
          <div style={muted}>{tr("No units added yet.")}</div>
        )}
        {addAllC && <AddAllUnits start={addAllStart} open={addAllOpen} setOpen={setAddAllOpen} stackUnits={stackUnits} setStackUnits={setStackUnits} rows={layers.litho || []} candidates={addAllC} codesOf={stackCodesOf} label={nameOf} pBtn={pBtn} />}{/* #3999 */}
        {/* #3994; TASKS.csv #2926 — the order checked as the units are added, the holes' order one click away */}
        {holesPlan && <SortByHoles stackUnits={stackUnits} plan={holesPlan} label={nameOf} setStackUnits={setStackUnits} open={sorting} setOpen={setSorting}>
          {stackHoles && <><div title={stackHoles.conflicts.slice(0, 3).map((q) => tr("{older} is logged above {younger} in {against} of {of} holes that have both", { older: nameOf(stackUnits[q.older]), younger: nameOf(stackUnits[q.younger]), against: q.against, of: q.of })).join("; ")}>{tr("The holes' order: {order}.", { order: (holesPlan?.order || stackHoles.order).map(nameOf).join(", ") })}</div>
            <button type="button" onClick={() => setStackUnits([...(holesPlan?.order || stackHoles.order)])} className="gs-btn gs-btn--sm">{tr("Use the holes' order")}</button></>}
        </SortByHoles>}
        {stackUnits.length > 0 && <div data-unit-table="" style={{ border: "1px solid var(--color-border)", borderRadius: 6, overflow: "hidden" }}>
        {stackUnits.map((u, i) => {
          // TASKS.csv #176 — a `group:` entry shows the group's name and gets a badge only when every
          // member shares the role (mixed => plain, no guessing); a since-deleted group is flagged.
          const grp = isLithoGroupKey(u) ? resolveLithoTarget(u) : null, gone = isLithoGroupKey(u) && !grp;
          const role = isLithoGroupKey(u) ? (grp ? lithoGroupRole(grp) : null) : isMcodeKey(u) ? (modellingCodeList.find((c) => c.name === u.slice(6))?.role ?? null) : roleForLithology(u);
          const display = isLithoGroupKey(u) ? (grp ? grp.name : "(deleted group)") : isMcodeKey(u) ? `${u.slice(6)} (code)` : u; // #599
          const above = stackUnits[i - 1], split = i > 0 && stackBreaks.includes(above), last = i === stackUnits.length - 1; // TASKS.csv #1309 — a mark is kept by the unit above it
          return (
          <div key={u} style={{ display: "flex", alignItems: "center", gap: 7, minHeight: 28, paddingInlineEnd: 7, background: "var(--color-bg)", borderTop: split ? "2px dashed var(--color-accent)" : i ? "1px solid var(--color-border-light)" : "none" }}>
            <span data-unit-colour="" style={{ alignSelf: "stretch", width: 9, flexShrink: 0, background: gone ? "none" : colourOf(u) }} />
            <span style={{ flex: 1, minWidth: 0, fontSize: "var(--font-size-sm)", color: gone ? "var(--color-danger-icon)" : "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={grp ? tr("Group: {v}", { v: (grp.codes || []).join(" + ") }) : display}><bdi>{display}</bdi></span>
            {role === "overburden" && <span title={tr("Overburden — tagged as its own surface type (overburden_base) rather than an ordinary stratigraphic contact")} style={{ fontSize: "var(--font-size-xs)", color: "#8a7860", background: "#eee6da", border: "1px solid #d9cdb8", borderRadius: 4, padding: "0 5px", flexShrink: 0 }}>{tr("OB")}</span>}
            {/* TASKS.csv #2381 — none above the last unit: its top would follow the units above it, and no package starts below. One left there by a moved unit can be taken off */}
            {i > 0 && (!last || split) && <button type="button" data-btn-own="" aria-pressed={split} aria-label={tr("Unconformity above \"{u}\"", { u: display })} title={tr("Unconformity above this unit")} onClick={() => setStackBreaks((p) => (p.includes(above) ? p.filter((x) => x !== above) : [...p, above]))}
              style={{ display: "flex", background: "none", border: "none", padding: 0, cursor: "pointer", flexShrink: 0, color: split ? "var(--color-accent-dark)" : "var(--color-text-faint)" }}><Waves size={14} /></button>}
            <ChevronUp size={14} style={{ cursor: i === 0 ? "default" : "pointer", color: i === 0 ? "var(--color-border-light)" : "var(--color-text-secondary)", flexShrink: 0 }} {...iconAction(() => moveStackUnit(u, -1), tr("Move \"{u}\" up in the stratigraphic stack", { u: display }) /* #1378 */)} />
            <ChevronDown size={14} style={{ cursor: last ? "default" : "pointer", color: last ? "var(--color-border-light)" : "var(--color-text-secondary)", flexShrink: 0 }} {...iconAction(() => moveStackUnit(u, 1), tr("Move \"{u}\" down in the stratigraphic stack", { u: display }))} />
            <X size={14} style={{ cursor: "pointer", color: "var(--color-danger-icon)", flexShrink: 0 }} {...iconAction(() => removeStackUnit(u), tr("Remove \"{u}\" from the stratigraphic stack", { u: display }))} />
          </div>
          );
        })}
        </div>}
        {stackUnits.length > 2 && <div style={{ ...muted, display: "flex", alignItems: "center", gap: 5 }} title={tr("Units above and below an unconformity are fitted as separate conformable packages. The top of the unit below it follows the upper package.")}><Waves size={13} />{tr("Unconformity above this unit")}</div>}
                </div>) },
                { key: "faults", label: tr("Faults"), body: (<div style={col}>
        <div data-stack-faults="">{/* #4033: the Guide's door lands here and focuses the list */}<Field label={tr("Faults that offset it")} title={tr("Solved with the stack, through the whole model box. A fault offsets every unit and no other fault unless you say so.") /* #360 */}><select value="" disabled={faultsFull} title={faultsFull ? tr("For fewer sheets, raise \"One sheet when closer than\" in the Faults pane.") : undefined} onChange={(e) => { const k = e.target.value; if (k && !stackFaults.includes(k) && !faultsFull) setStackFaults((p) => [...p, k]); }} style={box} aria-label={tr("Add a fault that offsets the stack")}>
          <option value="">{faultsFull ? tr("Six faults at most (each sheet counts)") /* #5281 */ : faultCandidates.length ? tr("Add a fault…") : tr("No structure picks with dip / dip direction")}</option>
          {/* TASKS.csv #1225 — bedding and fractures are not faults: apart, for a geologist who knows a code the name does not show */}
          {[[true, tr("Named as faults")], [false, tr("Other structure types")]].map(([like, label]) => {
            const list = faultCandidates.filter((c) => !stackFaults.includes(c.key) && !!c.faultLike === like);
            return list.length ? <optgroup key={label} label={label}>{list.map((c) => <option key={c.key} value={c.key}>{c.built ? tr("{name} (from the Faults pane)", { name: c.label }) /* #4006 */ : c.id ? `${c.type} — ${c.id}` : tr("{type} (all picks)", { type: c.type })}{pickText(c)}</option>)}</optgroup> : null;
          })}
        </select></Field></div>
        <FaultHints hints={faultHints} />
        {stackFaults.map((k, fi) => {
          // TASKS.csv #1054 — what this fault offsets: every unit (GemPy's default) or the units from one down (an erosional
          // stack: a cover laid down after the fault stays whole), and the faults listed after it that it also displaces
          const cfg = (stackFaultOffsets || {})[k] || {}, later = stackFaults.slice(fi + 1);
          const setCfg = (patch) => setStackFaultOffsets?.((p) => ({ ...p, [k]: { ...(p[k] || {}), ...patch } }));
          const starts = packageStarts(stackUnits, stackBreaks); // #4831
          const offsetsFrom = (u) => tr("Offsets {unit} and the units below it", { unit: resolveLithoTarget(u)?.name || (isLithoGroupKey(u) ? "(deleted group)" : u) });
          const label = (x) => { const b = faultCandidates.find((c) => c.key === x && c.built); return b ? tr("{name} (from the Faults pane)", { name: b.label }) : x.startsWith("surf|") ? tr("Not in this project (left out)") : x.replace(/\|$/, " (all picks)").replace("|", " — "); }; // built: #4006 (a fault left over from another project, e.g. after #4030 per-tab faults, reads as not in this project)
          // TASKS.csv #5260 — the remove control is named by the fault as the card shows it (it read the key, 'surf|impl_…')
          const built = faultCandidates.find((c) => c.key === k && c.built), faultName = built ? built.label : label(k);
          const c = faultCandidates.find((x) => x.key === k), head = c ? `${c.built ? label(k) : c.id ? `${c.type} — ${c.id}` : c.type}${pickText(c)}` : label(k);
          return (
          <div key={k} style={{ padding: "5px 8px", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-sm)", display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <b style={{ flex: 1, minWidth: 0, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={head}><bdi>{head}</bdi></b>
              <X size={14} style={{ cursor: "pointer", color: "var(--color-danger-icon)", flexShrink: 0 }} {...iconAction(() => setStackFaults((p) => p.filter((x) => x !== k)), tr("Remove fault \"{k}\" from the stack", { k: faultName }))} />
            </div>
            {(stackRelation === "erode" || stackBreaks.some((b) => stackUnits.includes(b))) && stackUnits.length > 1 && (
              <select value={cfg.from || ""} onChange={(e) => setCfg({ from: e.target.value })} style={box} aria-label={tr("Units this fault offsets")} title={tr("Units younger than the chosen one were laid down after the fault and are not offset by it")}>
                <option value="">{tr("Offsets every unit")}</option>
                {stackUnits.slice(1).map((u) => <option key={u} value={u} disabled={!starts.has(u)}>{offsetsFrom(u)}</option>)}
                {cfg.from && !stackUnits.includes(cfg.from) && <option value={cfg.from} disabled>{offsetsFrom(cfg.from)}</option> /* #6106: taken out of the stack since; it read "Offsets every unit", and the run stops on it */}
              </select>
            )}
            {later.map((g) => ( /* #5264: the layer-cake models it too (the fault it offsets as two planes); #4830 hid it there */
              <label key={g} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", cursor: "pointer" }}>
                <input type="checkbox" checked={(cfg.faults || []).includes(g)} onChange={(e) => setCfg({ faults: e.target.checked ? [...(cfg.faults || []), g] : (cfg.faults || []).filter((x) => x !== g) })} />
                {tr("Also offsets the fault {fault}", { fault: label(g) })}
              </label>
            ))}
          </div>
          );
        })}
                </div>) },
                { key: "method", label: tr("Method"), body: (<div style={col}>{/* TASKS.csv #2905 — GemPy, or a layer-cake for a flat-lying pile (Matt's decision 2026-11-12) */}
                  <Segmented fill label={tr("The units lie")} value={stackMethod} onChange={setStackMethod} options={[
                    ["gempy", tr("Folded or steep"), tr("GemPy (implicit) — folded or steep ground")],
                    ["layercake", tr("Flat-lying"), tr("Layer-cake: the first top is a grid through its picks; each lower top is the one above minus the unit's thickness, so tops never cross. An unconformity starts a new layer-cake. A fault in the stack splits it into fault blocks, each a layer-cake of its own.")],
                  ]} />
                  {!cake && packages && <div style={{ fontSize: "var(--font-size-sm)" }} title={tr("Packages: units between unconformities stay parallel and each package truncates those below; a unit missing inside a package cannot pinch out. Surfaces flatten past their contacts: compare the predicted map with yours.")}>{tr("Packages between unconformities")}</div>}
                  {!cake && !packages && <Segmented fill label={tr("Each unit")} value={stackRelation} onChange={setStackRelation} options={[
                    ["erode", tr("Erode"), tr("Erosional: each unit truncates the ones beneath it. Right for an unconformity; wrong for a conformable volcanic pile, where it cuts contacts that should drape.")],
                    ["onlap", tr("Conformable"), tr("Conformable: one shared field, so surfaces stay parallel and never cross. A unit missing in some holes cannot pinch out: use Erode for discontinuous units.")],
                  ]} />}
                </div>) },
              ]}
              needsMetres action={{ label: implicitBusy ? tr("Building…") : tr(stackUnits.length === 1 ? "Build stack ({n} unit)" : "Build stack ({n} units)", { n: stackUnits.length }), onClick: clusterGuard(() => runStackModel(stackUnits, { method: stackMethod })) /* #4122 */,
                disabled: stackUnits.length < 2 || implicitBusy, icon: <Layers3 size={14} />, title: gempyTitle(!collars.length ? tr("No holes with collars yet: import collars first.") : stackUnits.length < 2 ? tr("Choose at least two units for the stack first.") : null) }}
              result={{ key: sr?.runId ?? null, body: sr && <><div style={{ fontWeight: 600, marginBottom: 8 }}>{tr(sr.n === 1 ? "{n} unit" : "{n} units", { n: sr.n })}</div>
                <RunFigures r={sr} />
                {incrop && <div style={{ marginTop: 8 }}><Field label={tr("Incrop lines")}><LayerExportSelect layer={incrop} project={storeProject} setNotices={setNotices} style={box} /></Field></div>}
                <FoldTrendOffer {...{ stackUnits, structuralTrends, setStructuralTrends, setStereonetOpen, setNotices }} /></> }}
              fineTune={<AdvancedFold changes={changedOf([[tr("Drawn contacts"), includeSectionContacts, true]])} summary={tr("Fine-tune…")} note="" data-fine-tune="stack">{/* #5287: counted when left out */}
        {/* TASKS.csv #810 — the stack reads the same option; it had no checkbox, so drawn contacts were dropped unseen */}
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginBottom: 8, cursor: "pointer" }} title={tr("Also feed drawn cross-section contacts (Draw upper contact, in the section pop-out) tagged as this unit's upper contact into the run as extra interface points")}>
          <input type="checkbox" checked={includeSectionContacts} onChange={(e) => setIncludeSectionContacts(e.target.checked)} />{tr("Include drawn cross-section contacts{v}", { v: sections?.some((s) => s.contacts?.length) ? ` (${sections.reduce((n, s) => n + (s.contacts?.length || 0), 0)} drawn)` : "" })}
        </label>
              </AdvancedFold>} />
          );
        })()}
        </>)}
  </>);
}
