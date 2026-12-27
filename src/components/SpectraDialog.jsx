// TASKS.csv #5634 — add reflectance spectra by hole and depth from a plain table (lib/spectra/table.js), keep them in the project and write the match
// log. One page: the file, what its columns are, what will be read and what is left out, and the files already in the project.
// TASKS.csv #5779 (group 13, as Matt approved) — GeoStrix's own file button, the columns in one row, the numbers as chips, one line for everything left out.
import React, { useMemo, useRef, useState } from "react";
import StepDialog, { stepDialogStyles as S } from "./StepDialog.jsx";
import { t as tr } from "../lib/i18n.js";
import { useStore } from "../lib/store.jsx";
import { decodeTableBytes } from "../lib/tabular.js";
import { readTable, readReadings, readSampleList, namesGiveDepths } from "../lib/spectra/table.js";
import DepthUnit from "./DepthUnit.jsx"; // TASKS.csv #5747
import LeftOut from "./LeftOut.jsx";
import { Field } from "./toolParts.jsx";
import { tableFeet, namesFeet } from "../lib/depthUnit.js";
import { packSet, countOf, NO_MATCH } from "../lib/spectra/sets.js";
import { matchRows, withMatchLog } from "../lib/spectra/client.js";

const inputStyle = { ...S.input, width: "auto", minWidth: 0, minHeight: 32 };
const line = { display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" };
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
  const fileRef = useRef(null), listRef = useRef(null);

  const load = async (f) => {
    setError(null); setDone(null); setMinerals(null); setBusy(true);
    try {
      const table = readTable(await textOf(f));
      if (table.refused) { setFile(null); if (table.refused === "minerals") setMinerals(f); setError(table.refused === "minerals" ? tr("Mineral results, not spectra") : tr("Not a spectra table: no wavelength axis")); return; }
      setCols(table.guess || null); setFile({ name: f.name, table }); setList(null); setFromNames(false); setHalf(false); setUnit(null);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const table = file?.table, perRow = table?.layout === "rows";
  const ready = !!table && (perRow ? cols.hole >= 0 && (cols.depth >= 0 || cols.from >= 0) : !!list || (fromNames && !!holeId));
  const feet = unit ?? (!table ? false : perRow ? tableFeet(table.headers, table.rows[0], [cols.from >= 0 ? cols.from : cols.depth]) : list ? !!list.feet : fromNames && namesFeet(table.names));
  const read = useMemo(() => (ready ? readReadings(table, perRow ? cols : list ? { list } : { fromNames, holeId }, collars, { every: half ? 2 : 1, feet }) : null), [ready, table, cols, list, fromNames, holeId, half, collars, feet]);
  const n = read?.readings.length || 0;
  const holes = read ? new Set(read.readings.map((r) => r.hole)).size : 0;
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
    <Field key={key} label={label}>
      <select value={cols[key]} onChange={(e) => setCols({ ...cols, [key]: Number(e.target.value) })} style={{ ...inputStyle, width: 120 }}>
        <option value={-1}>{tr("(none)")}</option>
        {table.headers.map((h, i) => (table.wl.some((w) => w.i === i) ? null : <option key={i} value={i}>{h || `#${i + 1}`}</option>))}
      </select></Field>
  );
  const loadList = async (f) => { const m = readSampleList(await textOf(f)); setList(m.size ? m : null); setError(m.size ? null : tr("Columns not found")); };
  const chosen = (e, go) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) go(f); };

  const render = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: 1, minWidth: 0 }} data-spectra="">
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <input ref={fileRef} type="file" accept=".csv,.tsv,.txt" aria-label={tr("Spectra file")} disabled={busy} style={{ display: "none" }} onChange={(e) => chosen(e, load)} />
        <button type="button" className="gs-btn" disabled={busy} onClick={() => fileRef.current?.click()}>{tr("Choose file…")}</button>
        {file && <span style={{ fontSize: "var(--font-size-base)", overflowWrap: "anywhere" }}>{file.name}</span>}
        {minerals && onMinerals && <button type="button" className="gs-btn" data-spectra-minerals="" onClick={() => onMinerals(minerals)}>{tr("Import as mineral log")}</button>}
      </div>
      {!holeIds.length && <div style={S.warn}>{tr("Import collars first")}</div>}
      {table && (
        <div style={line}>
          {perRow && [column("hole", tr("Hole")), column("depth", tr("Depth")), column("from", tr("From")), column("to", tr("To"))]}
          {!perRow && <div title={tr("Columns: name, hole, depth")} style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Sample list")}
            <input ref={listRef} type="file" accept=".csv,.tsv,.txt" aria-label={tr("Sample list")} style={{ display: "none" }} onChange={(e) => chosen(e, loadList)} />
            <button type="button" className="gs-btn" onClick={() => listRef.current?.click()}>{tr("Choose file…")}</button></div>}
          {!perRow && !list && fromNames && <Field label={tr("Hole")}><select value={holeId} onChange={(e) => setHoleId(e.target.value)} style={inputStyle}><option value="">{tr("(none)")}</option>{holeIds.map((h) => <option key={h} value={h}>{h}</option>)}</select></Field>}
          <DepthUnit feet={feet} onChange={setUnit} />
          {!perRow && !list && namesGiveDepths(table.names) && <label style={{ ...S.note, padding: "7px 0" }}><input type="checkbox" checked={fromNames} onChange={(e) => setFromNames(e.target.checked)} /> <span title={tr("The last number in each name")}>{tr("Depth from names")}</span> <bdi dir="ltr" style={{ color: "var(--color-text-muted)" }}>{table.names.slice(0, 3).join(", ")}</bdi></label>}
        </div>
      )}
      {many && <label style={S.note}><input type="checkbox" checked={half} onChange={(e) => setHalf(e.target.checked)} /> {tr("Every second reading")}</label>}
      {read && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }} role="status" data-spectra-summary="">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7, fontSize: "var(--font-size-sm)" }}>
            <span className="ge-stat">{tr("Readings")} <b>{n.toLocaleString()}</b></span>
            <span className="ge-stat">{tr("Holes")} <b>{holes}</b></span>
            <span className="ge-stat" title={tr("Reflectance read as {kind}", { kind: scaleName })}>{tr("Reflectance")} <b><bdi dir="ltr">{scaleName}</bdi></b></span>
            {n > 0 && <span className="ge-stat">{tr("Size")} <b>{tr("{mb} MB", { mb: megabytes < 0.1 ? "<0.1" : megabytes.toFixed(1) })}</b></span>}
          </div>
          <LeftOut data-spectra-left="" reasons={[[tr("no such hole"), read.left.noHole, read.unknown], [tr("no depth"), read.left.noDepth], [tr("past the end of hole"), read.left.pastEnd], [tr("no values"), read.left.empty]]} />
        </div>
      )}
      {done && (
        <div role="status" data-spectra-done="" style={{ display: "flex", flexDirection: "column", gap: 3, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Likely")}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7, fontSize: "var(--font-size-sm)", color: "var(--color-text)" }}>{done.map(([name, k]) => <span key={name} className="ge-stat">{name === NO_MATCH ? tr("No clear match") : name} <b>{k.toLocaleString()}</b></span>)}</div>
        </div>
      )}
      {busy && <div style={S.note} role="status">{tr("Matching…")}</div>}
      {(spectra?.sets || []).length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("In the project ({n})", { n: countOf(spectra).toLocaleString() })}</span>
          {spectra.sets.map((s) => (
            <div key={s.id} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "var(--font-size-sm)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 10px" }}>
              <span style={{ flex: 1 }}>{s.name} · {tr("{n} readings", { n: s.hole.length.toLocaleString() })}</span>
              <button type="button" className="gs-btn gs-btn--sm" disabled={busy} onClick={() => save({ sets: spectra.sets.filter((x) => x.id !== s.id) })}>{tr("Remove")}</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const primary = done && !file ? { label: tr("Close"), onClick: onClose } // added: one button that closes
    : { label: tr("Add"), disabled: busy || !n, onClick: add, attrs: { "data-spectra-add": "" } };
  return <StepDialog asks inlineHint title={tr("Spectra")} onClose={onClose} steps={[{ key: "spectra", label: tr("Spectra"), render, primary }]} at={0} onAt={() => {}} error={error} zIndex={80} width="min(760px, 95vw)" />;
}
