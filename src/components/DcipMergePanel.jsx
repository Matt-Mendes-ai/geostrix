// TASKS.csv #640 — "interpolate the IP lines and merge them into a 3D voxel" (Matt, 2026-10-17). The inverted
// lines already in the project (their 3D block models) are merged into one block model between the lines;
// the method and its limits are in lib/sectionMerge.js's header. Runs in the estimation worker.
import React, { useMemo, useState } from "react";
import { useKeptPane, keptRef, scopeOf } from "../lib/keptState.js"; // TASKS.csv #5483
import { Play } from "./icons.js";
import { useStore } from "../lib/store.jsx";
import { sectionModelsByMethod, sectionSamples, suggestMergeRadius, mergeRequest, unstretchCells, betweenLines, percentile } from "../lib/sectionMerge.js";
import { runEstimation } from "../lib/estimationClient.js";
import { conductiveHotStops, spectrumStops } from "../lib/inversion.js";
import { version as APP_VERSION } from "../../package.json";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import CardPane from "./CardPane.jsx"; // TASKS.csv #5779
import { useStopped } from "./StoppedWhy.jsx";
import { PickBox, StepBox } from "./tileParts.jsx";

const KINDS = { ip: { label: "Chargeability", unit: "mV/V", property: "Chargeability (mV/V)", line: "IP" }, ipp: { label: "IP phase", unit: "mrad", property: "IP phase (mrad)", line: "IP phase" } /* TASKS.csv #4059 */, dc: { label: "Resistivity", unit: "ohm·m", property: "Resistivity (ohm·m)", line: "DC" } };
const num = (v) => (v === "" || v == null ? NaN : Number(v));

