import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { b64ToBytes } from "./base64.js"; // TASKS.csv #1114
// Bridges to Electron when available; degrades gracefully in a plain browser (dev in Vite).
const d = typeof window !== "undefined" ? window.desktop : null;

export const isDesktop = !!(d && d.isDesktop);

// TASKS.csv #398 — pdf = { pageSize, landscape } from lib/pageFormats.js pdfOptions(); omitted = A4 landscape.
export async function savePDF(suggestedName, pdf = {}) {
  if (d) return d.exportPDF({ suggestedName, ...pdf });
  // browser fallback: trigger the print dialog
  window.print();
  return { ok: false, fallback: true };
}

// TASKS.csv #909 — the printed Layout as PDF bytes (base64), no dialog: the PNG export renders a page from it
// TASKS.csv #922 — binary IPC answers arrive as a Uint8Array (the main process sends the Buffer, as fs-read-file does
// since #346). They used to come as base64 and be decoded with Uint8Array.from(atob(s), mapper): 17-19 s and +1.9 GB
// at the 64 MB download cap on the main thread (review #918).
export async function exportPDFData(opts = {}) {
  if (d?.exportPDFData) return d.exportPDFData(opts);
  return { ok: false, message: "The image export needs the desktop app." };
}

// TASKS.csv #1042 (review #1016) — #576 made the success notice wait for the write, but only 3 of 61 exports awaited it:
// a file open in Excel or held by OneDrive failed with no message. saveFile now never throws: it resolves with
// { ok, filePath, error } and announces the result ("geostrix-export-result"), which App's ExportToast shows for every
// export ("Saved to ..." / "Not saved: ..."). A caller that reports the result itself passes quiet: true.
export const EXPORT_RESULT_EVENT = "geostrix-export-result";
const announce = (detail) => { try { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail })); } catch { /* no window */ } };
// content: text, base64 text (encoding "base64"), or bytes (Uint8Array / ArrayBuffer: TASKS.csv #1040 — sent as they
// are; base64 cost a binary string, a 1.33x string and an IPC copy of it, and over ~400 MB passed V8's string limit)
// TASKS.csv #1114 — a suggested file name from user text (a line, survey or model name): letters, digits, ".", "_" and
// "-" only, at most 60 characters. Several names went to the save dialog unsanitized (a DC/IP line, a GPR file).
export const safeFileName = (s, fallback = "grid") => String(s || fallback).replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || fallback;

