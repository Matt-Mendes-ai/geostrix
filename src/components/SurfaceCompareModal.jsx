import React, { useMemo, useState } from "react";
import { buildMeshQuery, closestPointOnMesh } from "../lib/meshQuery.js";
import { computeMeshVolume } from "../lib/volumetrics.js";
import { validateSolidAsync } from "../lib/solidValidateClient.js";
import { buildLineages, compareSurfaceGeometry, diffParams, editDisclosure } from "../lib/surfaceVersions.js";
import { saveFile } from "../lib/desktop.js";
import { toCsv, FORMULA_LEAD } from "../lib/tabular.js"; // TASKS.csv #1082
import { surfaceCompareRows } from "../lib/tableExports.js"; // TASKS.csv #1083
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import StepDialog, { stepDialogStyles } from "./StepDialog.jsx"; // TASKS.csv #4073
import { MoreMenu } from "./toolParts.jsx"; // TASKS.csv #5779
import MoreFold from "./MoreFold.jsx";
import { fig } from "../lib/metreUnits.js"; // TASKS.csv #5334
import { volumeWithheld } from "../lib/paneSteps.js"; // TASKS.csv #5720
import { withheldLine } from "../lib/withoutFigures.js";
import { withoutVolume } from "../lib/solidCrossing.js";
import { besideGrade, comparedRows, inOneUnit, toolWord } from "../lib/paramRows.js"; // TASKS.csv #5893
import { localStamp } from "../lib/localDate.js"; // TASKS.csv #5871

const settingsOf = (s) => (volumeWithheld(s) ? withoutVolume(s.params) : s.params); // #5720: no volume in the table of settings either