export default function DcipMergePanel() {
  const { voxelModels, addVoxelModelToTab, getProjectToken } = useStore();
  const byMethod = useMemo(() => sectionModelsByMethod(voxelModels), [voxelModels]);
  const kinds = Object.keys(KINDS).filter((k) => byMethod[k].length >= 2);
  const [kindPick, setKind] = useState("ip");
  const kind = kinds.includes(kindPick) ? kindPick : kinds[0];
  const [radius, setRadius] = useState("");
  const [cell, setCell] = useState("");
  const scope = scopeOf(getProjectToken()); // #5483 — the progress, Cancel and the message stay with the project
  const [busy, setBusy] = useKeptPane(scope, "dcipMerge.busy", null);
  const [msg, setMsg] = useKeptPane(scope, "dcipMerge.msg", null);
  const abortRef = keptRef(scope, "dcipMerge.abort");
  const samples = useMemo(() => (kind ? sectionSamples(byMethod[kind]) : null), [kind, byMethod]);
  const suggested = useMemo(() => (samples ? suggestMergeRadius(samples.points) : null), [samples]);
  // the lines' own cell size along the line (a line block is that long, and as thick as the cell across it)
  const lineCell = useMemo(() => {
    const c = kind && byMethod[kind][0]?.cells[0];
    const sizes = c ? [c.dx, c.dy].filter((v) => v > 0) : [];
    return sizes.length ? Math.round(Math.min(...sizes) * 10) / 10 : 25;
  }, [kind, byMethod]);

  // TASKS.csv #5973 — why it did not start, or ended with nothing (kept with the project, as the message is), over its button
  const none = !samples?.points.length || !samples.dz, radiusBox = { card: "merge", need: "radius" };
  const reasons = () => { const problems = []; if (none) problems.push({ text: tr("The lines have no cells above their support cut-off.") }); else if (!(num(radius) > 0 || suggested > 0)) problems.push({ text: tr("Enter a search radius (m)."), to: radiusBox }); return problems; };
  const why = useStopped("dcip-merge", { of: kind, quiet: busy != null, failed: msg && !msg.ok && { ...msg, at: msg }, reasons });

  if (!kinds.length) return <div className="tl-card cp-note">{tr("Needs two inverted lines in the project.")}</div>;

  const run = async () => {
    const K = KINDS[kind], models = byMethod[kind];
    const R = num(radius) > 0 ? num(radius) : suggested;
    const c = num(cell) > 0 ? num(cell) : lineCell;
    if (reasons().length) { setMsg(null); why.stop(); return; }
    why.clear();
    const token = getProjectToken();
    const req = mergeRequest(samples.points, { radius: R, cell: c, dz: samples.dz });
    const ctrl = new AbortController(); abortRef.current = ctrl;
    setMsg(null); setBusy(0);
    const t0 = performance.now();
    try {
      const est = await runEstimation("block", req.points, req.opts, { onProgress: (f) => setBusy(f), signal: ctrl.signal });
      const cells = betweenLines(unstretchCells(est.cells, req.stretch, kind), samples.points, R);
      if (!cells.length) { setMsg({ ok: false, text: tr("No blocks: no two lines are within {R} m of each other — try a larger radius.", { R }), to: radiusBox }); return; }
      const vals = cells.map((k) => k.value);
      const lo = percentile(vals, 0), hi = percentile(vals, 1), p98 = percentile(vals, 0.98);
      const names = models.map((m) => (m.name || "").replace(/^.*— (IP|DC) line /, "")).join(", ");
      const where = addVoxelModelToTab(token, {
        name: `${K.property} — ${K.line} lines merged (${models.length})`, property: K.property, method: `${kind}-merged`, merged: true, source: "simpeg",
        cells, colorMode: "continuous", stops: kind === "dc" ? conductiveHotStops(lo, hi) : spectrumStops(0, p98), threshold: lo, opacity: 0.85,
        params: {
          tool: "Merge of inverted 2D DC/IP lines (inverse-distance, between lines)", lines: names, lineCount: models.length,
          samples: samples.points.length, method: kind === "dc" ? "IDW (power 2) on log10 resistivity" : "IDW (power 2)",
          searchRadiusM: R, searchRadiusSource: num(radius) > 0 ? "entered by user" : "suggested from the line spacing", verticalSearchM: +(R / req.stretch).toFixed(1),
          blockM: { dx: req.cell, dy: req.cell, dz: samples.dz }, blocks: cells.length,
          rule: "A block is kept only within the search radius of at least two lines and where the lines see at its depth (support cut-off), and its value uses samples from at least two lines (up to 8 per line, #664); nothing is extrapolated beyond the outer lines.",
          interpretation: "An interpolation between 2.5D sections, each of which assumes the ground does not change across its line: between lines it is a guide, not a 3D inversion.",
          generatedAt: new Date().toISOString(), app: APP_VERSION, seconds: Math.round((performance.now() - t0) / 1000),
        },
      });
      setMsg({ ok: true, text: tr("{cells} blocks of {cell} m from {models} lines ({names}), search {R} m across and {v} m vertically.{v3}", { cells: cells.length.toLocaleString(), cell: req.cell, models: models.length, names, R, v: Math.round(R / req.stretch), v3: where === "tab" ? tr(" Added to the project it was started in.") : where === "gone" ? tr(" That project was closed — nothing was added.") : "" }) });
    } catch (e) {
      setMsg(e.cancelled ? { ok: true, text: tr("Cancelled.") } : { ok: false, text: e.message });
    } finally { setBusy(null); abortRef.current = null; }
  };

  const card = (<>
    <div className="cp-note">{tr("Interpolates inverted lines into one block model where two or more are within the radius: a guide, not a 3D inversion.")}</div>
    {kinds.length > 1
      ? <PickBox label={tr("Property")} name={tr("Property to merge")} value={kind} onChange={setKind} options={kinds.map((k) => [k, tr("{kind} ({n} lines)", { kind: tr(KINDS[k].label), n: byMethod[k].length })])} />
      : <div>{tr("{kind}: {n} inverted lines.", { kind: tr(KINDS[kind].label), n: byMethod[kind].length })}</div>}
    <div className="tl-two" data-need="radius">
      <StepBox allowEmpty label={tr("Search radius (m)")} name={tr("Merge search radius")} title={tr("How far a block takes values from a line. Suggested: to the next line, so blocks between use both.")} min={1} value={radius} placeholder={suggested ? String(suggested) : ""} onChange={(v) => setRadius(v == null ? "" : String(v))} />
      <StepBox allowEmpty label={tr("Block size (m)")} name={tr("Merge block size")} title={tr("In plan; the height is the lines' own.")} min={1} value={cell} placeholder={String(lineCell)} onChange={(v) => setCell(v == null ? "" : String(v))} />
    </div>
  </>);
  return (
    <CardPane id="dcip-merge" label={tr("Merge lines into 3D")} message={msg?.ok ? { text: msg.text, level: "info" } : null} fineTune={why.shown}
      steps={[{ key: "merge", label: tr("Merge"), head: false, body: card }]}
      action={{ label: busy != null ? tr("Merging… {v}%", { v: Math.round(busy * 100) }) : tr("Merge {label} lines", { label: tr(KINDS[kind].label).replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase()) }), onClick: run, disabled: busy != null, icon: <Play size={14} /> }}
      after={busy != null && <button type="button" className="gs-btn gs-btn--block" onClick={() => abortRef.current?.abort()}>{tr("Cancel")}</button>} />
  );
}
