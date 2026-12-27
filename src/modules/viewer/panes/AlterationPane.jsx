// TASKS.csv #4070 — the Alteration modelling pane of 3D Modelling.
// TASKS.csv #272 — a closed envelope: a 0/1 "altered?" indicator is interpolated and its 0.5 level drawn, with no assumed up-direction. Runs in-app, no Python engine.
// TASKS.csv #5779 group 17 (Matt, 2026-12-27: "build all five as drawn") — one column: what is altered, the cell and the reach, Build halo; after a run the choices fold to one line over its figures.
import { Droplets, Layers3 } from "../../../components/icons.js";
import StepPane from "../../../components/StepPane.jsx";
import { PanelFigures, PickBox, UnitBox, splitUnit } from "../../../components/tileParts.jsx";
import { t as tr } from "../../../lib/i18n.js";
import { isNotLogged } from "../../../lib/notLogged.js";
import { alterationResult } from "../../../lib/paneSteps.js";
import { limitCutText } from "../../../lib/shellWithheld.js"; // TASKS.csv #5721
import { fig } from "../../../lib/metreUnits.js"; // TASKS.csv #5334
import ReachLimit from "../ReachLimit.jsx";
import { Pair, Tick, amber, muted, num } from "./paneParts.jsx";
import ResultSquares from "./ResultSquares.jsx";

const auto = (v) => (v > 0 ? v : null), whole = (x) => (x >= 10 ? Math.round(x) : +Number(x).toPrecision(2)); // 14.145 m reads 14 m; the tooltip has it whole
const m = (x) => (x == null ? "—" : num(`${Number(x).toLocaleString()} m`)), of = (a, b) => num(`${Number(a).toLocaleString()} / ${Number(b).toLocaleString()}`);
const share = (name, v, tip) => v != null && [name, num(`${Math.round(v * 100)} %`), null, v >= 0.5 ? "high" : v >= 0.05 ? "some" : null, tip, v];

// why a body has no volume: [large, small under it]
function withheldTile(ar) {
  const [said, before] = ar.farBeforeLimit == null ? [tr("Withheld"), ""] : splitUnit(tr("Withheld ({p}% before the limit)", { p: Math.round(ar.farBeforeLimit * 100) })); // #5695
  const why = ar.withheld === "far" ? tr("Over {d} m from logs", { d: Math.round(ar.farM) }) : ar.withheld === "one" ? tr("One hole gives no spacing: no reach limit, no volume.") /* #5720 */ : tr("Misses its samples");
  return [tr("Volume"), said, <>{why}{before && <><br />{before}</>}</>, "high"];
}

function HaloFigures({ ar }) {
  return <><PanelFigures tiles={[
    ar.withheld ? withheldTile(ar) : ar.volumeM3 != null && [tr("Volume"), num(`${fig(Number(ar.volumeM3).toLocaleString())} m³`)], // #4205
    // TASKS.csv #4220 (Kendal review) — 'Samples inside 123 / 225' was altered / all points: the halo held 101 of the 123. The points inside of the code's own, as the run's message says
    ar.inside != null && [tr("Samples inside"), of(ar.inside, ar.insideOf), null, ar.inside * 2 < ar.insideOf ? "high" : null, ar.target],
    [tr("Altered samples"), of(ar.altered, ar.samples), null, null, ar.target],
    share(tr("Over {d} m from logs", { d: Math.round(ar.farM) }), ar.farShare),
    share(tr("Beyond the drilling"), ar.beyondShare),
    [tr("Envelope"), ar.reachCut ? tr("At the limit") : ar.closure === "artificial" ? tr("Closed by the search wall") : tr("Closed naturally")],
    ar.reachM != null && [tr("Reach limit"), m(+ar.reachM.toFixed(1))], // #5590
    [tr("Cell / search"), <>{m(ar.cellM == null ? null : whole(ar.cellM))} / {m(ar.searchM == null ? null : Math.round(ar.searchM))}</>, null, null, ar.cellM == null ? undefined : `${ar.cellM} m`],
  ]} />{limitCutText(ar) && <div style={amber}>{limitCutText(ar)}</div>}</>;
}

