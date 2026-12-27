// TASKS.csv #4070 — the Model settings pane of 3D Modelling. TASKS.csv #5779 (Matt's yes, 2026-12-26) — in one column, style A: which holes, how fine, the trends, the rest in Fine-tune.
// Every setting applies at once: nothing runs from here, the tools of this tab read it. Each choice's explanation is its tooltip; the "?" opens Help.
import { retryLazy } from "../../../lib/lazyRetry.js";
import { Settings } from "../../../components/icons.js";
import NumberInput from "../../../components/NumberInput.jsx"; // TASKS.csv #3926
import { t as tr } from "../../../lib/i18n.js";
import { sceneVertsToWorldFlat } from "../../../lib/meshFlat.js";
import { checkedHoleCount } from "../../../lib/modelArea.js";
import { pBtn, smallSel } from "../../../lib/sidebarStyles.js";
import { octreeCellM } from "../../../lib/viewer/contactFit.js";
import TrendHelper from "../TrendHelper.jsx";
import MoreFold from "../../../components/MoreFold.jsx";
import StepPane from "../../../components/StepPane.jsx"; // TASKS.csv #4070
import AdvancedFold, { changedOf } from "../../../components/AdvancedFold.jsx"; // TASKS.csv #5287 — the Fine-tune fold says what differs from the usual
import { Field, Segmented } from "../../../components/toolParts.jsx";
import { amber, box, Head, muted, num, Pair, Tick } from "./paneParts.jsx";
import { Suspense, useState } from "react";

const ModelAreaRange = retryLazy(() => import("../../../components/ModelAreaRange.jsx")); // TASKS.csv #2536

