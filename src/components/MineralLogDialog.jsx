// TASKS.csv #5677 — a core scanner's mineral table (lib/mineralLog/table.js) averaged down a hole and added as an ordinary custom interval layer. One page:
// the hole (such a table names none), the length to average over, the minerals to keep apart, and what is left out. The readings stay in the user's file.
// TASKS.csv #5779 (group 13, as Matt approved) — a bar beside each per cent, the numbers as chips, and one line for everything left out.
import React, { useEffect, useMemo, useState } from "react";
import StepDialog, { stepDialogStyles as S } from "./StepDialog.jsx";
import { t as tr } from "../lib/i18n.js";
import { useStore } from "../lib/store.jsx";
import { readMineralFile } from "../lib/mineralLog/client.js";
import DepthUnit from "./DepthUnit.jsx";
import LeftOut from "./LeftOut.jsx";
import { Field } from "./toolParts.jsx";
import { tableFeet } from "../lib/depthUnit.js"; // TASKS.csv #5748
import { byCount, startKept } from "../lib/mineralLog/table.js";
import { arrMax } from "../lib/arrayStats.js";
import { rowAt } from "../lib/layerColumns.js"; // a big log is held as columns: its first row only
import { rowsRefOf } from "../lib/tableFields.js";
import { averageReadings, intervalsOf, isMineralLog, withMineralLog, LAYER, OTHER, NO_MINERAL } from "../lib/mineralLog/average.js";

const LENGTHS = [0.5, 1, 2, 5], BELOW_ASK = 0.05;
const field = { ...S.input, width: "auto", minWidth: 0, minHeight: 32 };
const pct = (v) => (v > 0 && v < 0.001 ? "<0.1" : (100 * v).toFixed(1));