// TASKS.csv #4643 / #4644 — a project save passes `project` (the previous version is kept whatever its name) and `avoid` (other tabs' files)
export async function saveFile({ suggestedName, filters, content, encoding, quiet = false, project, avoid }) {
  // TASKS.csv #1097 — a UTF-8 byte-order mark on every exported CSV, so Excel on Windows reads accents, "°", "±" and "²"
  // as written instead of "Â°" (GeoStrix's own importer strips it, as do GDAL / QGIS)
  if (/\.csv$/i.test(suggestedName || "") && encoding !== "base64" && typeof content === "string" && !content.startsWith("﻿")) content = "﻿" + content;
  if (d) {
    let res;
    try { res = await d.saveFile({ suggestedName, filters, content, encoding, project, avoid }); } catch (err) { res = { ok: false, error: String(err?.message || err).replace(/^Error invoking remote method '[^']+': (?:Error: )?/, "") }; }
    res = res || { ok: false };
    // quiet: true = the caller reports the result; "success" = it reports success, the toast still shows a failure
    if ((res.ok && !quiet) || (res.error && quiet !== true)) announce({ ok: !!res.ok, filePath: res.filePath || null, error: res.error || null, name: suggestedName });
    return res;
  }
  // browser fallback: anchor download
  const blob = ArrayBuffer.isView(content) || content instanceof ArrayBuffer ? new Blob([content])
    : encoding === "base64"
    ? b64toBlob(content)
    : new Blob([content], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = suggestedName; a.click();
  URL.revokeObjectURL(url);
  return { ok: true, fallback: true };
}

// TASKS.csv #553 — write to a path the user already chose this session (the project's own file); refused by the
// main process otherwise ({ notAllowed }), and unavailable in a plain browser.
export async function saveFileTo({ filePath, content, encoding, project }) {
  if (!d?.saveFileTo) return { ok: false, notAllowed: true };
  return d.saveFileTo({ filePath, content, encoding, project });
}

export async function openFile({ filters } = {}) {
  if (d) return d.openFile({ filters });
  // browser fallback: hidden file input
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = (filters || []).flatMap((f) => f.extensions.map((e) => `.${e}`)).join(",");
    input.onchange = () => {
      const file = input.files[0];
      if (!file) return resolve({ ok: false });
      const reader = new FileReader();
      reader.onload = () => resolve({ ok: true, content: reader.result, name: file.name });
      reader.readAsText(file);
    };
    input.click();
  });
}

// TASKS.csv #2516 — every section pop-out closes when another project is loaded (the browser fallback's tabs cannot be closed from here)
// TASKS.csv #2620 — asked before anything replaces the project: false when a section has unsaved lines and the user kept them
// TASKS.csv #4000 — async: the question is asked in the app's own dialog (the main process answers when the person has), not in a blocking OS box
export async function sectionWindowsMayClose() {
  try { return d?.sectionWindowsMayClose ? (await d.sectionWindowsMayClose()) !== false : true; } catch { return true; }
}
export async function closeSectionWindows() {
  if (d?.closeSectionWindows) return d.closeSectionWindows();
  return { ok: false, fallback: true };
}

export async function openSectionWindow(payload) {
  if (d) return d.openSectionWindow((await import("./sectionPack.js")).packSectionPayload(payload)); // #2343 — the bulk as columns / typed arrays
  // browser fallback: new tab won't share memory; we stash in sessionStorage keyed by id. Reuses the
  // caller-supplied id (matching its store.sections entry) when given one, so contacts drawn in the new
  // tab relay back to the right saved section — see the CONTACTS_CHANNEL bit below.
  const id = payload?.id || `section_${Date.now()}`;
  sessionStorage.setItem(id, JSON.stringify(payload));
  window.open(`${location.origin}${location.pathname}#/section?id=${id}`, "_blank");
  return { id, fallback: true };
}


// A section pop-out relays its "snapshot to Layout" click back to the main window. In Electron this
// goes through the main process (see electron/main.js "section-snapshot"); in the plain-browser dev
// fallback (where the pop-out is just `window.open` to a new tab, not a separate OS process) a
// BroadcastChannel does the same job without needing window.opener (which "noopener"-style tabs may
// not have, and which wouldn't survive a page reload anyway).
const SNAPSHOT_CHANNEL = "geox-section-snapshot";
export async function sendSectionSnapshot(payload) {
  if (d) return d.sendSectionSnapshot(payload);
  try { new BroadcastChannel(SNAPSHOT_CHANNEL).postMessage(payload); } catch (_) {}
  return { ok: true, fallback: true };
}
export function onSectionSnapshot(cb) {
  if (d) return d.onSectionSnapshot(cb);
  try {
    const bc = new BroadcastChannel(SNAPSHOT_CHANNEL);
    const h = (e) => cb(e.data);
    bc.addEventListener("message", h);
    return () => { bc.removeEventListener("message", h); bc.close(); };
  } catch (_) { return () => {}; }
}

// TASKS.csv — cross-section contact drawing: same relay mechanism as the snapshot channel above, for a
// pop-out's drawn/edited contacts (interpreted lithological contacts on the 2D section) making their
// way back into the main window's store.sections (see App.jsx's onSectionContacts listener).
const CONTACTS_CHANNEL = "geox-section-contacts";
export async function sendSectionContacts(payload) {
  if (d) return d.sendSectionContacts(payload);
  try { new BroadcastChannel(CONTACTS_CHANNEL).postMessage(payload); } catch (_) {}
  return { ok: true, fallback: true };
}
export function onSectionContacts(cb) {
  if (d) return d.onSectionContacts(cb);
  try {
    const bc = new BroadcastChannel(CONTACTS_CHANNEL);
    const h = (e) => cb(e.data);
    bc.addEventListener("message", h);
    return () => { bc.removeEventListener("message", h); bc.close(); };
  } catch (_) { return () => {}; }
}

// TASKS.csv #33 — autosave / crash recovery. In Electron this writes a fixed userData-dir file with
// no save-dialog (electron/main.js "autosave-*"); the plain-browser dev fallback uses localStorage
// (fine here — this is GeoStrix's own app code, not a claude.ai artifact, and it's the same kind of
// "small local state that survives a reload" job sessionStorage already does for the section pop-out
// above, just needing to survive a full app restart instead of one tab's lifetime).
const AUTOSAVE_KEY = "geox-autosave";
// TASKS.csv #1975 — only the changed top-level parts of the autosave cross to the main process (see electron/main.js)
export async function autosaveWriteParts(parts) {
  if (d?.autosaveWriteParts) return d.autosaveWriteParts(parts);
  return { ok: false, unsupported: true };
}
export async function autosaveWrite(content) {
  if (d) return d.autosaveWrite({ content });
  try { localStorage.setItem(AUTOSAVE_KEY, content); return { ok: true, fallback: true }; }
  catch (err) { return { ok: false, error: err.message }; }
}
// TASKS.csv #475 — move an unreadable autosave aside (desktop); the browser fallback just drops it.
// TASKS.csv #4645 — opts.keep: a copy goes aside and the autosave stays where it is
export async function autosaveQuarantine(opts) {
  if (d && d.autosaveQuarantine) return d.autosaveQuarantine(opts);
  try { if (opts?.keep) localStorage.setItem(`${AUTOSAVE_KEY}-kept`, localStorage.getItem(AUTOSAVE_KEY)); else localStorage.removeItem(AUTOSAVE_KEY); } catch (_) { /* ignore */ }
  return { ok: false };
}
export async function autosaveRead() {
  if (d) return d.autosaveRead();
  try {
    const content = localStorage.getItem(AUTOSAVE_KEY);
    if (!content) return { ok: false };
    return { ok: true, content, fallback: true };
  } catch (err) { return { ok: false, error: err.message }; }
}
// User-reported bug: closing the app with unsaved changes didn't work at all — no dialog, no
// feedback, only killable via Task Manager. Root cause was App.jsx's beforeunload handler: the
// standard e.preventDefault() pattern shows a real "leave site?" dialog in an actual browser, but
// Electron shows nothing for it by default and just silently blocks the window from closing forever.
// Fixed by pushing dirty state to the main process instead, which owns a real dialog.showMessageBoxSync
// confirm on the window's close event (see electron/main.js) — no-op in the browser fallback, where
// the plain beforeunload prompt (still wired up in App.jsx for that path) works correctly on its own.
export function setDirtyState(dirty) {
  if (d) d.setDirtyState(dirty);
}

export async function autosaveClear() {
  if (d) return d.autosaveClear();
  try { localStorage.removeItem(AUTOSAVE_KEY); return { ok: true, fallback: true }; }
  catch (err) { return { ok: false, error: err.message }; }
}

// TASKS.csv #914 — a project file Windows opened GeoStrix with (Explorer double-click), and a signal when another one
// arrives while GeoStrix is running
export async function takeLaunchFile() { return d?.takeLaunchFile ? d.takeLaunchFile() : { ok: false }; }
export function onLaunchFile(cb) { return d?.onLaunchFile ? d.onLaunchFile(cb) : () => {}; }

export function onMenu(cb) {
  // TASKS.csv #565 — menu items that open a file dialog arrive as a window event carrying a user gesture
  // (main.js sendMenuWithGesture), the rest over IPC; one callback for both
  const onGesture = (e) => cb(e.detail);
  if (typeof window !== "undefined") window.addEventListener("geostrix-menu-gesture", onGesture);
  const offIpc = d ? d.onMenu(cb) : () => {};
  return () => { if (typeof window !== "undefined") window.removeEventListener("geostrix-menu-gesture", onGesture); offIpc?.(); };
}
// TASKS.csv #617 — the payload this section window was opened with (null in a browser / before main has one)
// TASKS.csv #589 — copy to the clipboard: through the main process in the desktop app (web permissions are all
// refused there), the async Clipboard API in a plain browser.
export async function copyText(text) {
  if (d?.copyText) return d.copyText(text);
  try { await navigator.clipboard.writeText(text); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
}
// TASKS.csv #1487 — Layout templates kept on this computer (userData/layout-templates.json); the desktop app only
export const hasComputerTemplates = () => !!d?.computerTemplatesRead;
export async function computerTemplatesRead() {
  if (d?.computerTemplatesRead) return d.computerTemplatesRead();
  return { ok: false, error: "Keeping templates on this computer requires the desktop app." };
}
export async function computerTemplatesWrite(content) {
  if (d?.computerTemplatesWrite) return d.computerTemplatesWrite(content);
  return { ok: false, error: "Keeping templates on this computer requires the desktop app." };
}
export async function getSectionData() {
  return d?.getSectionData ? d.getSectionData() : null;
}
// TASKS.csv #1303 — the sections a window holds as tabs
export async function closeSectionTab(id) { return d?.closeSectionTab ? d.closeSectionTab(id) : null; }
export async function popOutSectionTab(payload) { return d?.popOutSectionTab ? d.popOutSectionTab((await import("./sectionPack.js")).packSectionPayload(payload)) : null; } // #2343
export function setSectionTabUnsaved(id, unsaved, text) { d?.setSectionTabUnsaved?.(id, unsaved, text); } // #1323
export function onSectionData(cb) {
  if (d) return d.onSectionData(cb);
  return () => {};
}


// TASKS.csv #206 — persistent DB connections + filesystem browsing for the Browser panel. See
// electron/main.js's liveDbConnections Map for what "persistent" means here: held in the main
// process's memory for the app session, never written to disk — same password-never-saved guarantee
// as dbTest/dbQuery/dbListTables above, just not re-asked for on every single query/import.
export async function dbConnect(config) {
  if (!d) return { ok: false, error: "Database connections require the desktop app." };
  return d.dbConnect(config);
}
// TASKS.csv #621 — whether a password is remembered (encrypted by the OS, desktop only) for this login, and
// forgetting it. The password itself never comes back to the renderer.
export async function dbPasswordStatus(config) {
  if (!d?.dbPasswordStatus) return { saved: false, available: false };
  return d.dbPasswordStatus(config);
}
export async function dbForgetPassword(config) {
  if (!d?.dbForgetPassword) return { ok: true, forgotten: false };
  return d.dbForgetPassword(config);
}
// TASKS.csv #598 — Help > Report a problem. In a plain browser there is no window capture or Downloads folder:
// the report is offered as a normal download and the email opens through mailto:.
export const SUPPORT_EMAIL = "support@geostrix.com";
export async function problemReportInfo() {
  if (d?.problemReportInfo) return d.problemReportInfo();
  return { app: "browser preview", os: navigator.userAgent, memoryGB: null, lastExitUnclean: false, sidecarLogTail: null, packaged: false };
}
export async function captureWindow() { return d?.captureWindow ? d.captureWindow() : null; }
export async function saveProblemReport(bytes, name) {
  if (d?.saveProblemReport) return d.saveProblemReport(bytes, name);
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return { ok: true, path: null, name };
}
export async function emailSupport(subject, body) {
  if (d?.emailSupport) return d.emailSupport(subject, body);
  window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { ok: true, to: SUPPORT_EMAIL };
}
export async function showReportFile(file) { return d?.showReportFile ? d.showReportFile(file) : { ok: false }; }
export async function dbDisconnect(id) {
  if (!d) return { ok: false, error: "Database connections require the desktop app." };
  return d.dbDisconnect(id);
}
// opts.importStep (TASKS.csv #665): only DbBrowserPanel's chunked import sets it; the SQL box never does
export async function dbLiveQuery(id, sql, opts = {}) {
  if (!d) return { ok: false, error: "Database connections require the desktop app." };
  return d.dbLiveQuery(id, sql, opts);
}
export async function dbLiveListTables(id) {
  if (!d) return { ok: false, error: "Database connections require the desktop app." };
  return d.dbLiveListTables(id);
}
export async function fsListDir(dirPath) {
  if (!d) return { ok: false, error: "Folder browsing requires the desktop app (not available in the browser preview)." };
  return d.fsListDir(dirPath);
}
export async function fsListDrives() {
  if (!d) return { ok: true, drives: [] };
  return d.fsListDrives();
}
// TASKS.csv #1716 — a big GeoPackage's tables and the rows in an area, read in the main process (electron/gpkgReader.js)
export const canReadGpkgInPlace = () => !!d?.gpkgIndex;
export async function gpkgIndex(file) {
  if (!d?.gpkgIndex) return { ok: false, error: "no path" };
  return d.gpkgIndex(file);
}
export async function gpkgRead(file, opts) {
  if (!d?.gpkgRead) return { ok: false, error: "no path" };
  return d.gpkgRead(file, opts);
}
// TASKS.csv #1349 — the shapefile beside a picked MapInfo .TAB wrapper -> { ok, parts: { shp, shx?, dbf?, prj?, cpg? } (Uint8Array) }
export async function tabSiblingShapefile(file) {
  if (!d?.tabSiblingShapefile) return { ok: false, error: "no path" };
  return d.tabSiblingShapefile(file);
}
export async function fsReadFile(filePath) {
  if (!d) return { ok: false, error: "Folder browsing requires the desktop app." };
  return d.fsReadFile(filePath);
}
// TASKS.csv #1351 — a GeoTIFF over fs-read-file's 200 MB limit comes back as { big: true, size }: it is handed on as a file read by byte
// ranges through the main process (raster.js openTiff reads only the header and the tiles it needs); reading it whole is refused.
export function bigFileByRange(filePath, res) {
  const name = res.name, size = res.size;
  const whole = () => Promise.reject(new Error(tr("{name} is {mb} MB: it is read by parts, as a GeoTIFF, not whole.", { name, mb: Math.round(size / 1048576).toLocaleString() })));
  return {
    name, size, lastModified: Date.now(), type: "image/tiff", byRange: true,
    readRange: async (offset, length) => {
      const r = await d.fsReadRange(filePath, offset, length);
      if (!r?.ok) throw new Error(r?.error || tr("could not be read"));
      const u = r.data;
      return u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    },
    arrayBuffer: whole, text: whole,
  };
}
// Reconstructs a browser File object from a main-process file read (see fsReadFile above) so a file
// clicked in the Browser panel can be handed to the exact same parseVectorFile()/openImportModal()
// path the existing "Import" toolbar buttons already use.
export function base64ToFile(base64, name) {
  return new File([b64ToBytes(base64)], name);
}
// TASKS.csv #346 — fs-read-file now returns raw bytes (`data`, a Uint8Array over IPC) instead of base64;
// accepts either so nothing breaks mid-upgrade.
export function readResultToFile(res, name) {
  if (res.data) return new File([res.data], name || res.name);
  return base64ToFile(res.base64, name || res.name);
}
// TASKS.csv #2725 — the files named `names` in filePath's folder, e.g. a GOCAD Voxet's PROP_FILE side files. Only bare names: one with a
// folder or drive part is not looked for (the main process refuses it too, electron/voxetSideFiles.js). One that isn't there is left out
// (the caller says so); one there but refused (the size cap) comes back as a file whose read fails with the reason.
export async function readSiblingFiles(filePath, names) {
  const cut = Math.max(filePath.lastIndexOf("\\"), filePath.lastIndexOf("/")), dir = filePath.slice(0, cut + 1), out = [];
  for (const n of new Set((names || []).map((x) => String(x || "")).filter((x) => x && !/[\\/:]/.test(x) && x !== "." && x !== ".."))) {
    const r = await fsReadFile(dir + n);
    if (r.ok && r.big) out.push({ name: n, arrayBuffer: () => Promise.reject(new Error(tr("{name} is {mb} MB, more than the Browser panel reads whole: drag the .vo and its files onto StrixViewer instead.", { name: n, mb: Math.round(r.size / 1048576).toLocaleString() }))) });
    else if (r.ok) out.push(readResultToFile(r, n));
    else if (r.error && !/ENOENT|no such file/i.test(r.error)) out.push({ name: n, arrayBuffer: () => Promise.reject(new Error(r.error)) }); // there but refused (the size cap): say why
  }
  return out;
}

// ---------- bundled sample data (TASKS.csv #293) ----------
// Returns real browser File objects for a list of files inside the shipped sample_data/ folder, so
// the "Load sample project" action in the 3D View's empty state can hand them straight to the same
// parseVectorFile()/import-queue path a drag-and-drop of those same CSVs would take — no separate
// import code path to keep in sync.
//
// Desktop: ask the main process where sample_data actually landed (repo in dev, <resources>/sample_data
// in a packaged install — see main.js's sample-data-path handler), then read each file through the
// existing fs-read-file bridge. Browser preview: Vite serves the repo root statically in dev, so the
// same files are reachable at /sample_data/... — which keeps this feature testable in a plain
// `vite` session exactly like the rest of the app's browser-fallback branches.
// TASKS.csv #3100 — the BC samples are not shipped (BC's terms): a file not in the installer's sample_data is read from the copy downloaded
// into <userData>/sample_data; a BC sample on neither asks to download it (SampleDownloadModal, on the "geostrix-sample-missing" event) and
// this load stops with a plain message. opts.optional: names a downloaded copy may not have (Harry's synthesized layers) are skipped.
const BC_SAMPLE_OF_DIR = { harry_property: "harry", woodjam: "woodjam", perk_rocky: "perk", silvertip: "silvertip" };
// TASKS.csv #3100 — the BC samples' state at start ({ harry: "bundled" | "downloaded" | "missing", … }; {} in a browser preview: all served)
export const sampleStatusAtStart = () => (d?.sampleStatusAtStart ? { ...d.sampleStatusAtStart } : {});
export const sampleStatus = async () => (d?.sampleStatus ? d.sampleStatus() : {});
export const sampleDownload = (id) => (d?.sampleDownload ? d.sampleDownload(id) : Promise.resolve({ ok: false, error: tr("Downloading a sample needs the desktop app.") }));
export const sampleDownloadCancel = () => d?.sampleDownloadCancel?.();
export const onSampleDownloadProgress = (cb) => (d?.onSampleDownloadProgress ? d.onSampleDownloadProgress(cb) : () => {});
export async function loadSampleFiles(subdir, names, { optional = [] } = {}) {
  const rel = (n) => `${subdir ? subdir + "/" : ""}${n}`;
  if (d && d.sampleDataPath) {
    const res = await d.sampleDataPath();
    const roots = [res.ok ? res.path : null, res.userPath].filter(Boolean);
    if (!roots.length) throw new Error(res.error || tr("Sample data folder not found."));
    const files = [];
    for (const n of names) {
      let r = null;
      for (const root of roots) { const sep = root.includes("\\") ? "\\" : "/"; r = await d.fsReadFile(`${root}${sep}${rel(n).split("/").join(sep)}`); if (r.ok) break; }
      if (r?.ok) { files.push(readResultToFile(r, n)); continue; } // #346
      if (optional.includes(n)) continue;
      const id = BC_SAMPLE_OF_DIR[subdir];
      if (id) {
        const status = d.sampleStatus ? await d.sampleStatus() : {};
        if (status[id] === "missing") { try { window.dispatchEvent(new CustomEvent("geostrix-sample-missing", { detail: { id } })); } catch (_) { /* no window */ } throw Object.assign(new Error(tr("This sample is not included in the installer: it is downloaded from BC's public servers first.")), { notBundled: true }); }
      }
      throw new Error(`${n}: ${r?.error || tr("couldn't be read")}`);
    }
    return files;
  }
  const files = [];
  for (const n of names) {
    const r = await fetch(`/sample_data/${rel(n)}`);
    if (!r.ok) throw new Error(tr("{n}: sample data isn't available in this preview (HTTP {status}).", { n, status: r.status }));
    files.push(new File([await r.blob()], n));
  }
  return files;
}

// ---------- TASKS.csv #3963: a network read a cancelled job can stop ----------
// A job (lib/projectJobs.js) has an AbortSignal that is aborted when its project is closed; the fetchers below take it ({ signal }). In Electron the
// request carries an id and an abort sends "net-abort" with it, so the main process stops the download itself (electron/main.js netFetch); before the
// request goes out, an already-aborted signal makes no request at all. The answer to a stopped request is { ok: false, cancelled: true } (the throwing
// wrappers throw cancelledError()). Without a signal everything is as before.
export const cancelledError = () => Object.assign(new Error(tr("Cancelled.")), { cancelled: true, name: "AbortError" });
export const isCancelledError = (e) => !!(e && (e.cancelled || e.name === "AbortError"));
const stoppedAnswer = () => ({ ok: false, status: 0, cancelled: true, message: cancelledError().message });
let netSeq = 0;
export async function abortableNet(signal, call) { // call(reqId | undefined) -> the answer
  if (signal && signal.aborted) return stoppedAnswer();
  const reqId = signal && d && d.abortNetFetch ? `n${Date.now().toString(36)}_${(++netSeq).toString(36)}` : undefined;
  const onAbort = () => { try { d.abortNetFetch(reqId); } catch { /* no bridge */ } };
  if (reqId) signal.addEventListener("abort", onAbort, { once: true });
  try { return await call(reqId); } finally { if (reqId) signal.removeEventListener("abort", onAbort); }
}

// ---------- SRTM tile fetch (see electron/main.js's fetch-srtm-tile handler) ----------
// In Electron, proxied through the main process (sidesteps any CORS question, keeps the renderer's
// network surface narrow — see main.js's comment). In a plain-browser dev session there's no main
// process to proxy through, so this falls back to a direct fetch of the same public AWS bucket —
// works as long as the bucket's own CORS policy allows it, which it's designed to (built for direct
// browser/client consumption). Both paths resolve to the same thing: raw PNG bytes as an ArrayBuffer.
export async function fetchSRTMTile(z, x, y, { signal } = {}) { // signal: TASKS.csv #3963
  if (d && d.fetchSRTMTile) {
    const res = await abortableNet(signal, (reqId) => d.fetchSRTMTile(z, x, y, reqId));
    if (res.cancelled) throw cancelledError();
    if (!res.ok) throw new Error(res.message || tr("Tile fetch failed (z{z}/{x}/{y}).", { z, x, y }));
    return b64ToBytes(res.base64).buffer;
  }
  const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
  let res;
  try { res = await fetch(url, signal ? { signal } : undefined); } catch (e) { throw signal && signal.aborted ? cancelledError() : e; }
  if (!res.ok) throw new Error(tr("Tile fetch failed (HTTP {status}) for z{z}/{x}/{y}.", { status: res.status, z, x, y }));
  return res.arrayBuffer();
}

// ---------- TASKS.csv #784: satellite imagery (STAC search / one COG byte range), main-process proxied ----------
// { url, range: [start, end] | null, json: object | null } -> { ok, status, contentRange, data: Uint8Array } | { ok: false, message }
export async function remoteSensingFetch(req) { // req.signal: TASKS.csv #3963 (never sent over the IPC)
  const { signal, ...rest } = req;
  if (d && d.remoteSensingFetch) return abortableNet(signal, (reqId) => d.remoteSensingFetch(reqId ? { ...rest, reqId } : rest));
  if (signal && signal.aborted) return stoppedAnswer();
  try { // browser / dev fallback: a direct fetch (these services send CORS headers)
    const headers = {};
    if (req.range) headers.Range = `bytes=${req.range[0]}-${req.range[1]}`;
    const r = await fetch(req.url, { ...(req.json != null ? { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(req.json) } : { headers }), ...(signal ? { signal } : {}) });
    return { ok: r.ok, status: r.status, contentRange: r.headers.get("content-range") || "", data: new Uint8Array(await r.arrayBuffer()) };
  } catch (e) { return signal && signal.aborted ? stoppedAnswer() : { ok: false, status: 0, message: e.message }; }
}

// ---------- TASKS.csv #2005: Macrostrat (geology tiles and its API), main-process proxied ----------
// { url, binary } -> { ok, status, text | bytes } | { ok: false, message }
export async function macrostratFetch(req) { // req.signal: TASKS.csv #3963 (never sent over the IPC)
  const { signal, ...rest } = req;
  if (d && d.macrostratFetch) return abortableNet(signal, (reqId) => d.macrostratFetch(reqId ? { ...rest, reqId } : rest));
  if (signal && signal.aborted) return stoppedAnswer();
  try { const r = await fetch(req.url, signal ? { signal } : undefined); return { ok: r.ok, status: r.status, ...(req.binary ? { bytes: new Uint8Array(await r.arrayBuffer()) } : { text: await r.text() }) }; } // browser / dev fallback
  catch (e) { return signal && signal.aborted ? stoppedAnswer() : { ok: false, status: 0, message: e.message }; }
}

// ---------- TASKS.csv #846: public geochemistry (a survey's web service, clipped to an area), main-process proxied ----------
// { url } -> { ok, status, text } | { ok: false, message }
export async function geochemFetch(req) {
  if (d && d.geochemFetch) return d.geochemFetch(req);
  try { const r = await fetch(req.url); return { ok: r.ok, status: r.status, text: await r.text() }; } // browser / dev fallback
  catch (e) { return { ok: false, status: 0, message: e.message }; }
}

// ---------- Generic web-layer fetch (see electron/main.js's fetch-web-layer handler) ----------
// TASKS.csv #127 — WMS/WMTS/WFS. Same Electron-proxy / browser-fallback split as fetchSRTMTile above,
// generalized to an arbitrary user-supplied URL instead of one fixed source: in Electron this goes
// through the main process (sidesteps CORS, which most government WMS/WFS servers don't set
// permissively for arbitrary origins); in a plain-browser dev session it falls back to a direct
// fetch(), which works only as far as that particular server's own CORS policy allows — same honest
// limitation the SRTM fallback already has. Returns { contentType, arrayBuffer } uniformly so callers
// can decide whether to decode as text (XML capabilities, GeoJSON) or wrap as an image data URL.
export async function fetchWebLayerUrl(url, { signal } = {}) { // signal: TASKS.csv #3963
  if (d && d.fetchWebLayerUrl) {
    const res = await abortableNet(signal, (reqId) => d.fetchWebLayerUrl(url, reqId));
    if (res.cancelled) throw cancelledError();
    if (!res.ok) throw new Error(res.message || tr("Request failed for {url}", { url }));
    return { contentType: res.contentType || "", arrayBuffer: b64ToBytes(res.base64).buffer };
  }
  let res;
  try { res = await fetch(url, signal ? { signal } : undefined); } catch (e) { throw signal && signal.aborted ? cancelledError() : e; }
  if (!res.ok) throw new Error(tr("Request failed (HTTP {status}) for {url}", { status: res.status, url }));
  return { contentType: res.headers.get("content-type") || "", arrayBuffer: await res.arrayBuffer() };
}

// ---------- Auto-update (see electron/main.js setupAutoUpdater, TASKS.csv #37) ----------
// Desktop-only, like most of this file — a browser/dev session has no installer to update, so every
// call here is a no-op there (checkForUpdates resolves { ok: false } with an explanatory message
// rather than throwing, matching this file's general "can't help, here's why" shape; the others are
// harmless no-ops since there's nothing to download/install without an active update in progress).
export async function checkForUpdates() {
  if (d && d.updaterCheck) return d.updaterCheck();
  return { ok: false, message: tr("Update checks require the desktop app.") };
}
export async function downloadUpdate() {
  if (d && d.updaterDownload) return d.updaterDownload();
  return { ok: false, message: tr("Update checks require the desktop app.") };
}
export async function installUpdate() {
  if (d && d.updaterInstall) return d.updaterInstall();
  return { ok: false, message: tr("Update checks require the desktop app.") };
}
// ---------- AI App Access (TASKS.csv #3190): the optional local read-only MCP server, electron/mcpHost.js ----------
const NO_MCP = { ok: false, error: "AI App Access needs the desktop app." };
export const mcpStatus = async () => (d?.mcpStatus ? d.mcpStatus() : null);
export const mcpSetEnabled = async (on, remember) => (d?.mcpSetEnabled ? d.mcpSetEnabled(on, remember) : NO_MCP);
export const mcpStop = async () => (d?.mcpStop ? d.mcpStop() : NO_MCP);
export const mcpSetChanges = async (on) => (d?.mcpSetChanges ? d.mcpSetChanges(on) : NO_MCP); // TASKS.csv #3932 — 'Allow AI apps to make changes'
export const mcpForgetClients = async () => (d?.mcpForgetClients ? d.mcpForgetClients() : NO_MCP);
export const mcpConfig = async () => (d?.mcpConfig ? d.mcpConfig() : null);
export const onMcpStatus = (cb) => (d?.onMcpStatus ? d.onMcpStatus(cb) : () => {});
// each tool call of an AI app arrives here, is answered from the open project by src/lib/mcpTools.js (loaded on the first call) and goes back.
// TASKS.csv #3932 — a change tool (main has already checked 'Allow AI apps to make changes') goes to src/lib/mcpActions.js instead, with the live store (getStore)
// and the toast (EXPORT_RESULT_EVENT, with an Undo button); it never reaches this file's IPC wrappers.
export function onMcpRequest(getSnapshot, getStore) {
  if (!d?.onMcpRequest) return () => {};
  return d.onMcpRequest(async (req) => {
    if (req?.change) {
      try { const { runChange } = await import("./mcpActions.js"); d.mcpRespond(req.id, await runChange(req.name, req.args, { getStore, client: req.client, toast: announce })); }
      catch { d.mcpRespond(req.id, { ok: false, error: "The change could not be made." }); }
      return;
    }
    try { const { runTool } = await import("./mcpTools.js"); d.mcpRespond(req.id, await runTool(req.name, req.args, getSnapshot())); } // await: a read that computes (#3962 P5)
    catch { d.mcpRespond(req.id, { ok: false, error: "The tool could not read the project." }); }
  });
}

export function onUpdaterEvent(cb) {
  if (d && d.onUpdaterEvent) return d.onUpdaterEvent(cb);
  return () => {};
}

// ---------- Python sidecar (see electron/main.js startPythonSidecar, python-sidecar/) ----------
// Unlike everything else in this file, these are plain `fetch()` calls, not `window.desktop` IPC —
// the sidecar is a local HTTP server, so there's nothing Electron-specific about talking to it, and
// this works identically in a plain-browser dev session (as long as you've started the sidecar
// manually, since there's no Electron main process there to spawn it for you). Every call is
// wrapped so a connection failure (Python not installed, deps missing, sidecar still booting) comes
// back as a normal { ok: false } result — never a thrown/unhandled rejection — since these features
// are always optional extras on top of an app that works fully without them.
// TASKS.csv #2241 — the engine's port is the one this instance's main process chose (8765, or the next free one when another GeoStrix
// holds 8765); asked each time, since it is chosen when the engine first starts. A plain-browser dev session uses 8765.
const sidecarPort = async () => { try { return (d?.getSidecarPort && (await d.getSidecarPort())) || 8765; } catch { return 8765; } };
const sidecarBase = async () => `http://127.0.0.1:${await sidecarPort()}`;

// TASKS.csv #321 — the sidecar requires a per-launch token (electron/main.js). Fetched once over IPC and
// sent on every request. In a plain-browser dev session there is no Electron, no token, and a hand-started
// sidecar that doesn't require one — so the header is simply omitted there.
let sidecarTokenPromise = null;
// TASKS.csv #353 — before the token (and with it any project data) goes to 127.0.0.1:8765, make sure the
// program listening there is OUR sidecar: it must return HMAC-SHA256(token, a fresh random nonce). Anything
// else on that port (another app, a leftover process from another tool) gets nothing. Checked once per
// session; a failed check is not remembered, so starting the real sidecar later still works.
let sidecarVerified = null;
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
export async function sidecarProof(token, nonce) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(token), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(nonce)));
}
async function verifySidecarIdentity(token) {
  const nonce = hex(crypto.getRandomValues(new Uint8Array(24)));
  const res = await fetch(`${await sidecarBase()}/health?nonce=${nonce}`, { signal: AbortSignal.timeout(3000) });
  const j = await res.json().catch(() => ({}));
  if (j?.proof !== (await sidecarProof(token, nonce))) {
    const e = new Error(tr("Close the other program using the Python engine's port (127.0.0.1:{port}), or restart the computer, and try again. GeoStrix did not send it your data.", { port: await sidecarPort() }));
    e.code = "SIDECAR_IDENTITY";
    throw e;
  }
}
async function sidecarHeaders(extra = {}) {
  if (!sidecarTokenPromise) sidecarTokenPromise = d?.getSidecarToken ? d.getSidecarToken().catch(() => null) : Promise.resolve(null);
  const token = await sidecarTokenPromise;
  if (!token) return extra;
  if (!sidecarVerified) sidecarVerified = verifySidecarIdentity(token).catch((e) => { sidecarVerified = null; throw e; });
  await sidecarVerified;
  return { ...extra, "X-GeoStrix-Token": token };
}
// TASKS.csv #440 — the desktop app starts the sidecar on first use instead of at launch. Every call that
// needs Python goes through this first: it asks the main process to spawn it (a no-op when running) and,
// when this call did the spawning, waits for /health so the request doesn't race the server's startup.
// In a plain-browser session there is nothing to spawn and this returns at once.
let sidecarStartPromise = null;
export async function ensureSidecarUp() {
  if (!d?.ensureSidecar) return;
  if (sidecarStartPromise) return sidecarStartPromise;
  sidecarStartPromise = (async () => {
    const r = await d.ensureSidecar().catch(() => null);
    if (r?.spawned) {
      // TASKS.csv #667 — a freshly spawned engine is a new process on the port: prove its identity again before the
      // token goes to it (the check used to be cached for the whole session)
      sidecarVerified = null;
      // A frozen build unpacks and imports numpy/scipy before listening; allow it ~45 s.
      const until = Date.now() + 45000;
      while (Date.now() < until) {
        const h = await pythonHealth();
        if (h.ok) break;
        await new Promise((res) => setTimeout(res, 500));
      }
      window.dispatchEvent(new Event("geostrix-sidecar-started"));
    }
  })().finally(() => { sidecarStartPromise = null; });
  return sidecarStartPromise;
}
export async function isSidecarRunning() {
  return d?.isSidecarRunning ? d.isSidecarRunning().catch(() => false) : true;
}