export default function SettingsPane({ TrendsPanel, activeInterceptSet, activeInterceptSetId, camState, clipToDomainBoundary, clipToTopo, clusterNote, collars, contactReachM, domains, explicitClickRef, implicitMeshesRef, implicitSurfaces, interceptSets, limitToContacts, lithoGroups, litho_units, mapLayers, miniField, modelArea, modelDomainId, modelResolution, orientTypes, orientTypesSel, orientationReachM, originRef, paneHeader, rangeMultiplier, sceneRef, searchEllipsoid, setActiveInterceptSetId, setClipToDomainBoundary, setClipToTopo, setContactReachM, setExplicitPickFor, setLimitToContacts, setModelArea, setModelDomainId, setModelResolution, setOrientTypesSel, setOrientationReachM, setRangeMultiplier, setSearchEllipsoid, setSmoothClusters, setStructuralTrends, setSurfaceDetail, setThinPicks, setThinWindowM, setTrendPreviewId, setUnitField, setVisibleHoles, sheetPositionAt, shellSymbols, smoothClusters, structuralTrends, structurePicksWithHoleAttitude, structureTypes, surfaceDetail, surfaceStructures, terrain, thinPicks, thinWindowM, tiedUnits, toolPane, topsOfUnit, tracedHoles, trendDrillingPoints, trendPreviewId, trendSamplePoints, trendSymbols, unitField, unitFields, visibleHoles, worldPointFromHits }) {
  const [trendOpen, setTrendOpen] = useState(false);
  const holes = checkedHoleCount(collars, visibleHoles), last = implicitSurfaces[implicitSurfaces.length - 1]?.params, ground = !!terrain || (collars || []).length >= 3, hasTrends = !!structuralTrends?.trends?.length;
  const detail = [[4, tr("Standard"), tr("Standard (fastest)")], [5, tr("Fine"), tr("Fine — 4x the triangles, ≈ 2x the time")], [6, tr("Very fine"), tr("Very fine — 16x the triangles, ≈ 7x the time")]];
  const changed = changedOf([[tr("Intercept set"), activeInterceptSetId, ""], [tr("Domain clip"), clipToDomainBoundary, false], [tr("Ground"), clipToTopo, true], [tr("Contact reach"), limitToContacts ? contactReachM : -1, 0], [tr("Contact orientations"), orientTypesSel, null], [tr("Surface stiffness"), rangeMultiplier, 0], [tr("Pick averaging"), thinPicks ? thinWindowM : 0, 50], [tr("Pick reach"), orientationReachM, 0], [tr("Smooth clustered contacts"), smoothClusters, false], [tr("Search ellipsoid"), searchEllipsoid.enabled, false]]);
  const ell = (k, label, more = {}) => <Field label={label}><NumberInput {...more} value={searchEllipsoid[k]} onChange={(v) => setSearchEllipsoid((p) => ({ ...p, [k]: k === "minSamples" ? Math.round(v) : v }))} style={box} aria-label={label} /></Field>;
  return (<>
{toolPane === "settings" && (<>
        {paneHeader("Model settings", Settings, "model", true /* #4070 */)}
        <StepPane id="settings" label={tr("Model settings")} column
          top={<>
        {clusterNote(true) /* #2056; also in the Implicit and Stack panes: #3268; one line (#4070) */}
        {activeInterceptSet && (activeInterceptSet.ids || []).length === 0 && (
          <div role="alert" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-danger-icon-strong)", lineHeight: 1.4 }}>
            {tr("\"{name}\" is empty, so every tool below has nothing to model. Add intercepts to it in \"Contact picks\", or switch back to All intercepts.", { name: activeInterceptSet.name })}</div>
        )}
          </>}
          steps={[
            { key: "area", label: tr("Area"), named: true, body: (<>
        {/* TASKS.csv #1546 (review #1497, Lawyers) — one prospect, not the district: the tools read only the checked holes */}
        <Field label={tr("Holes")} title={tr("Which holes feed every modelling tool on this tab. 'Checked holes' models one prospect on its own, its box and cells fitted to those holes. Tick them under Holes in the StrixViewer sidebar ('Only these' on a prospect's holes).")}>
          <select aria-label={tr("Holes")} value={modelArea || "all"} onChange={(e) => setModelArea(e.target.value)} style={box}>
            <option value="all">{tr("Whole property ({n})", { n: holes.all })}</option>
            <option value="checked">{tr("Checked holes ({n} of {m})", { n: holes.checked, m: holes.all })}</option>
          </select>
        </Field>
        {tracedHoles < holes.all && <div style={muted}>{tr("{t} of {m} holes have a trace.", { t: tracedHoles, m: holes.all })}</div>}{/* #2053 — 544 collars, 10 with a trace on Woodjam */}
        {modelArea === "checked" && <Suspense fallback={null}><ModelAreaRange collars={collars} visibleHoles={visibleHoles} setVisibleHoles={setVisibleHoles} small={muted} inp={{ ...smallSel, padding: "3px 6px" }} /></Suspense>}{/* #2536 */}
        <Pair wrap>
          <Field label={tr("Domain")} title={tr("Restricts every modelling tool on this tab to one side of one or more faults. Build domains in \"Domains\" further down first, then pick one here. \"None\" uses no domain.")}>
            <select aria-label={tr("Domain")} value={modelDomainId} onChange={(e) => setModelDomainId(e.target.value)} style={box}>
              <option value="">{tr("None")}</option>
              {domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </Field>
          {/* TASKS.csv #2378 (review #2325, WA uranium) — rock code and stratigraphic unit logged on the same intervals: which one the tools model */}
          {(unitFields || []).length > 0 && setUnitField && <Field label={tr("Units from")} title={tr("What every modelling tool reads as the unit: the Lithology code, a field imported with it, or another coded layer. The 3D view and logs still show the Lithology code. Intervals with nothing in that field are left out of the models.")}>
            <select aria-label={tr("Units from")} value={unitField || ""} onChange={(e) => setUnitField(e.target.value)} style={box}>
              <option value="">{tr("Lithology")}</option>
              {unitFields.map((f) => <option key={f.name} value={f.name}>{f.label ? tr("{layer} layer ({n} codes)", { layer: f.label, n: f.distinct }) : tr("{field} (extra field, {n} values)", { field: f.name, n: f.distinct })}</option>)}{/* #2529 — another coded layer */}
            </select>
          </Field>}
        </Pair>
            </>) },
            { key: "detail", label: tr("Detail"), named: true, body: (<>
        {/* TASKS.csv #231 — every GemPy run's cells: its cost grows with their number, so this is the biggest lever on the run time */}
        <Field title={tr("The lithology block holds about this number cubed of cells, used for the unit volumes, \"Add as block model\" and sections. Surface smoothness is Surface detail below. Lower is faster: 36 (the default) can take over a minute; try 24 for a first look.")}
          label={<span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>{tr("Resolution")}<b style={{ color: "var(--color-text)" }}>{num(`${modelResolution}³ ≈ ${(modelResolution ** 3).toLocaleString()}`)}</b></span>}>
          <input type="range" min={12} max={64} step={4} value={modelResolution} onChange={(e) => setModelResolution(Number(e.target.value))} aria-label={tr("Resolution")} aria-valuetext={`${modelResolution}³`} style={{ width: "100%", margin: "4px 0 0" }} />
        </Field>
        {/* TASKS.csv #2624 — the counts follow the box's shape at this total: what the last model box got */}
        {Array.isArray(last?.resolution) && last.resolution.length === 3 && <div style={muted}>{tr("Last box:")} {num(`${last.resolution.join(" × ")}${Array.isArray(last.blockCellM) ? ` · ${last.blockCellM.join(" × ")} m` : ""}`)}</div>}
        {/* TASKS.csv #766 — GemPy's octree level for the surface mesh (dual contouring); #1171 — in metres for the box the last run used: a large box means large cells */}
        <div title={[tr("How finely the surfaces are triangulated. Finer follows tight folds and fault steps more closely but runs much slower; it does not move the surface or change the block or the volumes. Use Fine on the final run, not while iterating."), last?.extent?.length === 6 && tr("Mesh cells on the last model box: about {a} m (Standard), {b} m (Fine), {c} m (Very fine). Each run reports how far the mesh misses its contacts.", { a: Math.round(octreeCellM(last.extent, 4)), b: Math.round(octreeCellM(last.extent, 5)), c: Math.round(octreeCellM(last.extent, 6)) })].filter(Boolean).join(" ")}>
          <Segmented label={tr("Surface detail")} value={surfaceDetail} onChange={setSurfaceDetail} options={detail} fill />
        </div>
        {surfaceDetail > 4 && <div style={amber}>{detail.find(([k]) => k === surfaceDetail)?.[2]}</div>}
            </>) },
            { key: "trend", label: tr("Trend"), named: true, body: (<>
        <details data-trend-set="" open={trendOpen} onToggle={(e) => { if (e.target === e.currentTarget) setTrendOpen(e.currentTarget.open); }}>
          <summary style={{ display: "flex", alignItems: "center", gap: 8, listStyle: "none", cursor: "pointer", fontSize: "var(--font-size-base)" }}>
            <span style={{ flex: 1, minWidth: 0 }}><b>{hasTrends ? tr("Trends") : tr("Trend")}</b>{!hasTrends && <> {tr("none")}</>}</span><span className="gs-btn gs-btn--sm">{tr("Set a trend…")}</span></summary>
          <TrendHelper structuralTrends={structuralTrends} setStructuralTrends={setStructuralTrends} sceneRef={sceneRef} camState={camState} explicitClickRef={explicitClickRef} setExplicitPickFor={setExplicitPickFor} worldPointFromHits={worldPointFromHits} originRef={originRef} /* #4260 (5) */ structurePicks={structurePicksWithHoleAttitude} surfaceStructures={surfaceStructures} mapLayers={mapLayers} surfaces={implicitSurfaces.map((x) => ({ id: x.id, name: x.name, from: x.params?.surface ?? null, closed: /shell|envelope|halo|solid|unit_body/i.test(`${x.type || ""} ${x.name || ""}`) }))} /* from, closed: #4209 */ surfacePoints={(id) => { const geo = implicitMeshesRef.current[id]?.geometry; if (!geo) return []; const { vertices } = sceneVertsToWorldFlat(geo, originRef.current); const pts = []; for (let i = 0; i < vertices.length; i += 3) pts.push({ x: vertices[i], y: vertices[i + 1], z: vertices[i + 2] }); return pts; }} units={tiedUnits(litho_units, lithoGroups)} unitTopPoints={(code) => (topsOfUnit(code)?.tops || []).map((t) => sheetPositionAt(t.hole_id, t.md)).filter(Boolean)} unitIsBase={(code) => !!topsOfUnit(code)?.base} /* #4209 */ sampleElements={trendSymbols} samplePoints={trendSamplePoints} drillingPoints={trendDrillingPoints} small={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 }} inputStyle={smallSel} btnStyle={pBtn} /> {/* TASKS.csv #3910 (redesign P8) — the trend helper: candidates from the data, the disc preview, "I know my trend" */}
          <MoreFold style={muted}>{tr("A trend is the direction the geology is most continuous in. Each model below can follow one.")}{" "}{tr("It is a plane (dip, dip azimuth), the line of greatest continuity in it (pitch, from the strike direction, dip azimuth − 90°, towards down dip: 90° = down dip) and how much more continuous it is along that line than across it (ratios).")}</MoreFold>{/* #3939 */}
        </details>
        {(hasTrends || trendOpen) && <Suspense fallback={null}>
            <TrendsPanel structuralTrends={structuralTrends} setStructuralTrends={setStructuralTrends}
                structurePicks={structurePicksWithHoleAttitude}
                units={tiedUnits(litho_units, lithoGroups)} unitTopPoints={(code) => (topsOfUnit(code)?.tops || []).map((t) => sheetPositionAt(t.hole_id, t.md)).filter(Boolean)} /* #2428 */
                sampleElements={trendSymbols} samplePoints={trendSamplePoints} /* #3593 — a trend from the grades */ drillingPoints={trendDrillingPoints} /* #3769 */
                surfaces={implicitSurfaces.map((x) => ({ id: x.id, name: x.name }))}
                surfacePoints={(id) => {
                  const geo = implicitMeshesRef.current[id]?.geometry; if (!geo) return [];
                  const { vertices } = sceneVertsToWorldFlat(geo, originRef.current);
                  const pts = []; for (let i = 0; i < vertices.length; i += 3) pts.push({ x: vertices[i], y: vertices[i + 1], z: vertices[i + 2] });
                  return pts;
                }}
                onView={(t) => setTrendPreviewId(t ? t.id : null)} viewingId={trendPreviewId}
                small={muted}
                inputStyle={box} />
        </Suspense>}
            </>) },
          ]}
          fineTune={<AdvancedFold changes={changed} summary={tr("Fine-tune…")} note={changed.length ? "" : tr("contacts, picks, smoothing, search")} style={{ marginBottom: 0 }} data-fine-tune="settings">
        <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
          <Head>{tr("Contacts")}</Head>
          {/* TASKS.csv #52 (c) — named intercept sets: like the domain, they narrow WHICH picks feed every tool, by hand */}
          <Field label={tr("Intercept set")} title={tr("Restricts every tool below to a hand-picked set of intercepts, so a unit that repeats in the pile is modelled as separate surfaces, not one. Build sets in \"Contact picks\" on the StrixViewer ribbon (Advanced). Structural orientation picks are not covered.")}>
            <select aria-label={tr("Intercept set")} value={activeInterceptSetId} onChange={(e) => setActiveInterceptSetId(e.target.value)} style={box}>
              <option value="">{tr("All intercepts")}</option>
              {(interceptSets || []).map((x) => <option key={x.id} value={x.id}>{x.name} ({(x.ids || []).length})</option>)}
            </select>
          </Field>
          {/* TASKS.csv #358; #2470 — with no terrain, at the collar surface */}
          <Tick checked={clipToTopo && ground} disabled={!ground} onChange={setClipToTopo} title={terrain ? tr("Removes the parts of modelled surfaces that lie above the terrain surface.") : tr("No terrain: cuts at the ground between collars (not underground ones). Load terrain in Maps > Terrain.")}>{terrain ? tr("Cut at topography") : tr("Cut at the collar surface")}</Tick>
          {/* TASKS.csv #88 — clips the finished surfaces: GemPy fits across the whole box whatever picks feed it */}
          <Tick checked={clipToDomainBoundary} disabled={!modelDomainId} onChange={setClipToDomainBoundary} title={modelDomainId ? undefined : tr("Choose a domain first.")}>{tr("Clip to the domain")}</Tick>
          {/* TASKS.csv #1335 */}
          <Tick checked={limitToContacts} onChange={setLimitToContacts} title={tr("Fits the model box to the contacts being modelled and ends each surface just past them, not a box round every hole. Faults still cross the box.")}>{tr("Stop near their own contacts")}</Tick>
          {limitToContacts && <Pair><Field label={tr("Run past them (m)")} title={tr("How far a surface runs past its own contacts (m)")}><NumberInput min={10} max={20000} step={50} allowEmpty value={contactReachM || null} placeholder={tr("auto")} onChange={(v) => setContactReachM(v ?? 0)} aria-label={tr("Run past them (m)")} style={box} /></Field></Pair>}
          <Head>{tr("Picks")}</Head>
          {/* TASKS.csv #361 — which structure types are contact orientations (litho + alteration tools) */}
          {structureTypes.length > 0 && <div role="group" aria-label={tr("Contact orientations")} title={tr("Which structure-pick types give the dip and dip direction of the contacts. Faults, veins, joints and foliation are not contacts and usually tilt the surface the wrong way. With none chosen, the orientation is estimated from the contact points (the run says so).")} style={{ ...muted, display: "flex", flexDirection: "column", gap: 4 }}>
            <span>{tr("Contact orientations")}{orientTypes.length > 0 && orientTypesSel === null && <> · {tr("picked automatically")}</>}</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {structureTypes.map((t) => { const on = orientTypes.includes(t); return (
                <button type="button" className="gs-btn gs-btn--sm" key={t} aria-pressed={on} onClick={() => setOrientTypesSel(on ? orientTypes.filter((x) => x !== t) : [...orientTypes, t])} style={on ? { background: "var(--color-chosen-bg)", borderColor: "var(--color-accent)", fontWeight: 600 } : undefined}>{t}</button>
              ); })}
            </div>
            {!orientTypes.length && <span style={{ color: "var(--color-warn-text)" }}>{tr("None chosen — orientations will be estimated from the contact points.")}</span>}
          </div>}
          <Pair wrap>
            {/* TASKS.csv #765 — structure picks averaged per hole: faster and less pick-scatter in the surface */}
            <Field label={tr("Average over (m)")} title={tr("Averages each hole's picks in depth windows and sends GemPy a few representative orientations: much faster, and the scatter between neighbouring picks no longer bends the surface. A window never mixes picks more than 30 degrees apart. Empty: every pick is sent.")}><NumberInput min={5} max={500} step={5} allowEmpty placeholder={tr("off")} value={thinPicks ? thinWindowM : null} onChange={(v) => { setThinPicks(v != null); if (v != null) setThinWindowM(v); }} aria-label={tr("Average over (m)")} style={box} /></Field>
            {/* TASKS.csv #1170 — blank = automatic (twice the contacts' spacing in plan); the run notice says which distance it used */}
            <Field label={tr("Only within (m)")} title={tr("Only picks within this distance of the unit's contacts (m)")}><NumberInput min={10} max={20000} step={50} allowEmpty value={orientationReachM || null} placeholder={tr("auto")} onChange={(v) => setOrientationReachM(v ?? 0)} aria-label={tr("Only within (m)")} style={box} /></Field>
          </Pair>
          <Head>{tr("Smoothing")}</Head>
          {/* TASKS.csv #274 — GemPy's potential-field range: how tight or smooth a fitted surface is. Auto sends nothing (its own default); the run notice and the exports say the value used */}
          <Field label={tr("Surface stiffness")} title={tr("Scales GemPy's smoothness. Lower follows your control points more tightly (more risk of over-fitting sparse data); higher gives stiffer, smoother surfaces. Leave on Auto unless a surface is visibly too wobbly or too flat.")}>
            <select aria-label={tr("Surface stiffness")} value={rangeMultiplier} onChange={(e) => setRangeMultiplier(Number(e.target.value))} style={box}>
              <option value={0}>{tr("Auto — GemPy's own default")}</option>
              <option value={0.5}>{tr("0.5x — tighter, follows the points more closely")}</option>
              <option value={0.75}>{tr("0.75x — slightly tighter")}</option>
              <option value={1.5}>{tr("1.5x — slightly smoother")}</option>
              <option value={2}>{tr("2x — smoother, stiffer surfaces")}</option>
            </select>
          </Field>
          {/* TASKS.csv #761 — automatic local smoothing of clustered contacts (off by default) */}
          <Tick checked={smoothClusters} onChange={setSmoothClusters} title={tr("GemPy passes exactly through every contact, so a crowd of noisy picks (holes from one pad, digitised lines) kinks the surface. On: dense clusters are fitted loosely, isolated points exactly. Off by default: if the clustered picks are accurate, smoothing loses real detail.")}>{tr("Smooth clustered contacts")}</Tick>
          <Head>{tr("Search")}</Head>
          <Tick checked={searchEllipsoid.enabled} onChange={(v) => setSearchEllipsoid((p) => ({ ...p, enabled: v }))} title={tr("Drops any control point with fewer than the minimum neighbour count within this ellipsoid, oriented by its own Azimuth and Dip here, so isolated points don't feed a run. It does not steer GemPy's interpolation, and the trends do not orient it.")}>{tr("Search ellipsoid")}</Tick>
          {searchEllipsoid.enabled && <Pair>
            {ell("azimuth", tr("Azimuth°"))}{ell("dip", tr("Dip°"))}
            {ell("major", tr("Major (m)"), { min: 1 })}{ell("semiMajor", tr("Semi-major (m)"), { min: 1 })}{ell("minor", tr("Minor (m)"), { min: 1 })}
            {ell("minSamples", tr("Min. neighbours"), { min: 0, step: 1 })}
          </Pair>}
        </div>
          </AdvancedFold>} />
        </>)}
  </>);
}
