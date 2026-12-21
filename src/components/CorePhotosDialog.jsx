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
import { classifyFiles, buildFromTemplates, guessTableMapping, tableObjects, rowsFromTable, joinBoxTable, analyseIntervals, itemsOf, mergeItems } from "../lib/corePhotos/records.js";
import { readPhotoTable } from "../lib/corePhotos/tableFile.js";

const ROLES = ["hole", "from", "to", "box", "label", "skip", "literal"];
const roleName = (r) => ({ hole: tr("Hole"), from: tr("From"), to: tr("To"), box: tr("Box number"), label: tr("Label"), skip: tr("Ignore"), literal: tr("As written") }[r]);
const STATUS = () => ({
  ok: tr("Ready"), noMatch: tr("The name does not fit a pattern"), badDepth: tr("The depths are not an interval"), unknownHole: tr("Hole is not in the project"), noFile: tr("File not found in the folder"),
  fileAmbiguous: tr("Several files have this name"), boxNotInTable: tr("Box number is not in the table"), boxAmbiguous: tr("Box number is in the table more than once"), needsDepths: tr("Only a box number: add a table"),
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
  const [onlyProblems, setOnlyProblems] = useState(true);
  const cls = useMemo(() => classifyFiles(scan?.files || []), [scan]);

  const pick = async () => {
    setError(null); setBusy(true);
    try {
      const id = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      const r = await photoPickFolder({ id, projectPath });
      if (!r?.ok) { if (!r?.canceled) setError(r?.error || tr("The folder could not be opened.")); return; }
      const same = (project?.corePhotos?.roots || []).find((x) => String(x.abs || "").toLowerCase() === String(r.abs).toLowerCase());
      let useId = id;
      if (same) { const g = await photoOpenRoot({ id: same.id, abs: r.abs, confirm: true }); if (g?.ok && g.found) useId = same.id; }
      const s = await photoScan({ id: useId });
      if (!s?.ok) { setError(s?.error || tr("The folder could not be read.")); return; }
      setFolder({ id: useId, abs: r.abs, rel: r.rel, name: r.name }); setScan(s); markRoot(useId, "ok"); setParts(null); setGuessed(null); setAliases({});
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
    try { const t = await readPhotoTable(file); setTable({ name: file.name, headers: t.headers, rows: t.rows }); setMapping(guessTableMapping(t.headers)); }
    catch (err) { setError(err.message); }
  };

  const used = templates.filter((t) => t.trim());
  const checks = templates.map((t, i) => (t.trim() || i === 0 ? templateCheck(t, { holeFromFolder, fixedHole }) : { ok: true }));
  const namesReady = used.length > 0 && checks.every((c) => c.ok);
  const tableObjs = useMemo(() => (table && mapping ? tableObjects(table.headers, table.rows, mapping) : []), [table, mapping]);
  const tableReady = !!table && mapping && mapping.from >= 0 && mapping.to >= 0 && (mapping.hole >= 0 || fixedHole.trim()) && (mapping.file >= 0 || (mapping.box >= 0 && used.length > 0 && checks[0].ok));
  const ready = route === "names" ? namesReady : tableReady;

  // the check: every file with a status
  const result = useMemo(() => {
    if (!scan || !ready) return null;
    const opts = { holeIds, aliases, holeFromFolder: route === "names" && holeFromFolder, fixedHole: fixedHole.trim() };
    let out;
    if (route === "names") out = buildFromTemplates(cls, used, opts);
    else if (mapping.file >= 0) out = rowsFromTable(tableObjs, cls, { holeIds, aliases, fixedHole: fixedHole.trim() });
    else { const b = buildFromTemplates(cls, used.slice(0, 1), opts); out = joinBoxTable(b.rows, tableObjs, { holeIds, aliases }); out.report = { ...b.report, ...out.report, files: b.report.files, supported: b.report.supported, convert: b.report.convert, other: b.report.other, notPictures: b.report.notPictures }; }
    return { ...out, ...analyseIntervals(out.rows) };
  }, [scan, ready, route, templates, holeFromFolder, fixedHole, mapping, tableObjs, aliases, holeIds]);  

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
      purpose: tr("Choose the folder that holds the photos. GeoStrix reads them where they are and does not copy them."),
      render: () => (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1, minWidth: 320 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button type="button" className="gs-btn" disabled={busy || !canUsePhotos()} onClick={pick}>{folder ? tr("Choose another folder") : tr("Choose folder…")}</button>
            {folder && <span style={{ fontSize: "var(--font-size-base)" }} title={folder.abs}>{folder.name}</span>}
          </div>
          {!canUsePhotos() && <div style={S.warn}>{tr("Core photos need the desktop app.")}</div>}
          {scan && (
            <div style={S.note} data-photo-scan="">
              {tr("{n} photos found (JPEG or PNG).", { n: cls.photos.length })}
              {cls.convert > 0 && <> {tr("{n} HEIC or TIFF pictures are not read yet: convert them to JPEG or PNG.", { n: cls.convert })}</>}
              {cls.other > 0 && <> {tr("{n} pictures of other types (BMP, WebP, camera RAW) are not read.", { n: cls.other })}</>}
              {scan.truncated && <> {tr("Only the first 50,000 files were listed.")}</>}
            </div>
          )}
          {folder && /onedrive/i.test(folder.abs) && <div style={S.note}>{tr("This folder is in OneDrive: a photo that is only online is downloaded the first time it is opened, which can be slow.")}</div>}
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}><span style={S.label}>{tr("What the photos show")}</span>
            <select value={kind} onChange={(e) => setKind(e.target.value)} style={inputStyle}><option value="core">{tr("Core boxes")}</option><option value="chips">{tr("RC chip trays")}</option></select></label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}><span style={S.label}>{tr("Label for these photos (optional)")}</span>
            <input value={setLabel} onChange={(e) => setSetLabel(e.target.value)} placeholder={tr("dry, wet, UV…")} style={inputStyle} /></label>
          <div style={S.note}>{tr("Only metres are read. A photo name that carries its own label (dry or wet) keeps it.")}</div>
        </div>
      ),
      primary: { label: tr("Next: names"), disabled: !cls.photos.length, onClick: goNames }, hint: folder && !cls.photos.length ? tr("No JPEG or PNG photos in this folder.") : undefined },
    { key: "names", label: tr("Names"),
      purpose: tr("Say where the hole and depths are: in each photo's name, or in a table."),
      render: () => (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1, minWidth: 360 }}>
          <div style={{ display: "flex", gap: 14 }} role="radiogroup" aria-label={tr("Where the depths are")}>
            <label><input type="radio" name="cp-route" checked={route === "names"} onChange={() => setRoute("names")} /> {tr("In the photo names")}</label>
            <label><input type="radio" name="cp-route" checked={route === "table"} onChange={() => setRoute("table")} /> {tr("In a table")}</label>
          </div>
          {route === "names" && guessed && (guessed.template
            ? <div style={S.note}>{guessed.sure ? tr("GeoStrix read {fits} of {of} names with this pattern. Check it, and change any part that is wrong.", { fits: guessed.fits, of: guessed.of }) : (guessed.why || tr("Check the pattern."))}</div>
            : <div style={S.warn}>{guessed.why || tr("These names do not say which hole or depth a photo is.")} {tr("Write the pattern yourself, or use a table.")}</div>)}
          {(route === "names" || (table && mapping && mapping.file < 0)) && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={S.label}>{route === "names" ? tr("Pattern") : tr("Pattern for the box number")}</span>
              {templates.map((t, i) => (route === "names" || i === 0) && (
                <div key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <input value={t} onChange={(e) => editTemplate(i, e.target.value)} aria-label={tr("Pattern")} placeholder="{hole}_{from}_{to}" style={{ ...inputStyle, flex: 1, fontFamily: "monospace" }} />
                  {i > 0 && <button type="button" className="gs-btn gs-btn--sm" onClick={() => setTemplates((x) => x.filter((_, k) => k !== i))}>{tr("Remove")}</button>}
                  {!checks[i]?.ok && t.trim() && <span style={{ color: "var(--color-danger-text)", fontSize: "var(--font-size-sm)" }}>{checks[i].error}</span>}
                </div>
              ))}
              {route === "names" && <div><button type="button" className="gs-btn gs-btn--sm" onClick={() => setTemplates((t) => [...t, ""])}>{tr("Add a pattern for the other names")}</button></div>}
              <div style={S.note}>{tr("Fields: {fields}. Everything else is written as it is in the name.", { fields: "{hole} {from} {to} {box} {label} {skip}" })}</div>
            </div>
          )}
          {route === "names" && parts && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }} data-photo-parts="">
              <span style={S.note}>{tr("Parts of {name}", { name: (guessed?.examples?.[0]?.rel || "").split("/").pop() })}</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {parts.map((p, i) => p.c === "S" ? <span key={i} style={{ alignSelf: "flex-end", fontFamily: "monospace" }}>{p.text}</span> : (
                  <label key={i} style={{ display: "flex", flexDirection: "column", gap: 2, alignItems: "stretch" }}>
                    <span style={{ fontFamily: "monospace", textAlign: "center" }}>{p.text}</span>
                    <select value={p.role} onChange={(e) => setRole(i, e.target.value)} aria-label={tr("What {text} is", { text: p.text })} style={{ ...inputStyle, padding: "2px 4px" }}>{ROLES.map((r) => <option key={r} value={r}>{roleName(r)}</option>)}</select>
                  </label>
                ))}
              </div>
            </div>
          )}
          {route === "names" && namesReady && (
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }} data-photo-examples="">
              <span style={S.label}>{tr("Three names, read")}</span>
              {exampleNames(cls.photos, used, { holeFromFolder, fixedHole }).map((e) => (
                <div key={e.rel} style={{ fontSize: "var(--font-size-sm)", fontFamily: "monospace" }}>{e.rel} → {e.parsed ? [e.parsed.hole || "?", e.parsed.from != null ? `${num(e.parsed.from)}–${num(e.parsed.to)} m` : "", e.parsed.box ? `${tr("box")} ${e.parsed.box}` : "", e.parsed.label].filter(Boolean).join(" · ") : tr("does not fit")}</div>
              ))}
            </div>
          )}
          {route === "table" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={S.note}>{tr("A table (CSV or Excel) with a row for each photo, or for each box: hole, from, to, and the file name or the box number.")}</div>
              <input type="file" accept=".csv,.tsv,.txt,.xlsx" aria-label={tr("Table file")} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) loadTable(f); }} />
              {table && mapping && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(120px, 1fr))", gap: 8 }} data-photo-mapping="">
                  {[["hole", tr("Hole")], ["from", tr("From")], ["to", tr("To")], ["file", tr("File name")], ["box", tr("Box number")], ["label", tr("Label")]].map(([k, name]) => (
                    <label key={k} style={{ display: "flex", flexDirection: "column", gap: 2 }}><span style={S.label}>{name}</span>
                      <select value={mapping[k]} onChange={(e) => setMapping({ ...mapping, [k]: Number(e.target.value) })} style={inputStyle}><option value={-1}>{tr("(none)")}</option>{table.headers.map((h, i) => <option key={i} value={i}>{h || `${tr("Column")} ${i + 1}`}</option>)}</select></label>
                  ))}
                </div>
              )}
              {table && mapping && mapping.file < 0 && mapping.box >= 0 && <div style={S.note}>{tr("The photos are found by box number: write how the box number sits in the photo names, for example {example}.", { example: "Box{box}" })}</div>}
            </div>
          )}
          {(route === "table" ? !(mapping?.hole >= 0) : !!guessed) && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {route === "names" && known && <label><input type="checkbox" checked={holeFromFolder} onChange={(e) => setHoleFromFolder(e.target.checked)} /> {tr("The hole is the name of the folder a photo is in")}</label>}
              <label style={{ display: "flex", flexDirection: "column", gap: 2 }}><span style={S.label}>{tr("One hole for every photo (optional)")}</span>
                <input value={fixedHole} onChange={(e) => setFixedHole(e.target.value)} style={inputStyle} /></label>
            </div>
          )}
        </div>
      ),
      primary: { label: tr("Next: check"), disabled: !ready, onClick: () => { setError(null); setAt(2); } },
      hint: !ready ? (route === "names" ? tr("Write a pattern that says where the hole and the depths are.") : tr("Choose the table and say which columns are the hole, from, to and the file or box.")) : undefined },
    { key: "check", label: tr("Check"),
      purpose: tr("Every file in the folder is counted. Only the photos marked Ready are added."),
      render: () => !rep ? <div style={S.note}>{tr("Nothing to check yet.")}</div> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, minWidth: 420 }} data-photo-check="">
          <div style={{ fontSize: "var(--font-size-base)" }} role="status">{tr("{ok} of {files} files are ready to add.", { ok: rep.ok, files: rep.files })}</div>
          <div style={S.note}>
            {[rep.noMatch && tr("{n} names fit no pattern.", { n: rep.noMatch }), rep.unknownHole && tr("{n} are for holes that are not in the project.", { n: rep.unknownHole }), rep.badDepth && tr("{n} have depths that are not an interval.", { n: rep.badDepth }),
              (rep.noFile + rep.fileAmbiguous) > 0 && tr("{n} table rows have no single file.", { n: rep.noFile + rep.fileAmbiguous }), (rep.boxNotInTable + rep.boxAmbiguous + rep.needsDepths) > 0 && tr("{n} photos could not be matched to a box in the table.", { n: rep.boxNotInTable + rep.boxAmbiguous + rep.needsDepths }),
              rep.convert > 0 && tr("{n} HEIC or TIFF pictures are not read: convert them to JPEG or PNG.", { n: rep.convert }), rep.other > 0 && tr("{n} pictures of other types are not read.", { n: rep.other }), rep.notPictures > 0 && tr("{n} files are not pictures.", { n: rep.notPictures })].filter(Boolean).join(" ")}
          </div>
          {rep.unchecked > 0 && <div style={S.warn}>{tr("No collars are loaded, so the hole names of {n} photos could not be checked.", { n: rep.unchecked })}</div>}
          {result.overlaps.length > 0 && <div style={S.warn}>{tr("{n} intervals overlap another photo of the same hole, for example {hole} {from}–{to} m.", { n: result.overlaps.length, hole: result.overlaps[0].hole_id, from: num(result.overlaps[0].from), to: num(result.overlaps[0].to) })}</div>}
          {result.gaps.length > 0 && <div style={S.note}>{tr("{n} gaps of more than half a metre between photos of a hole, for example {hole} {from}–{to} m.", { n: result.gaps.length, hole: result.gaps[0].hole_id, from: num(result.gaps[0].from), to: num(result.gaps[0].to) })}</div>}
          {suggestions.length > 0 && (
            <div style={S.warn}>
              {tr("{n} hole names differ only in spacing or zeros from a hole in the project.", { n: suggestions.length })} {suggestions.slice(0, 3).map(([a, b]) => `${a} → ${b}`).join(", ")}
              {" "}<button type="button" className="gs-btn gs-btn--sm" onClick={() => setAliases((a) => ({ ...a, ...Object.fromEntries(suggestions) }))}>{tr("Use these holes")}</button>
            </div>
          )}
          {unknownNames.length > suggestions.length && <div style={S.note}>{tr("Not in the project: {names}.", { names: unknownNames.filter((x) => !suggestions.some(([a]) => a === x)).slice(0, 8).join(", ") + (unknownNames.length > 8 ? "…" : "") })}</div>}
          <label><input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} /> {tr("Show only the files that need attention")}</label>
          <div style={{ maxHeight: 220, overflow: "auto", border: "1px solid var(--color-border-light)", borderRadius: 6 }}>
            <table style={{ width: "100%", fontSize: "var(--font-size-sm)", borderCollapse: "collapse" }}>
              <thead><tr><th style={{ textAlign: "start", padding: 4 }}>{tr("File")}</th><th style={{ textAlign: "start", padding: 4 }}>{tr("Hole")}</th><th style={{ textAlign: "end", padding: 4 }}>{tr("From")}</th><th style={{ textAlign: "end", padding: 4 }}>{tr("To")}</th><th style={{ textAlign: "start", padding: 4 }}>{tr("Result")}</th></tr></thead>
              <tbody>{shown.map((r, i) => (
                <tr key={i}><td style={{ padding: "2px 4px", fontFamily: "monospace" }}>{r.rel}</td><td style={{ padding: "2px 4px" }}>{r.hole_id || r.rawHole}</td><td style={{ padding: "2px 4px", textAlign: "end" }}>{num(r.from)}</td><td style={{ padding: "2px 4px", textAlign: "end" }}>{num(r.to)}</td>
                  <td style={{ padding: "2px 4px", color: r.status === "ok" ? "var(--color-success-fg)" : "var(--color-warn-text)" }}>{stat[r.status]}</td></tr>
              ))}</tbody>
            </table>
            {!shown.length && <div style={{ padding: 8, ...S.note }}>{onlyProblems ? tr("Every file is ready.") : tr("No files.")}</div>}
          </div>
        </div>
      ),
      primary: { label: rep ? tr("Add {n} photos", { n: rep.ok }) : tr("Add"), disabled: !rep || rep.ok === 0, onClick: add, attrs: { "data-photos-add": "" } },
      hint: rep && rep.ok === 0 ? tr("No photo is ready: go back and change the pattern or the table.") : undefined },
  ];
  return <StepDialog title={tr("Add core photos")} onClose={onClose} steps={steps} at={at} onAt={setAt} error={error} zIndex={80} width="min(860px, 96vw)" />;
}

// three names of the folder read with the patterns: the first, the middle and the last that fit, else the first that do not
function exampleNames(photos, templates, opts) {
  const fits = [], misses = [];
  for (const f of photos) { const p = applyTemplates(templates, f.rel, opts); (p ? fits : misses).push({ rel: f.rel, parsed: p }); if (fits.length >= 2000) break; }
  const pick = fits.length <= 3 ? fits : [fits[0], fits[Math.floor(fits.length / 2)], fits[fits.length - 1]];
  return pick.length ? pick : misses.slice(0, 3);
}
