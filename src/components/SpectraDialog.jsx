// TASKS.csv #5634 — add reflectance spectra by hole and depth from a plain table (lib/spectra/table.js), keep them in the project and write the match
// log. One page: the file, what its columns are, what will be read and what is left out, and the files already in the project.
import React, { useMemo, useState } from "react";
import StepDialog, { stepDialogStyles as S } from "./StepDialog.jsx";
import { t as tr } from "../lib/i18n.js";
import { useStore } from "../lib/store.jsx";
import { decodeTableBytes } from "../lib/tabular.js";
import { readTable, readReadings, readSampleList, namesGiveDepths } from "../lib/spectra/table.js";
import DepthUnit from "./DepthUnit.jsx"; // TASKS.csv #5747
import { tableFeet, namesFeet } from "../lib/depthUnit.js";
import { packSet, countOf, NO_MATCH } from "../lib/spectra/sets.js";
import { matchRows, withMatchLog } from "../lib/spectra/client.js";

const inputStyle = { ...S.input, width: "auto", minWidth: 0 };
const MANY = 20000;
const textOf = async (file) => decodeTableBytes(await file.arrayBuffer()).text;

export default function SpectraDialog({ onClose, onMinerals }) {
  const { collars = [], project, setProjectSpectra, setCustomLayers } = useStore();
  const spectra = project?.spectra;
  const holeIds = useMemo(() => collars.map((c) => c.hole_id), [collars]);
  const [file, setFile] = useState(null); // { name, table }
  const [cols, setCols] = useState(null); // the rows layout's columns
  const [list, setList] = useState(null); // the columns layout's sample list
  const [fromNames, setFromNames] = useState(false);
  const [holeId, setHoleId] = useState("");
  const [half, setHalf] = useState(false);
  const [unit, setUnit] = useState(null); // #5747 — true: feet; null: what the file says
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [minerals, setMinerals] = useState(null); // #5677 — a table of mineral results: another dialog reads it
  const [done, setDone] = useState(null); // [[name, n]]

  const load = async (f) => {
    setError(null); setDone(null); setMinerals(null); setBusy(true);
    try {
      const table = readTable(await textOf(f));
      if (table.refused) { setFile(null); if (table.refused === "minerals") setMinerals(f); setError(table.refused === "minerals" ? tr("Mineral results, not spectra") : tr("Not a spectra table: no wavelength axis")); return; }
      setFile({ name: f.name, table }); setCols(table.guess || null); setList(null); setFromNames(false); setHalf(false); setUnit(null);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const table = file?.table, perRow = table?.layout === "rows";
  const ready = !!table && (perRow ? cols.hole >= 0 && (cols.depth >= 0 || cols.from >= 0) : !!list || (fromNames && !!holeId));
  const feet = unit ?? (!table ? false : perRow ? tableFeet(table.headers, table.rows[0], [cols.from >= 0 ? cols.from : cols.depth]) : list ? !!list.feet : fromNames && namesFeet(table.names));
  const read = useMemo(() => (ready ? readReadings(table, perRow ? cols : list ? { list } : { fromNames, holeId }, collars, { every: half ? 2 : 1, feet }) : null), [ready, table, cols, list, fromNames, holeId, half, collars, feet]);
  const n = read?.readings.length || 0;
  const holes = read ? new Set(read.readings.map((r) => r.hole)).size : 0;
  const leftOut = read ? read.left.noHole + read.left.noDepth + read.left.pastEnd + read.left.empty : 0;
  const many = table && (perRow ? table.rows.length : table.names.length) > MANY;
  const megabytes = read ? (n * read.grid.n * 2 * 4) / 3 / 1e6 : 0;
  const scaleName = read ? { 1: "0–1", 100: "%", 10000: "×10,000" }[read.scale] : "";

  const save = async (next) => {
    setBusy(true); setError(null);
    try {
      const rows = await matchRows(next);
      setProjectSpectra(next); // with the match log in one handler: one step of Undo
      setCustomLayers((p) => withMatchLog(p, rows));
      return rows;
    } catch (err) { setError(err.message); return null; } finally { setBusy(false); }
  };
  const add = async () => {
    const set = packSet({ id: `sp${Date.now().toString(36)}`, name: file.name, grid: read.grid, readings: read.readings });
    const rows = await save({ sets: [...(spectra?.sets || []).filter((s) => s.name !== file.name), set] }); // the same file again replaces itself
    if (!rows) return;
    const mine = rows.slice(rows.length - set.hole.length), count = new Map();
    for (const r of mine) count.set(r.value, (count.get(r.value) || 0) + 1);
    setDone([...count].sort((a, b) => b[1] - a[1])); setFile(null);
  };

  const column = (key, label) => (
    <label key={key} style={{ display: "flex", flexDirection: "column", gap: 2 }}><span style={S.label}>{label}</span>
      <select value={cols[key]} onChange={(e) => setCols({ ...cols, [key]: Number(e.target.value) })} style={inputStyle}>
        <option value={-1}>{tr("(none)")}</option>
        {table.headers.map((h, i) => (table.wl.some((w) => w.i === i) ? null : <option key={i} value={i}>{h || `#${i + 1}`}</option>))}
      </select></label>
  );

  const render = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1, minWidth: 340 }} data-spectra="">
      <input type="file" accept=".csv,.tsv,.txt" aria-label={tr("Spectra file")} disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) load(f); }} />
      {minerals && onMinerals && <button type="button" className="gs-btn" data-spectra-minerals="" style={{ alignSelf: "flex-start" }} onClick={() => onMinerals(minerals)}>{tr("Import as mineral log")}</button>}
      {!holeIds.length && <div style={S.warn}>{tr("Import collars first")}</div>}
      {file && <div style={{ fontSize: "var(--font-size-base)" }}>{file.name}</div>}
      {perRow && <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(90px, 1fr))", gap: 8 }}>{[column("hole", tr("Hole")), column("depth", tr("Depth")), column("from", tr("From")), column("to", tr("To"))]}</div>}
      {table && !perRow && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 2 }}><span style={S.label} title={tr("Columns: name, hole, depth")}>{tr("Sample list")}</span>
            <input type="file" accept=".csv,.tsv,.txt" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const m = readSampleList(await textOf(f)); setList(m.size ? m : null); setError(m.size ? null : tr("Columns not found")); }} /></label>
          {!list && namesGiveDepths(table.names) && <label><input type="checkbox" checked={fromNames} onChange={(e) => setFromNames(e.target.checked)} /> <span title={tr("The last number in each name")}>{tr("Depth from names")}</span> <span style={S.note}>{table.names.slice(0, 3).join(", ")}</span></label>}
          {!list && fromNames && <label style={{ display: "flex", flexDirection: "column", gap: 2 }}><span style={S.label}>{tr("Hole")}</span>
            <select value={holeId} onChange={(e) => setHoleId(e.target.value)} style={inputStyle}><option value="">{tr("(none)")}</option>{holeIds.map((h) => <option key={h} value={h}>{h}</option>)}</select></label>}
        </div>
      )}
      {table && <DepthUnit feet={feet} onChange={setUnit} style={{ alignSelf: "flex-start" }} />}
      {many && <label><input type="checkbox" checked={half} onChange={(e) => setHalf(e.target.checked)} /> {tr("Every second reading")}</label>}
      {read && (
        <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "var(--font-size-base)" }} role="status" data-spectra-summary="">
          <span>{n === 1 ? tr("1 reading, 1 hole") : holes === 1 ? tr("{n} readings, 1 hole", { n: n.toLocaleString() }) : tr("{n} readings, {h} holes", { n: n.toLocaleString(), h: holes })}</span>
          <span style={S.note}>{tr("Reflectance read as {kind}", { kind: scaleName })}{n > 0 && <> · {tr("{mb} MB", { mb: megabytes < 0.1 ? "<0.1" : megabytes.toFixed(1) })}</>}</span>
          {leftOut > 0 && (
            <details>
              <summary style={S.warn}>{tr("Left out: {n}", { n: leftOut.toLocaleString() })}</summary>
              {read.left.noHole > 0 && <div style={S.warn} title={read.unknown.slice(0, 8).join(", ")}>{tr("Left out, no such hole: {n}", { n: read.left.noHole })}</div>}
              {read.left.noDepth > 0 && <div style={S.warn}>{tr("Left out, no depth: {n}", { n: read.left.noDepth })}</div>}
              {read.left.pastEnd > 0 && <div style={S.warn}>{tr("Left out, past the end of hole: {n}", { n: read.left.pastEnd })}</div>}
              {read.left.empty > 0 && <div style={S.warn}>{tr("Left out, no values: {n}", { n: read.left.empty })}</div>}
            </details>
          )}
        </div>
      )}
      {done && <div style={{ fontSize: "var(--font-size-base)" }} role="status" data-spectra-done="">{tr("Added. Likely: {list}", { list: done.map(([name, k]) => `${name === NO_MATCH ? tr("No clear match") : name} ${k}`).join(" · ") })}</div>}
      {busy && <div style={S.note} role="status">{tr("Matching…")}</div>}
      {(spectra?.sets || []).length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={S.label}>{tr("In the project ({n})", { n: countOf(spectra).toLocaleString() })}</span>
          {spectra.sets.map((s) => (
            <div key={s.id} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "var(--font-size-sm)" }}>
              <span style={{ flex: 1 }}>{s.name} ({s.hole.length.toLocaleString()})</span>
              <button type="button" className="gs-btn gs-btn--sm" disabled={busy} onClick={() => save({ sets: spectra.sets.filter((x) => x.id !== s.id) })}>{tr("Remove")}</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const primary = done && !file ? { label: tr("Close"), onClick: onClose } // added: one button that closes
    : { label: tr("Add"), disabled: busy || !n, onClick: add, attrs: { "data-spectra-add": "" } };
  return <StepDialog asks title={tr("Spectra")} onClose={onClose} steps={[{ key: "spectra", label: tr("Spectra"), render, primary }]} at={0} onAt={() => {}} error={error} zIndex={80} width="min(640px, 96vw)" />;
}
