// TASKS.csv #5296 — add core or RC chip-tray photos to the project. Three steps: the folder, how the names (or a table) give the hole and depths, and a check that counts
// every file before anything is added. Each company names photos its own way, so the pattern is the main road, not a fallback: GeoStrix reads the names, offers the
// pattern it sees with three example readings, and the person confirms or edits which part is the hole, the depths, the box number or the label. Nothing is guessed silently
// and nothing is dropped silently (design note: Review data/Core photos 5296). The pictures are never copied: the project keeps the folder and each photo's relative path.
import React, { useMemo, useState } from "react";
import StepDialog, { stepDialogStyles as S } from "./StepDialog.jsx";
import { t as tr } from "../lib/i18n.js";
import { useStore } from "../lib/store.jsx";
import { photoPickFolder, photoScan, photoOpenRoot, canUsePhotos } from "../lib/corePhotos/bridge.js";
import { markRoot } from "../lib/corePhotos/rootAccess.js";
import { guessTemplate, templateCheck, templateFromParts, applyTemplates } from "../lib/corePhotos/names.js";
import DepthUnit from "./DepthUnit.jsx"; // TASKS.csv #5746
import { tableFeet, namesFeet } from "../lib/depthUnit.js";
import { classifyFiles, buildFromTemplates, guessTableMapping, tableObjects, rowsFromTable, joinBoxTable, analyseIntervals, itemsOf, mergeItems, inMetres, metresOf, pastEnd } from "../lib/corePhotos/records.js";
import { readPhotoTable } from "../lib/corePhotos/tableFile.js";

const ROLES = ["hole", "from", "to", "box", "label", "skip", "literal"];
// TASKS.csv #5296 — one set of short labels serves the parts of a name, the table's columns and the Check step's headings; a status is the Check step's result and its count.
const FIELD = () => ({ hole: tr("Hole"), from: tr("From"), to: tr("To"), box: tr("Box"), label: tr("Label"), file: tr("File"), skip: tr("Ignore"), literal: tr("Text") });
const STATUS = () => ({
  ok: tr("Ready"), noMatch: tr("No match"), badDepth: tr("Bad depths"), unknownHole: tr("Unknown hole"), noFile: tr("No file"),
  fileAmbiguous: tr("Several files"), boxNotInTable: tr("Box not in table"), boxAmbiguous: tr("Box twice in table"), needsDepths: tr("Needs depths"),
});
const inputStyle = { ...S.input, width: "auto", minWidth: 0 };
const num = (n) => (Number.isFinite(n) ? String(Math.round(n * 100) / 100) : "");