// #391 follow-up — the README this used to point to isn't installed; the status bar's "Py" opens the in-app help
const SIDECAR_UNREACHABLE = "GeoStrix's Python engine isn't reachable (not started, still starting, or blocked) — click \"Py\" in the status bar for what to check.";
// TASKS.csv #563 — the pip advice only means something when running from source (no desktop bridge): the
// installer ships the engine frozen, with no requirements.txt and no pip.
const DEV_PIP_HINT = () => (d ? "" : " (Running from source: pip install -r python-sidecar/requirements.txt in python-sidecar's venv.)");
async function sidecarJson(path, { method = "GET", body, timeoutMs = 30000, signal } = {}) {
  await ensureSidecarUp();
  try {
    const res = await fetch(`${await sidecarBase()}${path}`, {
      method,
      headers: await sidecarHeaders(body !== undefined ? { "Content-Type": "application/json" } : {}),
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { detail: text }; }
    if (!res.ok) return { ok: false, status: res.status, error: formatSidecarErrorDetail(data?.detail) || `Sidecar returned HTTP ${res.status}`, data }; // data: #515 (running_job)
    return { ok: true, status: res.status, data };
  } catch (err) {
    // TASKS.csv #563 — say WHY: every failure used to read "isn't reachable", so a slow /result on a weak machine
    // or a user cancel looked like a missing engine. reason: identity | aborted | timeout | unreachable.
    if (err?.code === "SIDECAR_IDENTITY") return { ok: false, status: 0, reason: "identity", error: err.message }; // #353
    if (signal?.aborted) return { ok: false, status: 0, reason: "aborted", error: "Cancelled." };
    if (err?.name === "TimeoutError" || err?.name === "AbortError") return { ok: false, status: 0, reason: "timeout", error: `GeoStrix's Python engine didn't answer within ${Math.round(timeoutMs / 1000)} s — it may still be busy (a first run, or a slower machine, takes longer). Try again in a moment.` };
    return { ok: false, status: 0, reason: "unreachable", error: SIDECAR_UNREACHABLE + DEV_PIP_HINT() };
  }
}

// TASKS.csv #321 — SimPEG potential-field jobs. plan() never allocates anything heavy; a job runs in its
// own sidecar process, so cancel really frees its memory.
export const sidecarPlanPotential = (request) => sidecarJson("/v1/geophys/plan", { method: "POST", body: request, timeoutMs: 60000 });
export const sidecarStartPotentialJob = (request) => startSidecarJob("potential", request);
// TASKS.csv #322 — 2D DC resistivity / IP inversion job
export const sidecarStartDcipJob = (request) => startSidecarJob("dcip2d", request);
// TASKS.csv #643 — true 3D DC/IP of several lines: the estimate (mesh, memory, time) and the job
export const sidecarPlanDcip3d = (request) => sidecarJson("/v1/geophys/dcip3d/plan", { method: "POST", body: request, timeoutMs: 120000 });
export const sidecarStartDcip3dJob = (request) => startSidecarJob("dcip3d", request);
export const sidecarJobStatus = (id) => sidecarJson(`/v1/jobs/${encodeURIComponent(id)}`, { timeoutMs: 10000 });
// TASKS.csv #325 — asks for the per-cell columns as base64 binary (main.py binary_cells) and turns them back
// into plain number arrays here, so every caller sees exactly the shape it always did. An older sidecar that
// ignores ?binary=1 returns plain lists, which pass through untouched.
export function decodeBinaryCells(data) {
  const cells = data?.cells;
  if (!cells || typeof cells !== "object" || Array.isArray(cells)) return data;
  const out = {};
  for (const [k, v] of Object.entries(cells)) {
    if (v && typeof v === "object" && typeof v.b64 === "string" && (v.dtype === "f4" || v.dtype === "f8")) {
      const bytes = b64ToBytes(v.b64);
      if (v.dtype === "f8") { out[k] = Array.from(new Float64Array(bytes.buffer)); continue; }
      // float32 offsets from `base`, rounded back to the column's decimals (exact: the sidecar checked it)
      const f = new Float32Array(bytes.buffer), base = Number(v.base) || 0, arr = new Array(f.length);
      const p = Number.isInteger(v.decimals) ? 10 ** v.decimals : null;
      for (let i = 0; i < f.length; i++) { const x = f[i] + base; arr[i] = p ? Math.round(x * p) / p : x; }
      out[k] = arr;
    } else out[k] = v;
  }
  return { ...data, cells: out };
}
export const sidecarJobResult = (id) => sidecarJson(`/v1/jobs/${encodeURIComponent(id)}/result?binary=1`, { timeoutMs: 120000 })
  .then((r) => (r.ok ? { ...r, data: decodeBinaryCells(r.data) } : r));
export const sidecarCancelJob = (id) => sidecarJson(`/v1/jobs/${encodeURIComponent(id)}/cancel`, { method: "POST", body: {}, timeoutMs: 10000 });

// TASKS.csv #515 — the sidecar runs ONE job at a time. A poll loop that gave up (lost contact, deadline) without
// cancelling used to leave that job holding the slot — still using CPU and RAM — and every later run got 409
// "cancel it first" with no job left in the app to cancel. Now giving up always sends /cancel; if that cannot
// get through either, the id is remembered, and the next start that hits a 409 naming it cancels it and retries.
const abandonedJobs = new Set();
export async function abandonSidecarJob(id) {
  if (!id) return { ok: false };
  abandonedJobs.add(id);
  const r = await sidecarCancelJob(id);
  if (r.ok) abandonedJobs.delete(id);
  return r;
}
export async function startSidecarJob(jobKind, request) {
  const post = () => sidecarJson("/v1/jobs", { method: "POST", body: { jobKind, request }, timeoutMs: 60000 });
  let res = await post();
  const stale = res.status === 409 ? res.data?.running_job : null;
  if (stale && abandonedJobs.has(stale)) {
    await sidecarCancelJob(stale);
    for (let i = 0; i < 20; i++) { // the process is terminated on cancel; give it up to ~10 s to free the slot
      const st = await sidecarJobStatus(stale);
      if (!st.ok || st.data?.state !== "running") break;
      await new Promise((r) => setTimeout(r, 500));
    }
    abandonedJobs.delete(stale);
    res = await post();
  }
  return res;
}
// #4655 — one poll's wait: a second, or until the signal aborts. The listener goes with the wait.
function pollWait(signal) {
  return new Promise((resolve) => {
    const done = () => { clearTimeout(t); signal?.removeEventListener?.("abort", done); resolve(); };
    const t = setTimeout(done, 1000);
    signal?.addEventListener?.("abort", done, { once: true });
  });
}
// Poll misses tolerated before a loop gives up (a busy machine can miss one 10 s status call).
export const JOB_POLL_MAX_MISSES = 5;

// TASKS.csv #1985 — Harmonica's potential-field tools (python-sidecar/app/geophys/pfields.py): { op: "euler" | "eqs", ... }. Started as a
// job (its own process: Cancel frees it), polled once a second; onProgress gets the engine's { stage, message }. -> { ok, data } | { ok: false, error }
export const runPfieldsJob = (request, opts) => runSidecarJobKind("pfields", request, opts);
// TASKS.csv #1986 — the 1D inversion of loop-loop FDEM soundings (python-sidecar/app/geophys/em1d.py), the same way
export const runEm1dJob = (request, opts) => runSidecarJobKind("em1d", request, opts);
export const runTem1dJob = (request, opts) => runSidecarJobKind("tem1d", request, opts); // TASKS.csv #3440
// TASKS.csv #2640 Stage 1 — which contacts of a geology model a gravity / magnetic survey can see (python-sidecar/app/geophys/structfit.py)
export const runStructfitJob = (request, opts) => runSidecarJobKind("structfit", request, opts);
async function runSidecarJobKind(kind, request, { signal = null, onProgress = null } = {}) {
  const start = await startSidecarJob(kind, request);
  if (!start.ok) return { ok: false, error: start.status === 400 && /jobKind/i.test(start.error || "") ? tr("This Python engine is older than the app: restart GeoStrix so it starts the engine that came with it.") : start.error };
  const id = start.data.id;
  const stopped = () => ({ ok: false, cancelled: true, error: tr("Cancelled.") });
  let misses = 0;
  for (;;) {
    if (signal?.aborted) { await sidecarCancelJob(id); return stopped(); }
    await pollWait(signal);
    if (signal?.aborted) continue;
    const st = await sidecarJobStatus(id);
    if (signal?.aborted) continue; // #4653 — cancelled while that was in flight: the top of the loop answers
    if (!st.ok) {
      if (++misses < JOB_POLL_MAX_MISSES) continue;
      await abandonSidecarJob(id);
      return { ok: false, error: tr("Lost contact with the Python engine: {v}", { v: st.error }) };
    }
    misses = 0;
    if (st.data.progress) onProgress?.(st.data.progress);
    if (st.data.state === "done") break;
    if (st.data.state === "cancelled") return stopped();
    if (st.data.state === "failed") return { ok: false, error: st.data.error || tr("The job failed.") };
  }
  const r = await sidecarJobResult(id);
  return signal?.aborted ? stopped() : r; // #4653
}

export async function pythonHealth() {
  try {
    const res = await fetch(`${await sidecarBase()}/health`, { signal: AbortSignal.timeout(2000) }); // #353: /health needs no token — never send it before the identity check
    if (!res.ok) return { ok: false, error: `Sidecar returned HTTP ${res.status}` };
    const data = await res.json();
    return { ok: true, ...data };
  } catch (err) {
    return { ok: false, error: SIDECAR_UNREACHABLE };
  }
}

// TASKS.csv #187 — bug fix: FastAPI's automatic 422 validation-error response shape is
// `{"detail": [{"loc": [...], "msg": "...", "type": "..."}, ...]}` — an ARRAY of objects, not a
// string. Both pythonInterpolate and pythonImplicitModel used to do `body?.detail || ...` and hand
// that straight to `res.error`, which a caller then interpolates into a template string (e.g.
// ViewerModule.jsx's runSurfaceStack: `${label} failed: ${res.error}`). Array.prototype.toString on
// an array of plain objects joins them with "," after calling each object's own toString, and a
// plain object's default toString is "[object Object]" — hence the exact "[object Object],
// [object Object],[object Object]" a real user hit when the stratigraphic stack request failed
// validation (one entry per invalid field, in this case 3). This helper renders both shapes into an
// actual readable string; a plain-string `detail` (a handled application error the sidecar raises
// deliberately, e.g. "not enough points") still passes through unchanged.
function formatSidecarErrorDetail(detail, status) {
  if (typeof detail === "string" && detail) return detail;
  if (Array.isArray(detail) && detail.length) {
    return detail
      .map((d) => {
        if (typeof d === "string") return d;
        const loc = Array.isArray(d?.loc) ? d.loc.filter((x) => x !== "body").join(".") : null;
        const msg = d?.msg || JSON.stringify(d);
        return loc ? `${loc}: ${msg}` : msg;
      })
      .join("; ");
  }
  return `Sidecar returned HTTP ${status}`;
}

// TASKS.csv #406 — pythonInterpolate (and the sidecar's /interpolate) removed: no caller, unbounded RBF.

// TASKS.csv #29 — implicit surface modelling (GemPy, via the sidecar's /implicit-model endpoint).
// surfaces: [{ name, points: [{x,y,z}], orientations: [{x,y,z,dip,azimuth}] }]
// TASKS.csv #355 — runs as a sidecar JOB (its own process) so Cancel really stops the solve: the job is
// started, polled once a second, and cancelled (process terminated) when opts.signal fires. Same
// signature and return shape as before, so no caller changes. Falls back to the old synchronous endpoint
// when talking to an older sidecar that doesn't know jobKind "implicit".
export async function pythonImplicitModel(extent, surfaces, opts = {}) {
  const request = {
    extent, surfaces,
    resolution: opts.resolution || [40, 40, 40],
    relation: opts.relation || "erode",
    ...(opts.rangeMultiplier ? { range_multiplier: opts.rangeMultiplier } : {}),
    ...(opts.returnBlock ? { return_block: true } : {}), // TASKS.csv #356
    ...(opts.faults?.length ? { faults: opts.faults } : {}), // TASKS.csv #360 — faults that offset the stack
    ...(opts.evaluateAt?.length ? { evaluate_at: opts.evaluateAt } : {}), // TASKS.csv #756 — exact units at these points
    ...(opts.surfaceDetail > 4 ? { surface_detail: opts.surfaceDetail } : {}), // TASKS.csv #766 — finer surface triangulation
  };
  const start = await startSidecarJob("implicit", request); // #515
  // #593 — any "this sidecar doesn't know jobKind implicit" refusal (the old wording matched exactly before)
  if (!start.ok && start.status === 400 && /jobKind/i.test(start.error || "") && !/implicit/i.test(start.error || "")) return pythonImplicitModelSync(extent, surfaces, opts);
  if (!start.ok) return { ok: false, error: start.error }; // #563 — the real reason (identity / timeout / unreachable / HTTP), unchanged
  const id = start.data.id;
  const deadline = opts.maxMinutes === 0 ? Infinity : Date.now() + 15 * 60 * 1000; // safety net only; Cancel is the real control now. maxMinutes 0: none (Model from map's full detail, #3198 follow-up)
  const cancelled = () => opts.signal?.aborted;
  let misses = 0; // #515
  for (;;) {
    if (cancelled()) { await sidecarCancelJob(id); return { ok: false, cancelled: true, error: "Cancelled." }; }
    if (Date.now() > deadline) { await sidecarCancelJob(id); return { ok: false, error: "Stopped after 15 minutes. Try a coarser resolution or fewer points/orientations." }; }
    await pollWait(opts.signal);
    if (cancelled()) continue;
    const st = await sidecarJobStatus(id);
    if (cancelled()) continue; // #4653
    if (!st.ok) {
      if (++misses < JOB_POLL_MAX_MISSES) continue;
      const c = await abandonSidecarJob(id); // #515 — never leave it holding the engine
      return { ok: false, error: `Lost contact with the Python engine during the run (${misses} status checks in a row failed: ${st.error})${c.ok ? " — the job was cancelled." : " — it will be cancelled automatically when you start the next run."}` };
    }
    misses = 0;
    if (st.data.state === "done") break;
    if (st.data.state === "cancelled") return { ok: false, cancelled: true, error: "Cancelled." };
    if (st.data.state === "failed") return { ok: false, error: st.data.error || "The modelling job failed." };
  }
  const r = await sidecarJobResult(id);
  if (cancelled()) return { ok: false, cancelled: true, error: "Cancelled." }; // #4653
  if (!r.ok) return { ok: false, error: r.error };
  const data = r.data;
  return { ok: true, surfaces: data.surfaces, rangeUsed: data.range_used, rangeDefault: data.range_default, cO: data.c_o, block: data.block || null, orientationsDeduplicated: data.orientations_deduplicated ?? null, precision: data.precision ?? null, evaluated: data.evaluated ?? null, surfaceDetail: data.surface_detail ?? null, faultOffsets: data.fault_offsets ?? null /* #1054 */ }; // #512; precision: #767
}

// The pre-#355 synchronous call, kept only as a fallback for an older sidecar.
async function pythonImplicitModelSync(extent, surfaces, opts = {}) {
  await ensureSidecarUp(); // #440
  try {
    const res = await fetch(`${await sidecarBase()}/implicit-model`, {
      method: "POST",
      headers: await sidecarHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        extent, surfaces,
        resolution: opts.resolution || [40, 40, 40],
        relation: opts.relation || "erode",
        ...(opts.faults?.length ? { faults: opts.faults } : {}), // TASKS.csv #360
        // TASKS.csv #274 — omitted entirely (not sent as 1) when the user leaves it on Auto, so the
        // request the sidecar sees is identical to a pre-#274 one in that case.
        ...(opts.rangeMultiplier ? { range_multiplier: opts.rangeMultiplier } : {}),
        ...(opts.returnBlock ? { return_block: true } : {}), // TASKS.csv #593 — was not forwarded on this path
        ...(opts.evaluateAt?.length ? { evaluate_at: opts.evaluateAt } : {}), // TASKS.csv #756
        ...(opts.surfaceDetail > 4 ? { surface_detail: opts.surfaceDetail } : {}), // TASKS.csv #766
      }),
      // Real bug found here: this used to be 60s, and a fetch that hits an AbortSignal timeout
      // throws the exact same generic error as a genuinely-unreachable sidecar, so a slow-but-
      // working request looked identical to a broken one ("Python sidecar not reachable" — while
      // the Py status-bar indicator sat green the whole time, since /health is a separate, fast
      // request unaffected by how long /implicit-model takes). GemPy's own import is heavy (numba/
      // JIT-backed), and that cost lands entirely on the FIRST call each time the sidecar process
      // starts — a cold first run against a real multi-hole property can genuinely take well over
      // a minute before any compute even begins. 300s gives real (if slow) runs room to finish
      // instead of being cut off and misreported as a connectivity problem.
      // TASKS.csv #231 — a real GemPy run can take 80s+ on a real property; opts.signal lets the
      // caller offer a genuine cancel button (ViewerModule wires an AbortController's signal through
      // and a "Cancel" action in the status bar) rather than making the user wait out the fixed 5-
      // minute timeout below or force-quit the app. AbortSignal.any combines both — whichever fires
      // first (user cancel or the safety-net timeout) aborts the fetch; Electron's Chromium is recent
      // enough to have AbortSignal.any (shipped Chrome 116+).
      signal: opts.signal ? AbortSignal.any([opts.signal, AbortSignal.timeout(300000)]) : AbortSignal.timeout(300000),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      return { ok: false, error: formatSidecarErrorDetail(body?.detail, res.status) };
    }
    const data = await res.json();
    // TASKS.csv #274 — rangeUsed/rangeDefault/cO are what the run notice and the exported surface's
    // provenance report, so "why did this look different than last time" has an answer. Older sidecars
    // don't send them; undefined then, and every consumer treats that as "unknown".
    return { ok: true, surfaces: data.surfaces, rangeUsed: data.range_used, rangeDefault: data.range_default, cO: data.c_o, block: data.block || null, orientationsDeduplicated: data.orientations_deduplicated ?? null, precision: data.precision ?? null, evaluated: data.evaluated ?? null, surfaceDetail: data.surface_detail ?? null, faultOffsets: data.fault_offsets ?? null /* #1054 */ }; // #512; block: #593; precision: #767
  } catch (err) {
    if (err?.code === "SIDECAR_IDENTITY") return { ok: false, error: err.message }; // #353
    // A user-triggered cancel (opts.signal aborted with this specific reason) gets its own quiet,
    // non-error message — distinct from a genuine timeout/connectivity problem, which the two branches
    // below still handle exactly as before.
    if (opts.signal?.aborted && opts.signal.reason === "user-cancelled") {
      return { ok: false, cancelled: true, error: "Cancelled." };
    }
    // Distinguish "the request timed out" (sidecar is there and presumably still working, just
    // slow) from "the sidecar genuinely isn't reachable" (not started, crashed, or gempy missing)
    // — these used to share one misleading message that always pointed at connectivity/install
    // even when the real cause was just needing more time.
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      return { ok: false, error: "Timed out after 5 minutes waiting on the sidecar. GemPy's first run after the sidecar starts is slow (importing its numba-backed dependencies alone can take a while) — if this was the first run this session, try again now that it's warmed up. If it keeps timing out, try a coarser resolution or fewer points/orientations." };
    }
    return { ok: false, error: SIDECAR_UNREACHABLE + DEV_PIP_HINT() }; // #563
  }
}