export default function MineralLogDialog({ file, onClose }) {
  const { collars = [], assays = [], customLayers = [], setCustomLayers } = useStore();
  const [t, setT] = useState(null), [error, setError] = useState(null);
  const [holeId, setHoleId] = useState(""), [feet, setFeet] = useState(false), [anyway, setAnyway] = useState(false);
  const [over, setOver] = useState("1"), [typed, setTyped] = useState("");
  const [kept, setKept] = useState(null), [into, setInto] = useState(null);

  useEffect(() => {
    let live = true;
    readMineralFile(file).then((r) => {
      if (!live) return;
      if (r.refused) setError(r.refused === "depth" ? tr("No depths in this table") : tr("Not a mineral table"));
      else { setT(r); setKept(startKept(r)); setFeet(tableFeet([r.depthName], [r.depthUnit], [0])); }
    }).catch((err) => live && setError(err.message));
    return () => { live = false; };
  }, [file]);

  const logs = useMemo(() => customLayers.filter((l) => isMineralLog(rowAt(rowsRefOf(l) || [], 0))), [customLayers]);
  const minerals = useMemo(() => (t ? byCount(t) : []), [t]);
  const method = t ? t.methods.find(Boolean) : "";
  const name = `${LAYER}${method.replace(/ mineral$/i, "") || file.name.replace(/\.[^.]+$/, "")}`; // project data: English
  const same = logs.find((l) => l.name === name); // the same sensor and method: one layer for every hole
  const target = into ?? same?.id ?? "";
  const length = over === "assays" ? null : over === "typed" ? Number(typed) : Number(over);
  const hasAssays = useMemo(() => (t?.holes ? assays.length > 0 : !!holeId && intervalsOf(assays, holeId).length > 0), [t, assays, holeId]);
  const out = useMemo(() => (t && kept && (t.holes || holeId) && (length === null || length >= 0.05) ? averageReadings(t, { holeId, kept, length, assays, feet, collars }) : null), [t, kept, holeId, length, assays, feet, collars]);
  const total = t?.mid.length || 0, ask = !!out && out.below > BELOW_ASK * total;
  const holes = out ? new Set(out.rows.map((r) => r.hole_id)) : new Set();
  const old = logs.find((l) => l.id === target), replaces = old ? [...holes].filter((h) => old.rows.some((r) => r.hole_id === h)) : [];

  const add = () => { setCustomLayers((p) => withMineralLog(p, { rows: out.rows, name, into: target || null })); onClose(); };
  const toggle = (m) => setKept((p) => { const n = new Set(p); if (!n.delete(m)) n.add(m); return new Set(minerals.map((x) => x.name).filter((x) => n.has(x))); });
  const shareOf = (wanted) => (t && kept ? minerals.reduce((s, m) => s + (kept.has(m.name) === wanted ? m.share : 0), 0) : 0);
  const skipped = t ? t.names.filter((n, i) => t.none[i]) : [];

  const most = Math.max(arrMax(minerals.map((m) => m.share)), 1e-9);
  const render = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: 1, minWidth: 0 }} data-mineral-log="">
      <div style={{ fontSize: "var(--font-size-base)", overflowWrap: "anywhere" }}>{file.name}</div>
      {!t && !error && <div style={S.note} role="status">{tr("Reading…")}</div>}
      {!collars.length && <div style={S.warn}>{tr("Import collars first")}</div>}
      {t && kept && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
          {!t.holes && <Field label={tr("Hole")}><select data-ml-hole="" value={holeId} onChange={(e) => { setHoleId(e.target.value); setAnyway(false); }} style={field}><option value="">{tr("Choose…")}</option>{collars.map((c) => <option key={c.hole_id} value={c.hole_id}>{c.hole_id}</option>)}</select></Field>}
          <DepthUnit feet={feet} onChange={(v) => { setFeet(v); setAnyway(false); }} />
          <Field label={tr("Average over")}><span style={{ display: "flex", gap: 6 }}><select data-ml-length="" value={over} onChange={(e) => setOver(e.target.value)} style={field}>{LENGTHS.map((l) => <option key={l} value={String(l)}>{`${l} m`}</option>)}{(hasAssays || over === "assays") && <option value="assays">{tr("Assay intervals")}</option>}<option value="typed">{tr("Other…")}</option></select>{over === "typed" && <input type="number" min="0.05" step="0.05" value={typed} aria-label={tr("Average over")} onChange={(e) => setTyped(e.target.value)} style={{ ...field, width: 80 }} />}</span></Field>
          {logs.length > 0 && <Field label={tr("Layer")}><select data-ml-into="" value={target} onChange={(e) => setInto(e.target.value)} style={field}><option value="">{tr("New layer")}</option>{logs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>}
        </div>
      )}
      {t && kept && (
        <fieldset style={{ border: "none", padding: 0, margin: 0, minWidth: 0 }}>
          <legend style={{ padding: 0, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Minerals, % of readings")}</legend>
          <div style={{ maxHeight: 220, overflow: "auto", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", columnGap: 26, fontSize: "var(--font-size-sm)" }}>
            {minerals.map((m) => <label key={m.name} style={{ display: "flex", gap: 7, alignItems: "center", minHeight: 21 }}><input type="checkbox" checked={kept.has(m.name)} onChange={() => toggle(m.name)} /><span style={{ flex: "1 1 0", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={m.name}>{m.name}</span>
              <span aria-hidden="true" data-ml-bar="" style={{ flex: "1.3 1 0", height: 7, borderRadius: 4, background: "var(--color-bg-subtle)", overflow: "hidden" }}><span style={{ display: "block", height: "100%", width: `${Math.max(0.7, (100 * m.share) / most)}%`, background: "#8fb0d9" }} /></span>
              <bdi dir="ltr" style={{ minWidth: 38, textAlign: "end", color: "var(--color-text-secondary)" }}>{pct(m.share)}</bdi></label>)}
          </div>
          <div style={S.note}>{shareOf(false) > 0 && <>{tr(OTHER)}: {minerals.length - kept.size}. </>}{skipped.length > 0 && <span title={skipped.join(", ")}>{tr(NO_MINERAL)}: {skipped.slice(0, 3).join(", ")}{skipped.length > 3 ? "…" : ""}</span>}</div>
        </fieldset>
      )}
      {total > 0 && (
        <div role="status" data-ml-summary="" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7, fontSize: "var(--font-size-sm)" }}>
            <span className="ge-stat">{tr("Readings")} <b>{total.toLocaleString()}</b></span>
            {out && <><span className="ge-stat">{tr("Lengths")} <b>{out.rows.length.toLocaleString()}</b></span><span className="ge-stat">{tr("Readings per length")} <b>{tr("about {n}", { n: out.median })}</b></span></>}
          </div>
          {out && <LeftOut data-ml-left="" reasons={[[tr("past the end of hole"), out.below], [tr("no such hole"), out.noHole, out.unknown], [tr("no depth"), t.noDepth], [tr("outside the assay intervals"), out.between]]}>
            {ask && <label style={{ display: "block", marginTop: 3 }}><input type="checkbox" data-ml-anyway="" checked={anyway} onChange={(e) => setAnyway(e.target.checked)} /> {tr("Hole and unit are right")}</label>}
          </LeftOut>}
          {out?.unchecked.length > 0 && <div style={S.note}>{tr("No hole length to check against")}</div>}
          {replaces.length > 0 && <div style={S.note}>{tr("Replaces {list}", { list: replaces.slice(0, 5).join(", ") + (replaces.length > 5 ? "…" : "") })}</div>}
        </div>
      )}
    </div>
  );
  const primary = { label: tr("Add"), disabled: !out?.rows.length || (ask && !anyway), onClick: add, attrs: { "data-ml-add": "" } };
  return <StepDialog asks inlineHint title={tr("Mineral log")} onClose={onClose} steps={[{ key: "mineral-log", label: tr("Mineral log"), render, primary }]} at={0} onAt={() => {}} error={error} zIndex={80} width="min(760px, 95vw)" />;
}