export default function CorePhotosDialog({ onClose, onAdded }) {
  const store = useStore();
  const { collars = [], project, setProjectCorePhotos, workspaceTabs = [], activeTabId } = store;
  const holeIds = useMemo(() => collars.map((c) => c.hole_id), [collars]);
  const projectPath = workspaceTabs.find((t) => t.id === activeTabId)?.filePath || null;
  const [at, setAt] = useState(0);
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
  const [onlyProblems, setOnlyProblems] = useState(true);
  const cls = useMemo(() => classifyFiles(scan?.files || []), [scan]);
  const fieldName = FIELD(), nextWord = tr("Next"), patternWord = tr("Pattern"), addWord = tr("Add photos");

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
      setFolder({ id: useId, abs: r.abs, rel: r.rel, name: r.name }); setScan(s); markRoot(useId, "ok"); setParts(null); setGuessed(null); setAliases({}); setUnit(null);
    } finally { setBusy(false); }
  };

  const goNames = () => {
    const g = guessTemplate(cls.photos.map((f) => f.rel), holeIds);
    setGuessed(g); setParts(g.parts?.length ? g.parts : null); setHoleFromFolder(!!g.holeFromFolder);
    setTemplates([g.template || ""]);
    setRoute(g.template && !g.needsTable ? "names" : g.needsTable ? "table" : "names");
    setAt(1);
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

  const rep = result ? { ...result.report, notPictures: scan.others || 0, files: result.report.files + (scan.others || 0) } : null; // files that are not pictures are counted too
  const shown = (result?.rows || []).filter((r) => !onlyProblems || r.status !== "ok").slice(0, 80);
  const known = holeIds.length > 0;
  const stat = STATUS();

  const steps = [
    { key: "folder", label: tr("Folder"),
      render: () => (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1, minWidth: 320 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button type="button" className="gs-btn" disabled={busy || !canUsePhotos()} onClick={pick} title={tr("Read in place, never copied.")}>{folder ? tr("Change folder…") : tr("Choose folder…")}</button>
            {folder && <span style={{ fontSize: "var(--font-size-base)" }} title={folder.abs}>{folder.name}</span>}
          </div>
          {!canUsePhotos() && <div style={S.warn}>{tr("Needs the desktop app")}</div>}
          {scan && (
            <div style={S.note} data-photo-scan="">
              {tr("{n} photos found", { n: cls.photos.length })}
              {cls.convert > 0 && <> {tr("{n} HEIC/TIFF: convert to JPEG or PNG", { n: cls.convert })}</>}
              {cls.other + (scan.others || 0) > 0 && <> {tr("{n} other files skipped", { n: cls.other + (scan.others || 0) })}</>}
              {scan.truncated && <> {tr("First 50,000 files only")}</>}
            </div>
          )}
          {folder && /onedrive/i.test(folder.abs) && <div style={S.note}>{tr("OneDrive: online-only photos open slowly.")}</div>}
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}><span style={S.label}>{tr("Kind")}</span>
            <select value={kind} onChange={(e) => setKind(e.target.value)} style={inputStyle}><option value="core">{tr("Core")}</option><option value="chips">{tr("RC chips")}</option></select></label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}><span style={S.label}>{tr("Label (optional)")}</span>
            <input value={setLabel} onChange={(e) => setSetLabel(e.target.value)} placeholder={tr("dry, wet, UV…")} style={inputStyle} /></label>
        </div>
      ),
      primary: { label: nextWord, disabled: !cls.photos.length, onClick: goNames }, hint: folder && !cls.photos.length ? tr("No photos found") : undefined },
    { key: "names", label: tr("Names"),
      render: () => (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1, minWidth: 360 }}>
          <div style={{ display: "flex", gap: 14 }} role="radiogroup" aria-label={tr("Depths")}>
            <label><input type="radio" name="cp-route" checked={route === "names"} onChange={() => setRoute("names")} /> {tr("From the names")}</label>
            <label><input type="radio" name="cp-route" checked={route === "table"} onChange={() => setRoute("table")} /> {tr("From a table")}</label>
          </div>
          {route === "names" && guessed && (guessed.template
            ? <div style={S.note}>{guessed.sure ? tr("{fits} of {of} names read", { fits: guessed.fits, of: guessed.of }) : (guessed.why || tr("Check the pattern"))}</div>
            : <div style={S.warn}>{guessed.why || tr("No hole or depths in the names")}</div>)}
          {(route === "names" || (table && mapping && mapping.file < 0)) && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={S.label}>{route === "names" ? patternWord : tr("Box pattern")}</span>
              {templates.map((t, i) => (route === "names" || i === 0) && (
                <div key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <input value={t} onChange={(e) => editTemplate(i, e.target.value)} aria-label={patternWord} placeholder="{hole}_{from}_{to}" style={{ ...inputStyle, flex: 1, fontFamily: "monospace" }} />
                  {i > 0 && <button type="button" className="gs-btn gs-btn--sm" onClick={() => setTemplates((x) => x.filter((_, k) => k !== i))}>{tr("Remove")}</button>}
                  {!checks[i]?.ok && t.trim() && <span style={{ color: "var(--color-danger-fg)", fontSize: "var(--font-size-sm)" }}>{checks[i].error}</span>}
                </div>
              ))}
              {route === "names" && <div><button type="button" className="gs-btn gs-btn--sm" onClick={() => setTemplates((t) => [...t, ""])}>{tr("Add pattern")}</button></div>}
              <div style={S.note}>{tr("Fields: {fields}", { fields: "{hole} {from} {to} {box} {label} {skip}" })}</div>
            </div>
          )}
          {route === "names" && parts && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }} data-photo-parts="">
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {parts.map((p, i) => p.c === "S" ? <span key={i} style={{ alignSelf: "flex-end", fontFamily: "monospace" }}>{p.text}</span> : (
                  <label key={i} style={{ display: "flex", flexDirection: "column", gap: 2, alignItems: "stretch" }}>
                    <span style={{ fontFamily: "monospace", textAlign: "center" }}>{p.text}</span>
                    <select value={p.role} onChange={(e) => setRole(i, e.target.value)} aria-label={tr("What {text} is", { text: p.text })} style={{ ...inputStyle, padding: "2px 4px" }}>{ROLES.map((r) => <option key={r} value={r}>{fieldName[r]}</option>)}</select>
                  </label>
                ))}
              </div>
            </div>
          )}
          {route === "names" && namesReady && (
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }} data-photo-examples="">
              <span style={S.label}>{tr("Examples")}</span>
              {exampleNames(cls.photos, used, { holeFromFolder, fixedHole }).map((e) => (
                <div key={e.rel} style={{ fontSize: "var(--font-size-sm)", fontFamily: "monospace" }}>{e.rel} → {e.parsed ? [e.parsed.hole || "?", e.parsed.from != null ? `${num(metresOf(e.parsed.from, feet))}–${num(metresOf(e.parsed.to, feet))} m` : "", e.parsed.box ? `${fieldName.box} ${e.parsed.box}` : "", e.parsed.label].filter(Boolean).join(" · ") : stat.noMatch}</div>
              ))}
            </div>
          )}
          {route === "table" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <input type="file" accept=".csv,.tsv,.txt,.xlsx" aria-label={tr("Table file")} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) loadTable(f); }} />
              {table && mapping && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(120px, 1fr))", gap: 8 }} data-photo-mapping="">
                  {["hole", "from", "to", "file", "box", "label"].map((k) => (
                    <label key={k} style={{ display: "flex", flexDirection: "column", gap: 2 }}><span style={S.label}>{fieldName[k]}</span>
                      <select value={mapping[k]} onChange={(e) => setMapping({ ...mapping, [k]: Number(e.target.value) })} style={inputStyle}><option value={-1}>{tr("(none)")}</option>{table.headers.map((h, i) => <option key={i} value={i}>{h || `${tr("Column")} ${i + 1}`}</option>)}</select></label>
                  ))}
                </div>
              )}
            </div>
          )}
          {(route === "table" ? table : guessed) && <DepthUnit feet={feet} onChange={setUnit} style={{ alignSelf: "flex-start" }} />}
          {(route === "table" ? !(mapping?.hole >= 0) : !!guessed) && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {route === "names" && known && <label><input type="checkbox" checked={holeFromFolder} onChange={(e) => setHoleFromFolder(e.target.checked)} /> {tr("Hole from folder name")}</label>}
              <label style={{ display: "flex", flexDirection: "column", gap: 2 }}><span style={S.label}>{tr("One hole (optional)")}</span>
                <input value={fixedHole} onChange={(e) => setFixedHole(e.target.value)} style={inputStyle} /></label>
            </div>
          )}
        </div>
      ),
      primary: { label: nextWord, disabled: !ready, onClick: () => { setError(null); setAt(2); } },
      hint: !ready ? (route === "names" ? tr("Pattern needed") : tr("Table needed")) : undefined },
    { key: "check", label: tr("Check"),
      render: () => !rep ? <div style={S.note}>{tr("Nothing to check")}</div> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, minWidth: 420 }} data-photo-check="">
          <div style={{ fontSize: "var(--font-size-base)" }} role="status">{tr("{ok} of {files} ready", { ok: rep.ok, files: rep.files })}</div>
          <div style={S.note} title={unknownNames.slice(0, 8).join(", ")}>{Object.keys(stat).filter((k) => k !== "ok" && rep[k] > 0).map((k) => `${stat[k]} ${rep[k]}`).join(" · ")}</div>
          {rep.unchecked > 0 && <div style={S.warn}>{tr("No collars: {n} unchecked", { n: rep.unchecked })}</div>}
          {result.past > 0 && <div style={S.warn}>{tr("Past hole end: {n}", { n: result.past })}</div>}
          {result.overlaps.length > 0 && <div style={S.warn} title={tr("{hole} {from}–{to} m", { hole: result.overlaps[0].hole_id, from: num(result.overlaps[0].from), to: num(result.overlaps[0].to) })}>{tr("{n} overlaps", { n: result.overlaps.length })}</div>}
          {result.gaps.length > 0 && <div style={S.note} title={tr("{hole} {from}–{to} m", { hole: result.gaps[0].hole_id, from: num(result.gaps[0].from), to: num(result.gaps[0].to) })}>{tr("{n} gaps over 0.5 m", { n: result.gaps.length })}</div>}
          {suggestions.length > 0 && (
            <div style={S.warn}>
              {tr("{n} spelt differently", { n: suggestions.length })} {suggestions.slice(0, 3).map(([a, b]) => `${a} → ${b}`).join(", ")}
              {" "}<button type="button" className="gs-btn gs-btn--sm" onClick={() => setAliases((a) => ({ ...a, ...Object.fromEntries(suggestions) }))}>{tr("Use these holes")}</button>
            </div>
          )}
          <label><input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} /> {tr("Problems only")}</label>
          <div style={{ maxHeight: 220, overflow: "auto", border: "1px solid var(--color-border-light)", borderRadius: 6 }}>
            <table style={{ width: "100%", fontSize: "var(--font-size-sm)", borderCollapse: "collapse" }}>
              <thead><tr><th style={{ textAlign: "start", padding: 4 }}>{fieldName.file}</th><th style={{ textAlign: "start", padding: 4 }}>{fieldName.hole}</th><th style={{ textAlign: "end", padding: 4 }}>{fieldName.from}</th><th style={{ textAlign: "end", padding: 4 }}>{fieldName.to}</th><th style={{ textAlign: "start", padding: 4 }}>{tr("Result")}</th></tr></thead>
              <tbody>{shown.map((r, i) => (
                <tr key={i}><td style={{ padding: "2px 4px", fontFamily: "monospace" }}>{r.rel}</td><td style={{ padding: "2px 4px" }}>{r.choices ? (
                  <select aria-label={`${fieldName.hole} ${r.rawHole}`} value="" onChange={(e) => setAliases((a) => ({ ...a, [r.rawHole.trim()]: e.target.value }))}>{/* #5419 — two collars fit the name */}
                    <option value="">{r.rawHole}</option>{r.choices.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>) : r.hole_id || r.rawHole}</td><td style={{ padding: "2px 4px", textAlign: "end" }}>{num(r.from)}</td><td style={{ padding: "2px 4px", textAlign: "end" }}>{num(r.to)}</td>
                  <td style={{ padding: "2px 4px", color: r.status === "ok" ? "var(--color-success-fg)" : "var(--color-warn-text)" }}>{stat[r.status]}</td></tr>
              ))}</tbody>
            </table>
            {!shown.length && <div style={{ padding: 8, ...S.note }}>{onlyProblems ? tr("All ready") : tr("No files")}</div>}
          </div>
        </div>
      ),
      primary: { label: rep ? tr(rep.ok === 1 ? "Add 1 photo" : "Add {n} photos", { n: rep.ok }) : addWord, disabled: !rep || rep.ok === 0, onClick: add, attrs: { "data-photos-add": "" } },
      hint: rep && rep.ok === 0 ? tr("None ready") : undefined },
  ];
  return <StepDialog asks title={addWord} onClose={onClose} steps={steps} at={at} onAt={setAt} error={error} zIndex={80} width="min(860px, 96vw)" />;
}

// three names of the folder read with the patterns: the first, the middle and the last that fit, else the first that do not
function exampleNames(photos, templates, opts) {
  const fits = [], misses = [];
  for (const f of photos) { const p = applyTemplates(templates, f.rel, opts); (p ? fits : misses).push({ rel: f.rel, parsed: p }); if (fits.length >= 2000) break; }
  const pick = fits.length <= 3 ? fits : [fits[0], fits[Math.floor(fits.length / 2)], fits[fits.length - 1]];
  return pick.length ? pick : misses.slice(0, 3);
}