const b64toBlob = (b64) => new Blob([b64ToBytes(b64)]); // base64.js: #1114

// TASKS.csv #1040 — a canvas as PNG bytes for saveFile (toBlob, not a toDataURL string three times the size)
export function canvasPngBytes(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? b.arrayBuffer().then((ab) => resolve(new Uint8Array(ab)), reject) : reject(new Error("The image could not be encoded."))), "image/png"));
}

// TASKS.csv #1485 (review #1352, Silvertip) — Layout asks the section tab that made a snapshot to snapshot again with its text
// sized for the width the image now has on the page (a 1:10,000 section printed its 11-13 px labels at 3.5-4 pt). The section
// host window and the main window share the app origin, so a BroadcastChannel reaches every open section tab.
const RESNAP_CHANNEL = "geox-section-resnap";
export function sendSectionResnap(payload) {
  try { new BroadcastChannel(RESNAP_CHANNEL).postMessage(payload); return true; } catch (_) { return false; }
}
export function onSectionResnap(cb) {
  try {
    const bc = new BroadcastChannel(RESNAP_CHANNEL);
    const h = (e) => cb(e.data);
    bc.addEventListener("message", h);
    return () => { bc.removeEventListener("message", h); bc.close(); };
  } catch (_) { return () => {}; }
}
