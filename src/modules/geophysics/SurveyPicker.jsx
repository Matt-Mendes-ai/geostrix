// TASKS.csv #5947 — the import picker of the survey panes as one card: which column is X, Y, the value and the elevation, the channels to bring in, how many readings, then Import. A quality
// floor and the despike are in Fine-tune, which says what was changed. Out of GeophysicsModule.jsx; the reading itself stays there (importXYZFile / confirmImportXYZ).
import React from "react";
import { Loader2, Upload } from "../../components/icons.js";
import { t as tr } from "../../lib/i18n.js";
import AdvancedFold, { changedOf } from "../../components/AdvancedFold.jsx";
import DegreesLine from "../../components/DegreesLine.jsx"; // TASKS.csv #2832
import DiurnalCorrectionBox from "../../components/DiurnalCorrectionBox.jsx";
import { PickBox, StepBox } from "../../components/tileParts.jsx";
import { KEEP_CHOICES } from "../../lib/xyzBatch.js";
import { NO_VALUE } from "../../lib/positionsOnly.js"; // TASKS.csv #3447
import { withValueChannel, ratioJobs, radiometricChannels } from "../../lib/radiometricChannels.js"; // TASKS.csv #2395
import { diurnalApplies } from "../../lib/geophysSurveyTools.js"; // #1586
import { batchDiurnalPlan } from "../../lib/diurnal.js"; // TASKS.csv #1585
import { looksLikeLocalGrid } from "../../lib/gridFromStations.js"; // TASKS.csv #1326
import { waitingNames, nextPick } from "../../lib/surveyPicks.js"; // TASKS.csv #5666
import { crsName } from "../../lib/reproject.js";
import { isMineSource } from "../../lib/mineGrid.js"; // TASKS.csv #5994

