// TASKS.csv #5296 — add core or RC chip-tray photos to the project: the folder, how the names (or a table) give the hole and depths, and every file counted before anything is
// added. Each company names photos its own way, so the pattern is the main road, not a fallback: GeoStrix reads the names, offers the pattern it sees, and the person confirms
// or edits which part is the hole, the depths, the box number or the label. Nothing is guessed silently and nothing is dropped silently (design note: Review data/Core photos 5296).
// The pictures are never copied: the project keeps the folder and each photo's relative path.
// TASKS.csv #5779 (group 13, as Matt approved) — one screen in place of three steps: the parts of the name stand above the table they fill, so a change is seen in every file at
// once; the counts are the table's filters; the pattern as text, one hole for all and the hole from the folder in Fine-tune.
import React, { useMemo, useRef, useState } from "react";
import StepDialog, { stepDialogStyles as S } from "./StepDialog.jsx";
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx";
import { Field } from "./toolParts.jsx";
import { useVirtualRows } from "../lib/useVirtualRows.js";
import { t as tr } from "../lib/i18n.js";
import { useStore } from "../lib/store.jsx";
import { photoPickFolder, photoScan, photoOpenRoot, canUsePhotos } from "../lib/corePhotos/bridge.js";
import { markRoot } from "../lib/corePhotos/rootAccess.js";
import { guessTemplate, templateCheck, templateFromParts } from "../lib/corePhotos/names.js";
import DepthUnit from "./DepthUnit.jsx"; // TASKS.csv #5746
import { tableFeet, namesFeet } from "../lib/depthUnit.js";
import { classifyFiles, buildFromTemplates, guessTableMapping, tableObjects, rowsFromTable, joinBoxTable, analyseIntervals, itemsOf, mergeItems, inMetres, pastEnd } from "../lib/corePhotos/records.js";
import { readPhotoTable } from "../lib/corePhotos/tableFile.js";

