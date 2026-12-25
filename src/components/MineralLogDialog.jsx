// TASKS.csv #5677 — a core scanner's mineral table (lib/mineralLog/table.js) averaged down a hole and added as an ordinary custom interval layer. One page:
// the hole (such a table names none), the length to average over, the minerals to keep apart, and what is left out. The readings stay in the user's file.
import React, { useEffect, useMemo, useState } from "react";
import StepDialog, { stepDialogStyles as S } from "./StepDialog.jsx";
import { t as tr } from "../lib/i18n.js";
import { useStore } from "../lib/store.jsx";
import { readMineralFile } from "../lib/mineralLog/client.js";
import { byCount, startKept } from "../lib/mineralLog/table.js";
import { rowAt } from "../lib/layerColumns.js"; // a big log is held as columns: its first row only
import { rowsRefOf } from "../lib/tableFields.js";
import { averageReadings, intervalsOf, isMineralLog, withMineralLog, LAYER, OTHER, NO_MINERAL } from "../lib/mineralLog/average.js";

const LENGTHS = [0.5, 1, 2, 5], BELOW_ASK = 0.05;
const field = { ...S.input, width: "auto", minWidth: 0 };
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
      else { setT(r); setKept(startKept(r)); }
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
  const shareOf = (wanted) => (t ? minerals.reduce((s, m) => s + (kept.has(m.name) === wanted ? m.share : 0), 0) : 0);
  const labelled = (label, node, title) => <label style={{ display: "flex", flexDirection: "column", gap: 2 }} title={title}><span style={S.label}>{label}</span>{node}</label>;
  const skipped = t ? t.names.filter((n, i) => t.none[i]) : [];

  const render = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1, minWidth: 340 }} data-mineral-log="">
      <div style={{ fontSize: "var(--font-size-base)" }}>{file.name}{total > 0 && <span style={S.note}> · {tr("{n} readings", { n: total.toLocaleString() })}</span>}</div>
      {!t && !error && <div style={S.note} role="status">{tr("Reading…")}</div>}
      {!collars.length && <div style={S.warn}>{tr("Import collars first")}</div>}
      {t && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {!t.holes && labelled(tr("Hole"), <select data-ml-hole="" value={holeId} onChange={(e) => { setHoleId(e.target.value); setAnyway(false); }} style={field}><option value="">{tr("Choose…")}</option>{collars.map((c) => <option key={c.hole_id} value={c.hole_id}>{c.hole_id}</option>)}</select>)}
          {labelled(tr("Depths"), <select data-ml-unit="" value={feet ? "ft" : "m"} onChange={(e) => { setFeet(e.target.value === "ft"); setAnyway(false); }} style={field}><option value="m">{tr("Metres")}</option><option value="ft">{tr("Feet")}</option></select>)}
          {labelled(tr("Average over"), <span style={{ display: "flex", gap: 6 }}><select data-ml-length="" value={over} onChange={(e) => setOver(e.target.value)} style={field}>{LENGTHS.map((l) => <option key={l} value={String(l)}>{`${l} m`}</option>)}{(hasAssays || over === "assays") && <option value="assays">{tr("Assay intervals")}</option>}<option value="typed">{tr("Other…")}</option></select>{over === "typed" && <input type="number" min="0.05" step="0.05" value={typed} aria-label={tr("Average over")} onChange={(e) => setTyped(e.target.value)} style={{ ...field, width: 80 }} />}</span>)}
          {logs.length > 0 && labelled(tr("Layer"), <select data-ml-into="" value={target} onChange={(e) => setInto(e.target.value)} style={field}><option value="">{tr("New layer")}</option>{logs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>)}
        </div>
      )}
      {t && (
        <fieldset style={{ border: "none", padding: 0, margin: 0, minWidth: 0 }}>
          <legend style={S.label}>{tr("Minerals, % of readings")}</legend>
          <div style={{ maxHeight: 220, overflow: "auto", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", columnGap: 12, fontSize: "var(--font-size-base)" }}>
            {minerals.map((m) => <label key={m.name} style={{ display: "flex", gap: 6 }}><input type="checkbox" checked={kept.has(m.name)} onChange={() => toggle(m.name)} /><span style={{ flex: 1 }}>{m.name}</span><span style={S.note}>{pct(m.share)}</span></label>)}
          </div>
          <div style={S.note}>{shareOf(false) > 0 && <>{tr(OTHER)}: {minerals.length - kept.size}. </>}{skipped.length > 0 && <span title={skipped.join(", ")}>{tr(NO_MINERAL)}: {skipped.slice(0, 3).join(", ")}{skipped.length > 3 ? "…" : ""}</span>}</div>
        </fieldset>
      )}
      {out && (
        <div role="status" data-ml-summary="" style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: "var(--font-size-base)" }}>
          <span>{tr("{n} lengths, about {m} readings each", { n: out.rows.length.toLocaleString(), m: out.median })}</span>
          {out.below > 0 && <span style={S.warn}>{tr("Left out, past the end of hole: {n}", { n: out.below.toLocaleString() })}{ask && <label style={{ display: "block" }}><input type="checkbox" data-ml-anyway="" checked={anyway} onChange={(e) => setAnyway(e.target.checked)} /> {tr("Hole and unit are right")}</label>}</span>}
          {(out.noHole + t.noDepth + out.between > 0 || out.unchecked.length > 0) && (
            <details data-ml-left="">
              <summary style={out.noHole > 0 ? S.warn : S.note}>{tr("Left out: {n}", { n: (out.noHole + t.noDepth + out.between).toLocaleString() })}</summary>
              {out.noHole > 0 && <div style={S.warn} title={out.unknown.slice(0, 8).join(", ")}>{tr("Left out, no such hole: {n}", { n: out.noHole.toLocaleString() })}</div>}
              {t.noDepth > 0 && <div style={S.note}>{tr("Left out, no depth: {n}", { n: t.noDepth.toLocaleString() })}</div>}
              {out.between > 0 && <div style={S.note}>{tr("Outside the assay intervals: {n}", { n: out.between.toLocaleString() })}</div>}
              {out.unchecked.length > 0 && <div style={S.note}>{tr("No hole length to check against")}</div>}
            </details>
          )}
          {replaces.length > 0 && <span style={S.note}>{tr("Replaces {list}", { list: replaces.slice(0, 5).join(", ") + (replaces.length > 5 ? "…" : "") })}</span>}
        </div>
      )}
    </div>
  );
  const primary = { label: tr("Add"), disabled: !out?.rows.length || (ask && !anyway), onClick: add, attrs: { "data-ml-add": "" } };
  return <StepDialog asks title={tr("Mineral log")} onClose={onClose} steps={[{ key: "mineral-log", label: tr("Mineral log"), render, primary }]} at={0} onAt={() => {}} error={error} zIndex={80} width="min(640px, 96vw)" />;
}