// TASKS.csv #93 — COMPARE TWO VERSIONS OF A SURFACE.
//
// The #93 row asked for "a side-by-side or overlay compare view". This is deliberately BOTH, with the
// weight on the numbers rather than the picture:
//
//   * A QUANTITATIVE DIFF is the primary output — volume delta, surface-to-surface separation
//     (mean/median/p95/max, both directions), watertightness, connected-body count, and the list of
//     parameters that actually changed between the two runs. Two grade shells at 0.3 vs 0.5 g/t look
//     almost identical when overlaid and orbited; "+412,000 m3, mean separation 6.8 m, max 41 m, and
//     the only setting you changed was the cutoff" is the answer a geologist can act on. It is also
//     far cheaper to render than a second scene.
//   * THE OVERLAY IS ONE BUTTON, not a second viewport. Both versions are already real meshes in the
//     one scene (see surfaceVersions.js on why the storage shape keeps them that way), so "show both
//     in contrasting colours" costs two material writes — no second renderer, no second camera, no
//     extra draw-call budget on the modest hardware this app targets. A true split-screen viewport
//     would double the per-frame cost of the heaviest part of the app, which is the wrong trade here.
//
// HONESTY (TASKS.csv "Resource estimation (QP review)" precedent). A version is a RECORD OF A RUN.
// Nothing here says either version is correct, closer to reality, or better supported by the data —
// only what changed between them. "Accept" marks which one the user is working from; it is a label,
// not a validation, and the wording in the UI says so.
//
// HAND EDITS (#145) ARE DISCLOSED FIRST. If either side was sculpted after generation, the difference
// below is not attributable to the parameter change alone. The export provenance already leads with
// that disclosure; so does this dialog, above the numbers rather than in a footnote.
// TASKS.csv #4073, #5779 (approved as drawn, 2026-12-27) — on the shared StepDialog, one screen: A and B pre-filled with the lineage's last two runs, the hand-edit disclosure and the
// settings that changed (free), the runs' results in a fold; Compare geometry adds the numbers, and the overlay is then the gold button. Another version clears them.
export default function SurfaceCompareModal({
  surfaces = [], getMesh, onOverlay, onClearOverlay, onAccept, initialId = null, onClose,
}) {
  const { lineages, byId } = useMemo(() => buildLineages(surfaces), [surfaces]);
  // Default to the lineage the user opened this from, if it has more than one version in it.
  const initialLineage = useMemo(() => {
    const hit = initialId ? byId.get(initialId) : null;
    if (hit && hit.lineage.length > 1) return hit.lineage;
    return lineages.find((l) => l.length > 1) || null;
  }, [initialId, byId, lineages]);

  const [lineageRootId, setLineageRootId] = useState(initialLineage ? initialLineage[0].id : "");
  const lineage = useMemo(() => {
    const l = lineages.find((x) => x[0].id === lineageRootId);
    return l || initialLineage || [];
  }, [lineages, lineageRootId, initialLineage]);

  const [aId, setAId] = useState(() => (initialLineage && initialLineage.length > 1 ? initialLineage[initialLineage.length - 2].id : ""));
  const [bId, setBId] = useState(() => (initialLineage && initialLineage.length > 1 ? initialLineage[initialLineage.length - 1].id : ""));
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const surfA = lineage.find((s) => s.id === aId) || null;
  const surfB = lineage.find((s) => s.id === bId) || null;

  // Parameter diff and hand-edit disclosure are free (no geometry touched), so they render immediately
  // on selection; only the geometry diff waits for the button.
  const one = useMemo(() => (surfA && surfB ? inOneUnit(settingsOf(surfA), settingsOf(surfB)) : null), [surfA, surfB]); // #5779: the cut-offs in the unit of the names
  const paramDiff = useMemo(() => one && diffParams(one.a, one.b), [one]);
  const inWords = paramDiff && comparedRows(one, paramDiff); // the CSV keeps the keys
  const edits = useMemo(() => (surfA && surfB ? editDisclosure(surfA, surfB) : null), [surfA, surfB]);

  // Deliberately NOT a useMemo that fires on selection. Building two BVHs over ~50k triangles each and
  // running tens of thousands of exact closest-point queries costs a few hundred milliseconds; doing
  // that on every dropdown change would make the dialog feel broken on the hardware this app targets.
  // Performance is priority #1 — so the user asks for it, once, and gets a progress state while it runs.
  const runCompare = () => {
    if (!surfA || !surfB || busy) return;
    setError(null);
    setBusy(true);
    // Yield a frame so the "Comparing…" label paints before the synchronous work blocks the thread.
    setTimeout(async () => {
      try {
        const ma = getMesh?.(surfA.id), mb = getMesh?.(surfB.id);
        if (!ma?.positions || !mb?.positions) throw new Error(tr("one of these versions has no mesh in the scene"));
        const r = compareSurfaceGeometry(ma, mb, { buildMeshQuery, closestPointOnMesh, computeMeshVolume }, { surfaces: [surfA, surfB] });
        // #5504 — no volume for a version whose surfaces cross
        const crossing = r?.bothClosed && (await Promise.all([ma, mb].map((m) => validateSolidAsync(m.positions, m.indices)))).some((v) => v.selfIntersectingPairs > 0);
        setResult(r ? { ...r, ...(crossing ? { bothClosed: false, crossing } : {}) } : null);
      } catch (e) {
        setError(tr("Couldn’t compare: {error}", { error: e.message || String(e) }));
        setResult(null);
      }
      setBusy(false);
    }, 30);
  };

  const withheld = volumeWithheld(surfA) || volumeWithheld(surfB); // #5720
  const fmt = (v, d = 2) => (v == null || !Number.isFinite(v) ? "—" : v.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }));
  const fmt0 = (v) => (v == null || !Number.isFinite(v) ? "—" : Math.round(v).toLocaleString());

  // TASKS.csv #1082 (review #1016) — rows of cells written by Papa (tabular.toCsv): the hand-built lines did not double
  // the quotes inside a parameter value (mapModel.order ["Andesite","Tuff"] split into 6 fields)
  const exportCsv = () => {
    if (!surfA || !surfB) return;
    const rows = surfaceCompareRows({ nameA: surfA.name, nameB: surfB.name, exported: localStamp(), editsMessage: edits?.message, result, paramDiff, beside: (key) => besideGrade(key, one), withheld: [withheldLine(surfA), withheldLine(surfB)] }); // #1083 — rows in lib, tested
    saveFile({
      suggestedName: `version_compare_${(surfB.name || "surface").replace(/[^a-z0-9_-]+/gi, "_").toLowerCase()}.csv`,
      filters: [{ name: "CSV", extensions: ["csv"] }],
      content: toCsv(rows, { escapeFormulae: FORMULA_LEAD }), encoding: "text",
    });
  };

  const multiVersionLineages = lineages.filter((l) => l.length > 1);
  const heading = tr("Compare model versions");
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-accent-dark)", marginBottom: 6, cursor: "pointer" }}>{tr("How it works")}</summary>
      <div style={note}><b>{tr("Parameters that changed")}</b> {tr("Read straight from each run’s own stored parameter block — the same record every mesh export stamps into its file. Costs nothing to compute.")}</div>
      <div style={note}><b>{tr("Geometry")}</b> {tr("Exact point-to-triangle distance (not nearest-vertex), measured both ways, since one way misses what only the other version has. The maximum is a")}{" "}{tr("lower bound")}{" "}{tr("on the true worst case: distances are measured from mesh vertices, so a bulge inside a large triangle with no vertex on it is missed.")}</div>
      <div style={note}><b>{tr("Accept A")} / {tr("Accept B")}</b> {tr("Accepting a version marks it as the one you are working from and hides the others in this lineage — it does")}{" "}{tr("not")}{" "}{tr("delete them, nor say the accepted run is correct. Nothing here checks either version against the ground; it reports what differs between two runs.")}</div>
    </details>
  );
  if (multiVersionLineages.length === 0) {
    return <StepDialog title={heading} onClose={onClose} help={help} width="min(600px, 96vw)" at={0} onAt={() => {}}
      steps={[{ key: "none", label: heading, render: () => <div style={{ ...note, maxWidth: 560 }}>{tr("No surface has more than one version yet. Re-run a modelling tool with different parameters, then open the new surface (3D Modelling › Model, More, Versions) and set")}{" "}<em>{tr("“New version of…”")}</em>{" "}{tr("to the run it replaces. Both runs stay in the project; the link only records that one descends from the other.")}</div>, primary: { label: tr("Close"), onClick: onClose } }]} />;
  }
  const same = surfA && surfB && surfA.id === surfB.id;
  const pick = (set) => (e) => { set(e.target.value); setResult(null); setError(null); };
  const screen = (
    <div style={{ flex: "1 1 100%", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
        {multiVersionLineages.length > 1 && <label style={rowLabel}>{tr("Lineage")}<select
            value={lineage[0]?.id || ""} disabled={busy}
            onChange={(e) => {
              const l = lineages.find((x) => x[0].id === e.target.value) || [];
              setLineageRootId(e.target.value);
              setAId(l.length > 1 ? l[l.length - 2].id : "");
              setBId(l.length > 1 ? l[l.length - 1].id : "");
              setResult(null);
            }}
            style={{ ...sel, minWidth: 240 }}
          >
            {multiVersionLineages.map((l) => (
              <option key={l[0].id} value={l[0].id}>{tr("{name} — {l} versions", { name: l[0].name, l: l.length })}</option>
            ))}
          </select>
        </label>}
        <label style={rowLabel}>{tr("Version A (older)")}<select value={aId} disabled={busy} onChange={pick(setAId)} style={{ ...sel, width: 220 }}>
            {lineage.map((s, i) => <option key={s.id} value={s.id}>v{i + 1} · {s.name}</option>)}
          </select>
        </label>
        <label style={rowLabel}>{tr("Version B (newer)")}<select value={bId} disabled={busy} onChange={pick(setBId)} style={{ ...sel, width: 220 }}>
            {lineage.map((s, i) => <option key={s.id} value={s.id}>v{i + 1} · {s.name}</option>)}
          </select>
        </label>
      </div>
      {/* HAND-EDIT DISCLOSURE — above the numbers, never below them. */}
      {edits?.message && (
        <div style={warn}>
          <strong>{tr("Hand-edited after generation.")}</strong> {edits.message}
          {edits.a.volumeDeltaM3 != null && <div style={{ marginTop: 4 }}>{tr("Older version’s sculpting changed its enclosed volume by {v}{v2} m³.", { v: edits.a.volumeDeltaM3 >= 0 ? "+" : "", v2: fig(fmt0(edits.a.volumeDeltaM3)) })}</div>}
          {edits.b.volumeDeltaM3 != null && <div style={{ marginTop: 4 }}>{tr("Newer version’s sculpting changed its enclosed volume by {v}{v2} m³.", { v: edits.b.volumeDeltaM3 >= 0 ? "+" : "", v2: fig(fmt0(edits.b.volumeDeltaM3)) })}</div>}
        </div>
      )}
      {paramDiff && !paramDiff.sameTool && (
        <div style={warn}>{tr("These two were produced by")}{" "}<strong>{tr("different tools")}</strong>{" "}{tr("({v} vs {v2}). They can still be compared geometrically, but “what changed” below lists two different sets of parameters, not a settings diff.", { v: toolWord(paramDiff.toolA || tr("unknown")), v2: toolWord(paramDiff.toolB|| tr("unknown")) })}</div>
      )}
      {result && (<>
        {result.identical && <div style={good}>{tr("These two meshes are")}{" "}<strong>{tr("geometrically identical")}</strong>{" "}{tr("— same triangle count and zero separation everywhere. Whatever changed between the runs did not move the surface.")}</div>}
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", fontSize: "var(--font-size-sm)" }}>
          {withheld ? stat(tr("Volume change"), tr("Withheld"), { amber: true }) : result.bothClosed && stat(tr("Volume change"), `${fig(`${result.volumeDeltaM3 >= 0 ? "+" : ""}${fmt0(result.volumeDeltaM3)}`)} m³${result.volumeDeltaPct != null ? ` (${result.volumeDeltaPct >= 0 ? "+" : ""}${fmt(result.volumeDeltaPct, 1)}%)` : ""}`)}
          {stat(tr("Mean separation"), `${fmt(result.meanSeparationM)} m`)}
          {stat(tr("Largest separation"), `${result.identical ? "" : "≥ "}${fmt(result.maxSeparationM)} m`, { title: tr("lower bound") })}
        </div>
        {withheld ? null : result.bothClosed ? <div style={note}>{tr("Exploration target volume only — not a Mineral Resource, in either version.")}</div>
          : result.crossing ? <div style={warn}>{tr("Surfaces cross.")}</div> : <div style={warn}>{tr("At least one version is an")}{" "}<strong>{tr("open surface")}</strong>{" "}{tr("(a draped contact, fault plane, or shell clipped by a domain or grid edge), so there is no volume difference.")}</div>}
      </>)}
      <div style={result ? { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(400px, 100%), 1fr))", gap: 24, alignItems: "start" } : { maxWidth: 560 }}>
        {/* ---------- WHAT CHANGED IN THE PARAMETERS (free — every run stores its own block) ---------- */}
        <div style={column}>
          <div style={head}>{tr("Parameters that changed")}</div>
          {!paramDiff ? <div style={note}>{tr("Select two versions.")}</div> : (
            <>
              {inWords.changed.length + inWords.more === 0 ? (
                <div style={note}>{tr("No recorded setting differs between these two runs{v}. If the geometry still differs, the inputs did: the drillhole data, a domain or an excluded intercept.", { v: paramDiff.unchangedCount ? ` (${paramDiff.unchangedCount} compared)` : "" })}</div>
              ) : (
                <table style={tbl}>
                  <thead><tr><th style={{ ...th, textAlign: "start" }}>{tr("Setting")}</th><th style={th}>A</th><th style={th}>B</th></tr></thead>
                  <tbody>
                    {inWords.changed.map((c) => <tr key={c.key}><td style={name}>{c.label}</td><td style={value}>{c.a ?? tr("not recorded")}</td><td style={value}>{c.b ?? tr("not recorded")}</td></tr>)}
                    {inWords.more > 0 && <tr><td style={name} colSpan={3}>{tr("{n} more differ.", { n: inWords.more })}</td></tr>}
                  </tbody>
                </table>
              )}
              {inWords.results.length + inWords.moreResults > 0 && (
                <MoreFold summary={tr("Results that changed… ({n})", { n: inWords.results.length + inWords.moreResults })} style={{ marginBottom: 0, marginTop: 6 }}>
                  <table style={tbl}>
                    <tbody>
                      {inWords.results.map((c) => <tr key={c.key}><td style={name}>{c.label}</td><td style={value}>{c.a ?? "—"}</td><td style={value}>{c.b ?? "—"}</td></tr>)}
                      {inWords.moreResults > 0 && <tr><td style={name} colSpan={3}>{tr("{n} more differ.", { n: inWords.moreResults })}</td></tr>}
                    </tbody>
                  </table>
                </MoreFold>
              )}
            </>
          )}
        </div>
        {result && (
          <div style={column}>
            <div style={head}>{tr("How far the surface moved")}</div>
            <table style={tbl}>
              <thead><tr><th style={{ ...th, textAlign: "start" }}>{tr("Direction")}</th><th style={th}>{tr("mean")}</th><th style={th}>{tr("median")}</th><th style={th}>p95</th><th style={th}>{tr("max")}</th></tr></thead>
              <tbody>
                {[["B → A", result.bToA], ["A → B", result.aToB]].map(([way, d]) => d && <tr key={way}><td style={name}><bdi dir="ltr">{way}</bdi></td>{[d.meanM, d.medianM, d.p95M, d.maxM].map((v, i) => <td key={i} style={td}><bdi dir="ltr">{fmt(v)} m</bdi></td>)}</tr>)}
              </tbody>
            </table>
            {result.sampledOnly && <div style={note}>{tr("Measured from {a} of {an} vertices on A and {b} of {bn} on B: the maximum is a lower bound.", { a: result.aToB?.sampled.toLocaleString(), an: result.aToB?.totalVertices.toLocaleString(), b: result.bToA?.sampled.toLocaleString(), bn: result.bToA?.totalVertices.toLocaleString() })}</div>}
            <div style={{ ...head, marginTop: 8 }}>{tr("Geometry")}</div>
            <table style={tbl}>
              <thead><tr><th style={th}></th><th style={th}>{tr("A (older)")}</th><th style={th}>{tr("B (newer)")}</th></tr></thead>
              <tbody>
                {[[tr("Vertices"), (g) => g.vertexCount.toLocaleString()], [tr("Triangles"), (g) => g.triangleCount.toLocaleString()],
                  [tr("Watertight"), (g) => (g.watertight ? tr("yes") : tr("no ({openEdgeCount} open edges)", { openEdgeCount: g.openEdgeCount }))], [tr("Separate bodies"), (g) => g.componentCount ?? "—"],
                  ...(result.bothClosed && !withheld ? [[tr("Enclosed volume"), (g) => <bdi dir="ltr">{fig(fmt0(g.volumeM3))} m³</bdi>]] : [])].map(([l, of]) => <tr key={l}><td style={name}>{l}</td><td style={td}>{of(result.a)}</td><td style={td}>{of(result.b)}</td></tr>)}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
  const accepts = [[surfA, tr("Accept A"), () => onAccept?.(surfA.id)], [surfB, tr("Accept B"), () => onAccept?.(surfB.id)]];
  const step = {
    key: "compare", label: heading, bodyStyle: { minHeight: 0 }, render: () => screen, hint: same ? tr("Pick two different versions.") : "",
    footer: result && surfA && surfB && (<>
      <MoreMenu title={tr("More")} end>
        <button type="button" onClick={() => onClearOverlay?.()} className="gs-btn" title={tr("Put the compared surfaces back to their own colours.")}>{tr("Reset colours")}</button>
        <button type="button" onClick={exportCsv} className="gs-btn">{tr("Export CSV")}</button>
      </MoreMenu>
      {accepts.map(([s, l, go]) => <button key={l} type="button" onClick={go} className="gs-btn" style={{ flexShrink: 0 }} title={tr("Mark \"{name}\" as the accepted version of this lineage", { name: s.name })}>{l}</button>)}
    </>),
    primary: result ? { label: tr("Overlay both in the 3D view"), onClick: () => surfA && surfB && onOverlay?.(surfA.id, surfB.id), title: tr("Show both versions in the 3D view in contrasting colours (older grey-blue, newer orange) and hide the rest of the lineage.") }
      : { label: busy ? tr("Comparing…") : tr("Compare geometry"), onClick: runCompare, disabled: !surfA || !surfB || same }, // not off while it works: the keyboard fell to the page behind
  };
  return <StepDialog title={heading} onClose={onClose} steps={[step]} at={0} onAt={() => {}} inlineHint cancelLabel={tr("Close")} help={help} error={error} width="min(1100px, 96vw)" />;
}

const stat = (label, v, { title, amber = false } = {}) => <span className="ge-stat" title={title} style={amber ? { background: "var(--color-warn-bg)", borderColor: "var(--color-warn-border)", color: "var(--color-warn-text)" } : undefined}>{label} <b><bdi>{v}</bdi></b></span>;
const { note, warn } = stepDialogStyles;
const good = { padding: "6px 10px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-success-border)", borderRadius: 6, fontSize: "var(--font-size-sm)", color: "var(--color-success-fg)" }; // success-bg is the dark-theme green (light text only)
const rowLabel = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", display: "flex", flexDirection: "column", gap: 3 };
const sel = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "5px 6px", color: "var(--color-text)", fontSize: "var(--font-size-sm)" };
const tbl = { width: "100%", borderCollapse: "collapse", fontSize: "var(--font-size-sm)" };
const line = "1px solid var(--color-border-light)", cell = { padding: "4px 9px", borderBottom: line, color: "var(--color-text)", textAlign: "end" };
const th = { ...cell, color: "var(--color-text-secondary)", fontWeight: 600 }, td = { ...cell, whiteSpace: "nowrap" }, name = { ...cell, textAlign: "start" }, value = { ...cell, overflowWrap: "anywhere" };
const head = { fontWeight: 600, fontSize: "var(--font-size-base)" }, column = { display: "flex", flexDirection: "column", gap: 4, minWidth: 0 };