export default function SurveyPicker({ g, crs }) {
  const { xyzPending: p, setXyzPending, xyzRanges, setXyzError, setError, confirmImportXYZ, surveysOf, pickerDegreesState, geophysSourceEpsg, addBatchBases, batchBaseInput, gridGpsInput, placeLocalGrid, setGeophysSourceEpsg } = g;
  const set = (patch) => setXyzPending((q) => ({ ...q, ...patch }));
  const magnetic = p.source !== "csv" && diurnalApplies(p.valueCol, { instrument: p.header?.instrument, columns: p.columns }); // #1586 — a magnetics step
  const column = (label, key) => {
    const at = p[key], own = key === "valueCol" && at === NO_VALUE ? tr("(none: positions only)") : at || (key === "zCol" ? tr("(none — elevation not recorded)") : tr("(choose a column)"));
    return (
      <PickBox key={key} label={label} value={at} short={own} title={xyzRanges?.[at] ? `${at} (${xyzRanges[at]})` : own}
        onChange={(v) => setXyzPending((q) => ({ ...q, [key]: v, ...(key === "valueCol" && q.channels ? withValueChannel(q.channels, q.channelPick, v) : {}) }))} /* #2840 */>
        <option value="">{key === "zCol" ? tr("(none — elevation not recorded)") : tr("(choose a column)")}</option>
        {p.columns.map((c) => <option key={c} value={c}>{xyzRanges?.[c] ? `${c} (${xyzRanges[c]})` : c}</option>) /* #4247 */}
        {key === "valueCol" && !p.batch && !p.stream && <option value={NO_VALUE}>{tr("(none: positions only)")}</option> /* TASKS.csv #3447 — an electrode or station list */}
      </PickBox>
    );
  };
  // how many readings to keep: a big file read whole (#3208), read in pieces (#1351), or a batch
  const keep = (at, all, tip) => (
    <PickBox label={tr("Keep")} name={tr("How many readings to keep")} title={tip} value={p[at].keepEvery} onChange={(v) => setXyzPending((q) => ({ ...q, [at]: { ...q[at], keepEvery: Number(v) } }))}
      options={KEEP_CHOICES.map((n) => [n, n === 1 ? tr("Every reading (about {rows} points)", { rows: all(1).toLocaleString() }) : tr("1 in {n} (about {rows} points)", { n, rows: all(n).toLocaleString() })])} />
  );
  const between = () => tr("Thins the readings: hundreds of thousands slow the 3D view and swell the project. The survey's map stays; a short anomaly between them is lost.");
  const ratios = p.channels ? ratioJobs(radiometricChannels(p.channels)) : [];
  return (
    <div className="tl-card" data-survey-picker="">
      <div style={{ fontSize: "var(--font-size-sm)", lineHeight: 1.4, color: "var(--color-text-secondary)", overflowWrap: "anywhere" /* #4253 (6): a long file name wraps */ }}>
        {p.stream /* #1351 */ ? tr("\"{fileName}\" — about {rows} readings, {columns} column(s), read in pieces (the first {n} rows are shown). Pick which columns to import as points:", { fileName: p.fileName, rows: p.stream.estimate.toLocaleString(), columns: p.columns.length, n: p.rows.length.toLocaleString() }) : tr("\"{fileName}\" — {rows} row(s), {columns} column(s). Pick which columns to import as points:", { fileName: p.fileName, rows: p.rows.length.toLocaleString(), columns: p.columns.length })}
        {p.waiting && <div className="cp-note">{tr("Next: {names}", { names: waitingNames(p).join(", ") })}</div>}{/* #5666 */}
      </div>
      <div className="tl-pair">{column("X", "xCol")}{column("Y", "yCol")}</div>
      {column(tr("Value"), "valueCol")}
      {column(tr("Z / elevation (optional)"), "zCol")}
      {p.channels && ( /* TASKS.csv #2395 — each ticked channel its own survey; the ratios from the same stations */
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="cp-note">{tr("Import each ticked channel as its own survey:")}</div>
          <div style={{ display: "flex", gap: "6px 12px", flexWrap: "wrap" }}>
            {p.channels.map((c) => (
              <label key={c} className="cp-tick"><input type="checkbox" checked={(p.channelPick || []).includes(c)} onChange={(e) => setXyzPending((q) => ({ ...q, channelPick: e.target.checked ? [...(q.channelPick || []), c] : (q.channelPick || []).filter((x) => x !== c) }))} aria-label={tr("Import channel {c}", { c })} />{c}</label>
            ))}
          </div>
          {ratios.length > 0 && <label className="cp-tick"><input type="checkbox" checked={!!p.channelRatios} onChange={(e) => set({ channelRatios: e.target.checked })} />{tr("Also make the {list} ratio survey(s) from the same stations", { list: ratios.map((r) => r.label).join(" and ") })}</label>}
          <div className="cp-note">{tr("Choose another column under Value to add it here (observed gravity, for example).")}</div>
        </div>
      )}
      {p.thin && !p.stream && keep("thin", (n) => Math.round(p.thin.total / n) * surveysOf(p) /* #4238: x the surveys */, tr("Thins the readings: hundreds of thousands slow the 3D view and swell the project. The survey's map stays; a short anomaly can be lost."))}
      {p.stream && keep("stream", (n) => Math.round(p.stream.estimate / n), between())}
      {p.batch && <>
        <div className="cp-note">{tr("{n} files, about {rows} readings. These columns apply to all of them; the first file is shown.", { n: p.batch.files.length, rows: p.batch.estimate.toLocaleString() })}{p.batch.gpsFiles.length ? ` ${tr("{n} GPS file(s) are used for the surveys named like them.", { n: p.batch.gpsFiles.length })}` : ""}</div>
        {keep("batch", (n) => Math.round(p.batch.estimate / n), between())}
        {p.batch.timeCol && magnetic && <BatchBases batch={p.batch} onFiles={addBatchBases} input={batchBaseInput} />}
      </>}
      <DegreesLine state={pickerDegreesState()} epsg={4326} onDegrees={() => { setXyzError(null); set({ degrees: "wgs84" }); }} onMetres={() => { setXyzError(null); if (pickerDegreesState() === "untied") { set({ headerEpsg: null }); if (!isMineSource(geophysSourceEpsg)) setGeophysSourceEpsg(""); } /* #5994 */ set({ degrees: "metres" }); }} />{/* TASKS.csv #2832, asked: #5611 */}
      {pickerDegreesState() === "set" && isMineSource(geophysSourceEpsg) ? null /* #5994 — this file is not on the mine grid chosen there */ : crs}
      {p.headerEpsg && !geophysSourceEpsg && ( /* TASKS.csv #2832 — said before Import, not only after */
        <div className="cp-note">{tr("The file's header names {crs} (EPSG:{epsg}): its X / Y are read in it.", { crs: crsName(p.headerEpsg) || `EPSG:${p.headerEpsg}`, epsg: p.headerEpsg })}</div>
      )}
      {!p.batch?.gpsFiles.length && !p.grid && looksLikeLocalGrid(p.rows, p.xCol, p.yCol) && (
        <div className="tl-caution">
          {tr("Local grid coordinates: unplaced, they land far from your other data. Place them with the survey's GPS file (stations named like \"9000N 4650E\").")}
          <button className="gs-btn gs-btn--block" style={{ marginTop: 6, marginBottom: 0 }} type="button" onClick={() => gridGpsInput.current?.click()}>{tr("Load the GPS file…")}</button>
          <input ref={gridGpsInput} type="file" accept=".txt,.csv,.dat,.gpx,.wpt" style={{ display: "none" }} onChange={(e) => { placeLocalGrid(e.target.files[0]); e.target.value = ""; }} />
        </div>
      )}
      {magnetic && !p.batch && <DiurnalCorrectionBox key={p.fileName} pending={p} setPending={setXyzPending} />}
      {/* TASKS.csv #1583 — a signal-quality floor (a GEM sq column) and an along-line despike */}
      <AdvancedFold summary={tr("Fine-tune…")} note="" style={{ marginBottom: 0 }} data-fine-tune="picker" changes={changedOf([["Signal quality", p.sqCol || "", ""], ["Despike", !!p.despike, false]])}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="tl-pair">
            <PickBox label={tr("Signal quality")} name={tr("Signal quality column")} title={tr("Leaves out GEM readings under this signal quality (0-99): dropouts or spikes. The base-station reader already drops those under 50.")} value={p.sqCol || ""}
              onChange={(v) => setXyzPending((q) => ({ ...q, sqCol: v, minQuality: v ? (q.minQuality || 50) : 0 }))} options={[["", tr("(no quality column)")], ...p.columns.map((c) => [c, c])]} />
            {p.sqCol && <StepBox label={tr("drop under")} name={tr("Drop readings with signal quality under")} min={0} max={99} value={p.minQuality ?? 50} onChange={(v) => set({ minQuality: v })} />}
          </div>
          <label className="cp-tick" title={tr("Drops readings over 6 MAD from the median of their 11 line neighbours.")}>
            <input type="checkbox" checked={!!p.despike} onChange={(e) => set({ despike: e.target.checked })} />
            <span><b>{tr("Despike")}</b> {tr("drop readings over 6 MAD from their line's running median")}</span>
          </label>
        </div>
      </AdvancedFold>
      <div className="cp-go">
        <button type="button" className="gs-btn gs-btn--primary" style={{ justifyContent: "center" }} onClick={() => confirmImportXYZ()} disabled={!!p.streaming || pickerDegreesState() === "untied" /* #5994 */}>
          {p.streaming ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}{" "}{p.streaming ? tr("Reading…") : tr("Import")}</button>
        <button type="button" className="gs-btn" style={{ flex: "none", justifyContent: "center" }} onClick={() => { setXyzPending(nextPick); setXyzError(null); setError(null); /* TASKS.csv #3442 (3) — a cancelled picker's message goes with it, not under the next file's picker */ }}>{tr("Cancel")}</button>
      </div>
    </div>
  );
}