const ROLES = ["hole", "from", "to", "box", "label", "skip", "literal"];
// TASKS.csv #5296 — one set of short labels serves the parts of a name, the table's columns and the list's headings; a status is a file's result and its count.
const FIELD = () => ({ hole: tr("Hole"), from: tr("From"), to: tr("To"), box: tr("Box"), label: tr("Label"), file: tr("File"), skip: tr("Ignore"), literal: tr("Text") });
const STATUS = () => ({
  ok: tr("Ready"), noMatch: tr("No match"), badDepth: tr("Bad depths"), unknownHole: tr("Unknown hole"), noFile: tr("No file"),
  fileAmbiguous: tr("Several files"), boxNotInTable: tr("Box not in table"), boxAmbiguous: tr("Box twice in table"), needsDepths: tr("Needs depths"),
});
const inputStyle = { ...S.input, width: "auto", minWidth: 0, minHeight: 32 };
const line = { display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" };
const num = (n) => (Number.isFinite(n) ? String(Math.round(n * 100) / 100) : "");

export default function CorePhotosDialog({ onClose, onAdded }) {
  const store = useStore();
  const { collars = [], project, setProjectCorePhotos, workspaceTabs = [], activeTabId } = store;
  const holeIds = useMemo(() => collars.map((c) => c.hole_id), [collars]);
  const projectPath = workspaceTabs.find((t) => t.id === activeTabId)?.filePath || null;
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [folder, setFolder] = useState(null); // { id, abs, rel, name }
  const [scan, setScan] = useState(null); // { files, others, truncated }
  const [kind, setKind] = useState("core");
  const [setLabel, setSetLabel] = useState("");
  const [route, setRoute] = useState("names");
  const [templates, setTemplates] = useState([""]);
  const [parts, setParts] = useState(null);
  const [guessed, setGuessed] = useState(null);
  const [holeFromFolder, setHoleFromFolder] = useState(false);
  const [fixedHole, setFixedHole] = useState("");
  const [table, setTable] = useState(null); // { name, headers, rows }
  const [mapping, setMapping] = useState(null);
  const [aliases, setAliases] = useState({});
  const [unit, setUnit] = useState(null); // #5746 — true: feet; null: what the names or the table say
  const [seen, setSeen] = useState({}); // the counts pressed by hand: { status: shown? }
  const [fine, setFine] = useState(false);
  const tableRef = useRef(null);
  const cls = useMemo(() => classifyFiles(scan?.files || []), [scan]);
  const fieldName = FIELD(), patternWord = tr("Pattern"), addWord = tr("Add photos");

  const pick = async () => {
    setError(null); setBusy(true);
    try {
      const id = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      const r = await photoPickFolder({ id, projectPath });
      if (!r?.ok) { if (!r?.canceled) setError(r?.error || tr("Folder not opened")); return; }
      const same = (project?.corePhotos?.roots || []).find((x) => String(x.abs || "").toLowerCase() === String(r.abs).toLowerCase());
      let useId = id;
      if (same) { const g = await photoOpenRoot({ id: same.id, abs: r.abs, confirm: true }); if (g?.ok && g.found) useId = same.id; }
      const s = await photoScan({ id: useId });
      if (!s?.ok) { setError(s?.error || tr("Folder not read")); return; }
      setFolder({ id: useId, abs: r.abs, rel: r.rel, name: r.name }); setScan(s); markRoot(useId, "ok"); setAliases({}); setUnit(null); setSeen({});
      readNames(classifyFiles(s.files));
    } finally { setBusy(false); }
  };

  const readNames = ({ photos }) => {
    const g = guessTemplate(photos.map((f) => f.rel), holeIds);
    setGuessed(g); setParts(g.parts?.length ? g.parts : null); setHoleFromFolder(!!g.holeFromFolder);
    setTemplates([g.template || ""]);
    setRoute(g.template && !g.needsTable ? "names" : g.needsTable ? "table" : "names");
    setFine(!g.template && !g.needsTable && photos.length > 0); // no pattern seen: the box to write one in is open
  };
  const setRole = (i, role) => { const next = parts.map((p, k) => (k === i ? { ...p, role } : p)); setParts(next); setTemplates((t) => [templateFromParts(next), ...t.slice(1)]); };
  const editTemplate = (i, v) => { setTemplates((t) => t.map((x, k) => (k === i ? v : x))); if (i === 0) setParts(null); };

  const loadTable = async (file) => {
    setError(null);
    try { const t = await readPhotoTable(file); setTable({ name: file.name, headers: t.headers, rows: t.rows }); setMapping(guessTableMapping(t.headers)); setUnit(null); }
    catch (err) { setError(err.message); }
  };

  const used = templates.filter((t) => t.trim());
  const checks = templates.map((t, i) => (t.trim() || i === 0 ? templateCheck(t, { holeFromFolder, fixedHole }) : { ok: true }));
  const namesReady = used.length > 0 && checks.every((c) => c.ok);
  const tableObjs = useMemo(() => (table && mapping ? tableObjects(table.headers, table.rows, mapping) : []), [table, mapping]);
  const tableReady = !!table && mapping && mapping.from >= 0 && mapping.to >= 0 && (mapping.hole >= 0 || fixedHole.trim()) && (mapping.file >= 0 || (mapping.box >= 0 && used.length > 0 && checks[0].ok));
  const ready = route === "names" ? namesReady : tableReady;

  const feet = unit ?? (route === "names" ? used.some((t) => t.includes("{from}")) && namesFeet(cls.photos.map((f) => f.rel)) : !!table && !!mapping && tableFeet(table.headers, table.rows[0], [mapping.from, mapping.to]));
  // the check: every file with a status
  const result = useMemo(() => {
    if (!scan || !ready) return null;
    const opts = { holeIds, aliases, holeFromFolder: route === "names" && holeFromFolder, fixedHole: fixedHole.trim() };
    let out;
    if (route === "names") out = buildFromTemplates(cls, used, opts);
    else if (mapping.file >= 0) out = rowsFromTable(tableObjs, cls, { holeIds, aliases, fixedHole: fixedHole.trim() });
    else { const b = buildFromTemplates(cls, used.slice(0, 1), opts); out = joinBoxTable(b.rows, tableObjs, { holeIds, aliases }); out.report = { ...b.report, ...out.report, files: b.report.files, supported: b.report.supported, convert: b.report.convert, other: b.report.other, notPictures: b.report.notPictures }; }
    out = inMetres(out, feet);
    return { ...out, ...analyseIntervals(out.rows), past: pastEnd(out.rows, collars) };
  }, [scan, feet, collars, ready, route, templates, holeFromFolder, fixedHole, mapping, tableObjs, aliases, holeIds]);  

  const suggestions = useMemo(() => {
    const m = new Map();
    for (const r of result?.rows || []) if (r.status === "unknownHole" && r.suggest && r.rawHole) m.set(r.rawHole, r.suggest);
    return [...m];
  }, [result]);
  const unknownNames = useMemo(() => [...new Set((result?.rows || []).filter((r) => r.status === "unknownHole").map((r) => r.rawHole))], [result]);

  const add = () => {
    const rows = result.rows.filter((r) => r.status === "ok");
    const items = itemsOf(rows, folder.id, { kind, label: setLabel.trim() });
    setProjectCorePhotos((cp) => {
      const roots = (cp?.roots || []).filter((r) => r.id !== folder.id);
      const was = (cp?.roots || []).find((r) => r.id === folder.id);
      roots.push({ id: folder.id, label: folder.name, abs: folder.abs, rel: folder.rel, seen: Date.now(), rotate: was?.rotate || 0 });
      return { roots, items: mergeItems(cp?.items, items) };
    });
    onAdded?.({ count: items.length, holes: [...new Set(items.map((i) => i.hole_id))] });
  };

  const rep = result?.report, stat = STATUS(), known = holeIds.length > 0;
  const counts = rep ? Object.keys(stat).filter((k) => rep[k] > 0).sort((a, b) => (b === "ok") - (a === "ok") || rep[b] - rep[a]) : [], allReady = counts.every((k) => k === "ok");
  const pressed = (k) => seen[k] ?? (allReady || k !== "ok"); // the problems, as it opens; with none, the files that are ready
  const rows = rep ? result.rows.filter((r) => pressed(r.status)) : guessed ? cls.photos : [];
  const others = cls.other + (scan?.others || 0);
  // a table of files: the photos it does not name (each other way counts every photo)
  const unnamed = useMemo(() => { if (!result || route !== "table" || !(mapping?.file >= 0)) return 0; const named = new Set(result.rows.map((r) => r.rel)); return cls.photos.filter((f) => !named.has(f.rel)).length; }, [result, route, mapping, cls]);
  const boxes = route === "table" && !!table && !!mapping && mapping.file < 0, patterns = route === "names" ? !!guessed : boxes, oneHole = route === "table" ? !(mapping?.hole >= 0) : !!guessed;
  const place = (x) => tr("{hole} {from}–{to} m", { hole: x.hole_id, from: num(x.from), to: num(x.to) });
  const warns = rep ? [
    rep.unchecked > 0 && [tr("No collars: {n} unchecked", { n: rep.unchecked })],
    result.past > 0 && [tr("Past hole end: {n}", { n: result.past })],
    result.overlaps.length > 0 && [tr("{n} overlaps", { n: result.overlaps.length }), place(result.overlaps[0])],
  ].filter(Boolean) : [];
  const changes = changedOf([["One hole", fixedHole.trim(), ""], ...(route === "names" ? [["Hole from folder name", known && holeFromFolder, false], ["Pattern", templates.length > 1 || (!!guessed?.parts?.length && !parts), false]] : [])]);

  const render = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 11, flex: 1, minWidth: 0, minHeight: 0 }} data-photo-check="">
      <div style={line}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", minWidth: 0 }}>{tr("Folder")}
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button type="button" className="gs-btn" disabled={busy || !canUsePhotos()} onClick={pick} title={tr("Read in place, never copied.")}>{folder ? tr("Change folder…") : tr("Choose folder…")}</button>
            {folder && <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", maxWidth: 190, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={folder.abs}>{folder.name}</span>}
          </div>
        </div>
        <Field label={tr("Kind")}><select value={kind} onChange={(e) => setKind(e.target.value)} style={inputStyle}><option value="core">{tr("Core")}</option><option value="chips">{tr("RC chips")}</option></select></Field>
        <Field label={tr("Photo label")} title={tr("Label (optional)")}><input value={setLabel} onChange={(e) => setSetLabel(e.target.value)} placeholder={tr("dry, wet, UV…")} style={{ ...inputStyle, width: 130 }} /></Field>
        {guessed && <Field label={tr("Depths from")}><select data-photo-route="" value={route} onChange={(e) => setRoute(e.target.value)} style={inputStyle}><option value="names">{tr("File names")}</option><option value="table">{tr("A table")}</option></select></Field>}
        {(route === "table" ? table : guessed) && <DepthUnit feet={feet} onChange={setUnit} />}
      </div>
      {!canUsePhotos() && <div style={S.warn}>{tr("Needs the desktop app")}</div>}
      {scan && !cls.photos.length && <div style={S.warn}>{tr("No photos found")}</div>}
      {scan?.truncated && <div style={S.warn}>{tr("First 50,000 files only")}</div>}
      {folder && /onedrive/i.test(folder.abs) && <div style={S.note}>{tr("OneDrive: online-only photos open slowly.")}</div>}
      {route === "names" && guessed && cls.photos.length > 0 && !guessed.sure && <div style={S.warn}>{guessed.why || (guessed.template ? tr("Check the pattern") : tr("No hole or depths in the names"))}</div>}
      {route === "names" && parts && (
        <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }} data-photo-parts="">{tr("Name parts")}
          <div dir="ltr" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {parts.map((p, i) => p.c === "S" ? <span key={i} style={{ alignSelf: "flex-end", padding: "7px 0", fontFamily: "monospace" }}>{p.text}</span> : (
              <label key={i} style={{ display: "flex", flexDirection: "column", gap: 2, alignItems: "stretch" }}>
                <span style={{ fontFamily: "monospace", textAlign: "center" }}>{p.text}</span>
                <select value={p.role} onChange={(e) => setRole(i, e.target.value)} aria-label={tr("What {text} is", { text: p.text })} style={inputStyle}>{ROLES.map((r) => <option key={r} value={r}>{fieldName[r]}</option>)}</select>
              </label>
            ))}
            <span style={{ alignSelf: "flex-end", padding: "7px 0", fontFamily: "monospace" }}>{cls.photos.find((p) => p.rel.includes(parts.map((x) => x.text).join("")))?.rel.match(/\.[^./]+$/)?.[0]}</span>
          </div>
        </div>
      )}
      {route === "table" && (
        <div style={line} data-photo-mapping="">
          <input ref={tableRef} type="file" accept=".csv,.tsv,.txt,.xlsx" aria-label={tr("Table file")} style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) loadTable(f); }} />
          <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", minWidth: 0 }}>{tr("Table file")}
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button type="button" className="gs-btn" onClick={() => tableRef.current?.click()}>{tr("Choose file…")}</button>
              {table && <span title={table.name} style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", maxWidth: 170, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{table.name}</span>}
            </div>
          </div>
          {table && mapping && ["hole", "from", "to", "file", "box", "label"].map((k) => (
            <Field key={k} label={fieldName[k]}><select value={mapping[k]} onChange={(e) => setMapping({ ...mapping, [k]: Number(e.target.value) })} style={{ ...inputStyle, maxWidth: 110 }}><option value={-1}>{tr("(none)")}</option>{table.headers.map((h, i) => <option key={i} value={i}>{h || `${tr("Column")} ${i + 1}`}</option>)}</select></Field>
          ))}
        </div>
      )}
      {scan && (
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center", fontSize: "var(--font-size-sm)" }} role="group" aria-label={tr("Result")} data-photo-scan="">
          {counts.map((k) => <button key={k} type="button" data-btn-own="" className="gs-chip" data-photo-status={k} aria-pressed={pressed(k)} title={k === "unknownHole" ? unknownNames.slice(0, 8).join(", ") : undefined} onClick={() => setSeen({ ...seen, [k]: !pressed(k) })}>{stat[k]} <b>{rep[k].toLocaleString()}</b></button>)}
          <span style={{ flex: 1 }} />
          {unnamed > 0 && <span className="ge-stat">{tr("Not in the table")} <b>{unnamed.toLocaleString()}</b></span>}
          {cls.convert > 0 && <span className="ge-stat" title={tr("{n} HEIC/TIFF: convert to JPEG or PNG", { n: cls.convert })}>HEIC/TIFF <b>{cls.convert.toLocaleString()}</b></span>}
          {others > 0 && <span className="ge-stat" title={tr("{n} other files skipped", { n: others })}>{tr("Other files")} <b>{others.toLocaleString()}</b></span>}
        </div>
      )}
      {warns.length > 0 && <div style={S.warn} data-photo-warn="">{warns.map(([text, title], i) => <React.Fragment key={text}>{i > 0 && " · "}<span title={title}>{text}</span></React.Fragment>)}</div>}
      {rep && result.gaps.length > 0 && <div style={S.note} title={place(result.gaps[0])}>{tr("{n} gaps over 0.5 m", { n: result.gaps.length })}</div>}
      {suggestions.length > 0 && (
        <div style={{ ...S.warn, display: "flex", gap: 10, alignItems: "center" }}>
          <span style={{ flex: 1 }}>{tr("{n} spelt differently", { n: suggestions.length })} {suggestions.slice(0, 3).map(([a, b]) => `${a} → ${b}`).join(", ")}</span>
          <button type="button" className="gs-btn gs-btn--sm" onClick={() => setAliases((a) => ({ ...a, ...Object.fromEntries(suggestions) }))}>{tr("Use these holes")}</button>
        </div>
      )}
      {scan && cls.photos.length > 0 && <Files rows={rows} fieldName={fieldName} stat={stat} onHole={(raw, id) => setAliases((a) => ({ ...a, [raw.trim()]: id }))} />}
      {(patterns || oneHole) && (
        <AdvancedFold summary={patterns ? tr("Fine-tune… (pattern, one hole)") : tr("Fine-tune…")} changes={changes} open={fine} onToggle={(e) => setFine(e.currentTarget.open)} style={{ marginBottom: 0, flexShrink: 0 }}>
          <div style={{ ...line, gap: 16 }}>
            {patterns && (
              <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: "0 1 440px", minWidth: 260, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{route === "names" ? patternWord : tr("Box pattern")}
                {templates.map((t, i) => (route === "names" || i === 0) && (
                  <div key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input dir="ltr" value={t} onChange={(e) => editTemplate(i, e.target.value)} aria-label={patternWord} placeholder="{hole}_{from}_{to}" style={{ ...inputStyle, flex: 1, fontFamily: "monospace" }} />
                    {i > 0 && <button type="button" className="gs-btn" onClick={() => setTemplates((x) => x.filter((_, k) => k !== i))}>{tr("Remove")}</button>}
                    {route === "names" && i === 0 && <button type="button" className="gs-btn" onClick={() => setTemplates((t) => [...t, ""])}>{tr("Add pattern")}</button>}
                    {!checks[i]?.ok && t.trim() && <span style={{ color: "var(--color-danger-fg)", fontSize: "var(--font-size-sm)" }}>{checks[i].error}</span>}
                  </div>
                ))}
              </div>
            )}
            {oneHole && <Field label={tr("One hole (optional)")}><input value={fixedHole} onChange={(e) => setFixedHole(e.target.value)} style={{ ...inputStyle, width: 130 }} /></Field>}
            {route === "names" && known && <label style={{ display: "flex", gap: 6, alignItems: "center", minHeight: 32, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}><input type="checkbox" checked={holeFromFolder} onChange={(e) => setHoleFromFolder(e.target.checked)} />{tr("Hole from folder name")}</label>}
          </div>
          {patterns && <div style={{ ...S.note, marginTop: 6 }}>{tr("Fields: {fields}", { fields: "{hole} {from} {to} {box} {label} {skip}" })}</div>}
        </AdvancedFold>
      )}
    </div>
  );
  const primary = { label: rep ? tr(rep.ok === 1 ? "Add 1 photo" : "Add {n} photos", { n: rep.ok }) : addWord, disabled: !rep || rep.ok === 0, onClick: add, attrs: { "data-photos-add": "" } };
  const hint = !guessed || !cls.photos.length ? undefined : !ready ? (route === "names" || (boxes && mapping.from >= 0 && mapping.to >= 0) ? tr("Pattern needed") : tr("Table needed")) : rep?.ok === 0 ? tr("None ready") : undefined;
  return <StepDialog asks inlineHint title={addWord} onClose={onClose} steps={[{ key: "photos", label: addWord, render, primary, hint }]} at={0} onAt={() => {}} error={error} zIndex={80} width="min(1120px, 95vw)" panelStyle={scan ? { height: "min(90vh, 900px)" } : undefined} />;
}