export default function AlterationPane({ panel, altCustomLayers, altPointLayers = [], altPoint = null, implicitSurfaces, altEmpty, altGroupOf, altGroups, altLoggedM, altNumericFields, altSource, altSourceCodes, altVocab, altVocabFields, alt_units, alterationBusy, alterationCellSize, alterationReachLimit, setAlterationReachLimit, alterationSearchRadius, alterationTarget, paneHeader, runAlterationModel, setAltSource, setAlterationCellSize, setAlterationSearchRadius, setAlterationTarget, storeLayers, toolPane }) {
  if (toolPane !== "alteration") return null;
  const ar = alterationResult(implicitSurfaces), notLogged = alt_units.filter(isNotLogged), layered = (k) => (storeLayers[k] || []).length > 0;
  const other = altCustomLayers.length > 0 || altPointLayers.length > 0 || layered("vein"), choices = other || altNumericFields.length > 0 || altVocabFields.length > 0, lists = other || (choices && layered("litho")); // TASKS.csv #1574 — which log; vein: #2050
  const LAYERS = [["alt", altEmpty ? tr("Alteration (none logged)") : tr("Alteration")] /* #2540 (2) */, layered("vein") && ["vein", tr("Veins (a vein set as an envelope)")] /* #2050 */, layered("litho") && ["litho", tr("Lithology (a code set as an envelope)")] /* #2226 */, layered("weath") && ["weath", tr("Weathering (a code set as an envelope)")] /* #2529 */,
    ...altCustomLayers.map((c) => [`custom:${c.id}`, tr("{name} (custom layer)", { name: c.name })]), ...altPointLayers.map((c) => [`points:${c.id}`, tr("{name} (points)", { name: c.name })]) /* #4210 */].filter(Boolean);
  const levels = altVocab && [...new Map(altVocab.levels.map((l) => [l.rank, l])).values()].map((l) => [String(l.rank), altVocab.levels.filter((x) => x.rank === l.rank).map((x) => x.label).join(" / ")]);
  const pickField = (f) => { const v = altVocabFields.find((x) => x.field === f), at = v && v.levels[Math.min(1, v.levels.length - 1)]; setAltSource((s) => ({ ...s, field: f, vocab: !!v, min: v ? String(at.rank) : s.min, minLabel: v ? at.label : null })); };
  const onlyTip = tr("Only the intervals whose field is at or above this value become altered samples; the rest count as unaltered, which is what closes the halo.");
  // "Code", not "Assemblage": #1574 — a project's Alteration log holds oxidation forms. "mcode:<group>" (#3876): a group from Lithology is one unit, its rows by their effective code
  const codeName = alterationTarget ? alterationTarget.replace(/^mcode:/, "") : tr("Choose a code…");
  const code = (
    <PickBox label={tr("Code")} value={alterationTarget} short={codeName} onChange={setAlterationTarget}>
      <option value="">{tr("Choose a code…")}</option>
      {altPoint ? altSourceCodes.map((u) => <option key={u} value={u} disabled={!(altLoggedM.get(u) > 0)}>{tr("{code} ({n} ≥ {min})", { code: u, n: altLoggedM.get(u) || 0, min: altPoint.min })}</option>) /* #4210 */ : altSourceCodes.map((u) => (altLoggedM.get(u) > 0 ? <option key={u} value={u}>{altGroupOf.get(u) ? tr("{code} (in the group {group})", { code: u, group: altGroupOf.get(u) }) : u}</option> : <option key={u} value={u} disabled>{tr("{code} (no logged length)", { code: u })}</option>))}{/* #1421; #1740 — 'Unknown' is not an assemblage; #1574 — the chosen layer's codes */}
      {/* TASKS.csv #3876 (#3767) — from Lithology, a group is one unit ('mcode:<group>': its rows by their effective code, as the run reads a Modelling code) */}
      {altGroups.length > 0 && <optgroup label={tr("Groups")}>{altGroups.map((g) => <option key={g.name} value={`mcode:${g.name}`}>{g.name} [{g.codes.join("+")}]</option>)}</optgroup>}
    </PickBox>
  );
  const what = (<>
    {/* TASKS.csv #4210 — no source with a code: say why, as the neighbouring panes do */}
    {!altSourceCodes.length && !altPointLayers.length && <div style={muted}>{tr("No alteration log yet.")}</div>}
    {lists ? <Pair><PickBox label={tr("Layer")} name={tr("Alteration layer")} value={altSource.layer} options={LAYERS} onChange={(layer) => { setAltSource({ layer, field: "", min: "" }); setAlterationTarget(""); }} />{code}</Pair> : code}
    {altPoint && ( /* TASKS.csv #4210 — a reading at or above this value is altered, below it unaltered */
      <Pair><UnitBox label={tr("Altered from")} title={tr("At or above: altered. Below: unaltered.")} allowEmpty={false} value={altPoint.min} onChange={(v) => setAltSource((s) => ({ ...s, min: v == null ? "" : String(v) }))} /></Pair>
    )}
    {(altNumericFields.length > 0 || altVocabFields.length > 0) && (
      <div style={{ display: "grid", gridTemplateColumns: levels ? "repeat(2, minmax(0, 1fr))" : "minmax(0, 1fr) 64px", gap: 8, alignItems: "end" }}>
        <PickBox label={tr("Only where")} name={tr("Intensity field")} title={onlyTip} value={altSource.field} onChange={pickField}
          options={[["", tr("(no filter)")], ...altNumericFields.map((f) => [f, f]), ...altVocabFields.map((v) => [v.field, `${v.field} (${v.levels.map((l) => l.label).join(" / ")})`]) /* #2230 */]} />
        {levels ? <PickBox label="≥" name={tr("At least")} title={onlyTip} value={altSource.min} options={levels} onChange={(min, e) => { const label = e.target.selectedOptions[0]?.text || null; setAltSource((s) => ({ ...s, min, minLabel: label })); }} />
          : <UnitBox label="≥" aria-label={tr("At least")} title={onlyTip} value={altSource.min === "" || altSource.min == null ? null : altSource.min} disabled={!altSource.field} onChange={(v) => setAltSource((s) => ({ ...s, min: v == null ? "" : String(v) }))} />}
      </div>
    )}
    {altSource.layer === "alt" && choices && <Tick checked={!!altSource.unloggedZero} onChange={(on) => setAltSource((x) => ({ ...x, unloggedZero: on }))} title={`${tr("Count logged rock with no alteration row as unaltered")}. ${tr("For a log that records alteration only where seen: rock logged in Lithology between its rows counts as unaltered, closing the halo there. Off: that rock is unknown.")}`}>{tr("Count blanks as unaltered")}</Tick>}{/* #2380 */}
    {notLogged.length > 0 && <div style={muted} title={tr("Not offered: {v} (intervals with no assemblage logged).", { v: notLogged.map((u) => `"${u}"`).join(", ") })}>{tr("Not logged: {v}", { v: notLogged.join(", ") })}</div>}
  </>);
  return (<>
    {paneHeader("Alteration modelling", Droplets, "model", true /* #4070 */)}
    <StepPane id="alteration" label={tr("Alteration modelling")} column fold={ar && <b><bdi>{String(ar.target ?? "").replace(/^mcode:/, "")}</bdi></b>}
      steps={[
        { key: "code", label: tr("Code"), body: what },
        { key: "cell", label: tr("Cell size"), body: (<>
          <Pair>
            <UnitBox label={tr("Cell (m)")} title={tr("Grid cell size for the indicator interpolation. Empty = auto (about 1/8 of the search radius).")} min={0} value={auto(alterationCellSize)} placeholder={tr("auto")} onChange={(v) => setAlterationCellSize(v ?? 0)} />
            <UnitBox label={tr("Search (m)")} title={tr("Search radius for the indicator interpolation, and how far past the outermost altered sample the envelope may close. Empty = auto (about 1.2x the median hole spacing).")} min={0} value={auto(alterationSearchRadius)} placeholder={tr("auto")} onChange={(v) => setAlterationSearchRadius(v ?? 0)} />
          </Pair>
          <ReachLimit on={alterationReachLimit} set={setAlterationReachLimit} />{/* #5590 */}
        </>) },
      ]}
      needsMetres action={{ label: alterationBusy ? tr("Building the halo envelope…") : tr("Build halo"), onClick: () => runAlterationModel(alterationTarget, { unloggedZero: altSource.layer === "alt" && !!altSource.unloggedZero } /* #2380 */, altPoint ? { layer: altSource.layer, min: altPoint.min } /* #4210 */ : altSource.layer === "alt" && !altSource.field ? null : { layer: altSource.layer, field: altSource.field || null, min: altSource.field ? Number(altSource.min) : null, vocab: !!(altSource.field && altSource.vocab), minLabel: altSource.minLabel || null /* #2230 */ }), disabled: !alterationTarget || alterationBusy, icon: <Layers3 size={14} />,
        title: tr("Build a closed alteration-halo envelope from the logged intervals (runs in-app)") }}
      result={{ key: ar?.key ?? null, body: ar && <HaloFigures ar={ar} />, after: <ResultSquares surface={ar?.surface} panel={panel} /> }} />
  </>);
}