// #1585 — base stations for every day of the batch
function BatchBases({ batch, onFiles, input }) {
  const plan = batchDiurnalPlan(batch.files.map((f) => f.name), batch.bases, batch.dates), any = batch.bases.length > 0; // dates: #4938
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5, paddingTop: 8, borderTop: "1px solid var(--color-border-light)", fontSize: "var(--font-size-sm)", lineHeight: 1.4 }}>
      <b title={tr("Load every day's base-station files (GEM .tbl / .b): each survey file is corrected against its day's base.")}>{tr("Diurnal correction (base station)")}</b>
      {!any && <div className="cp-note">{tr("Load every day's base-station files (GEM .tbl / .b): each survey file is corrected against its day's base.")}</div>}
      {any && <div>{tr("{n} base file(s) for {days} day(s): {v}", { n: batch.bases.length, days: plan.days.length, v: plan.days.join(", ") })}{plan.basesWithoutDay.length ? ` ${tr("No day could be read from {v}; they are not used.", { v: plan.basesWithoutDay.join(", ") })}` : ""}</div>}
      {any && <div className={plan.withoutBase.length ? "cp-warn" : undefined}>{plan.withoutBase.length ? tr("No base for {n} of {total} survey files: {v} — they will be imported raw.", { n: plan.withoutBase.length, total: plan.files.length, v: plan.withoutBase.map((f) => (f.date ? f.name : `${f.name} (${tr("day unknown")})`)).join(", ") /* #4938 — no day read, not a missing base */ }) : tr("Every survey file has a base for its day.")}</div>}
      {any && plan.conflicts.length > 0 && <div className="cp-warn">{plan.conflicts.map((f) => tr("{name}: the header says {date} but the file name says {nameDate}", { name: f.name, date: f.date, nameDate: f.nameDate })).join("; ")}</div>}{/* #4938 — the header's day is used */}
      <button className="gs-btn gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }} type="button" onClick={() => input.current?.click()}>{any ? tr("Add more base files…") : tr("Load base-station files…")}</button>
      <input ref={input} type="file" multiple accept=".tbl,.b,.txt,.dat,.csv" style={{ display: "none" }} onChange={(e) => { const fs = Array.from(e.target.files || []); e.target.value = ""; onFiles(fs); }} />
    </div>
  );
}