// every file with what was read in its name: rows of one height, so a folder of 50,000 scrolls like one of 50
const ROW_H = 25;
const th = { padding: "6px 9px", fontWeight: 600, color: "var(--color-text-secondary)", borderBottom: "1px solid var(--color-border)", position: "sticky", top: 0, zIndex: 1, background: "var(--color-bg)", whiteSpace: "nowrap", textAlign: "start" };
const td = { padding: "0 9px", borderBottom: "1px solid var(--color-border-subtle)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
function Files({ rows, fieldName, stat, onHole }) {
  const { scrollRef, onScroll, startIndex, endIndex, topPad, bottomPad } = useVirtualRows(rows.length, ROW_H);
  const labels = useMemo(() => rows.some((r) => r.label), [rows]), end = { textAlign: "end" }, wide = labels ? 7 : 6;
  const pad = (h) => h > 0 && <tr style={{ height: h }}><td colSpan={wide} style={{ padding: 0, border: "none" }} /></tr>;
  return (
    <div ref={scrollRef} onScroll={onScroll} style={{ flex: "1 1 0", minHeight: 150, overflow: "auto", border: "1px solid var(--color-border)", borderRadius: 6 }}>
      <table data-photo-files="" style={{ width: "100%", tableLayout: "fixed", borderCollapse: "separate", borderSpacing: 0, fontSize: "var(--font-size-sm)" }}>
        <thead><tr><th style={th}>{fieldName.file}</th><th style={{ ...th, width: "15%" }}>{fieldName.hole}</th><th style={{ ...th, width: "9%" }}>{fieldName.box}</th><th style={{ ...th, ...end, width: "10%" }}>{tr("From (m)")}</th><th style={{ ...th, ...end, width: "10%" }}>{tr("To (m)")}</th>{labels && <th style={{ ...th, width: "10%" }}>{fieldName.label}</th>}<th style={{ ...th, width: "15%" }}>{tr("Result")}</th></tr></thead>
        <tbody>
          {pad(topPad)}
          {rows.slice(startIndex, endIndex).map((r, i) => (
            <tr key={startIndex + i} style={{ height: ROW_H }}>
              <td dir="ltr" title={r.rel} style={{ ...td, fontFamily: "monospace" }}>{r.rel}</td>
              <td style={td}>{r.choices ? (
                <select aria-label={`${fieldName.hole} ${r.rawHole}`} value="" onChange={(e) => onHole(r.rawHole, e.target.value)} style={{ maxWidth: "100%", height: 21, font: "inherit" }}>{/* #5419 — two collars fit the name */}
                  <option value="">{r.rawHole}</option>{r.choices.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>) : r.hole_id || r.rawHole}</td>
              <td style={td}>{r.box}</td><td style={{ ...td, ...end }}>{num(r.from)}</td><td style={{ ...td, ...end }}>{num(r.to)}</td>{labels && <td style={td}>{r.label}</td>}
              <td style={{ ...td, color: r.status === "ok" ? "var(--color-success-fg)" : "var(--color-warn-text)" }}>{stat[r.status]}</td>
            </tr>
          ))}
          {pad(bottomPad)}
        </tbody>
      </table>
      {!rows.length && <div style={{ padding: 8, ...S.note }}>{tr("No files")}</div>}
    </div>
  );
}
