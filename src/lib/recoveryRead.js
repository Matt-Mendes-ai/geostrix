// TASKS.csv #4642 / #4645 — reading the crash-recovery copy, loaded when it is first read so it is not startup JavaScript (#476).
// The store holds the copy (nothing writes over or removes it) from before this is called until the user answers.
import { AUTOSAVE_KEY } from "./desktop.js";
import { FIELDS, PROJECT_VERSION, fieldShapeOk, fieldsFromPayload, expandPayloadSliced, recordsOnly } from "./projectFields.js";
import { recoveryNote } from "./SaveRecoveredText.js";
import { holeNamesAsText } from "./holeNameText.js";
import { t as tr } from "./i18n.js";
import { checkProjectFile } from "./projectFileCheck.js";
import { withoutBadCounts } from "./storedCounts.js";
import { tabLabels, numberTabs, payloadTab } from "./tabLabel.js"; // TASKS.csv #5935
import { localStamp } from "./localDate.js"; // TASKS.csv #5871

// The two desktop calls only the reading needs (desktop.js has the others), each with its browser fallback.
// TASKS.csv #475 / #4645 — opts.keep: a copy goes aside and the autosave stays where it is.
// #4813 — in the browser "aside" is another key: it used to delete the only copy. With no room for a second one the first stays where it is
async function autosaveQuarantine(opts) {
  if (window.desktop?.autosaveQuarantine) return window.desktop.autosaveQuarantine(opts);
  try {
    const text = localStorage.getItem(AUTOSAVE_KEY), key = `${AUTOSAVE_KEY}-unreadable-${localStamp()}`;
    if (text == null) return { ok: false };
    localStorage.setItem(key, text);
    if (!opts?.keep) localStorage.removeItem(AUTOSAVE_KEY);
    return { ok: true, unreadable: `localStorage["${key}"]` };
  } catch (err) { return { ok: false, error: err.message }; }
}
async function autosaveRead(n) {
  if (window.desktop) return window.desktop.autosaveRead({ n });
  try {
    const content = localStorage.getItem(AUTOSAVE_KEY);
    if (!content) return { ok: false };
    return { ok: true, content, fallback: true };
  } catch (err) { return { ok: false, error: err.message }; }
}

// TASKS.csv #5404 — of the files the copy's tabs belong to, those written after the copy was. A file that is missing, cannot be reached or cannot be asked about is not named.
// #5632 — the open tab too when the copy says it was saved: its file may have been saved since, and the copy then holds older work
async function savedAfter(data, at) {
  const files = [data.activeFilePath, ...(data.backgroundTabs || []).map((t) => t.filePath)].filter(Boolean);
  if (!at || !files.length || !window.desktop?.projectFileTimes) return [];
  try { const times = await window.desktop.projectFileTimes(files); return files.filter((_, i) => times[i] > at); } catch { return []; }
}

// What of a copy would come back empty, or short of rows (#5630), for the open project and every other tab in it (a tab with no project at all
// is left out). -> { data, damaged: ["collars", "Other tab: survey", "Other tab: collars (1)", "Broken tab"] }
// #5633 — each tab is checked as the open project is: one that is no project is named, one from a newer GeoStrix is marked so, as the autosave marks it
export function recoveryDamage(data) {
  const misshapen = (d) => FIELDS.filter((f) => !fieldShapeOk(d[f.key], f.empty())).map((f) => f.key);
  const open = recordsOnly(data);
  data = open.data;
  const at = (file, parts) => parts.map((p, i) => (file && !i ? `${file}: ${p}` : p)); // #6057 — where its original is
  const bad = [...misshapen(data), ...open.left], damaged = at(data.activeFilePath, bad), tabs = [];
  if (bad.length) data = { ...data, activeReduced: true };
  if (data.backgroundTabs != null && !Array.isArray(data.backgroundTabs)) damaged.push("backgroundTabs");
  for (const t of Array.isArray(data.backgroundTabs) ? data.backgroundTabs : []) {
    const name = String(t?.name || "?");
    const chk = checkProjectFile(t?.payload);
    if (!chk.ok) { damaged.push(name); continue; }
    const own = recordsOnly(t.payload), bad = [...misshapen(own.data), ...own.left];
    tabs.push(!bad.length && !chk.newer ? t : { ...t, payload: own.data, ...(bad.length ? { reduced: true } : {}), ...(chk.newer ? { newerFormat: Math.max(chk.newer, Number(t.newerFormat) || 0) } : {}) });
    damaged.push(...at(t.filePath, bad.map((k) => `${name}: ${k}`)));
  }
  return { data: data.backgroundTabs != null ? { ...data, backgroundTabs: tabs } : data, damaged };
}

// -> null (no copy) | { unread } (there is one, or may be: it could not be read or moved aside, and is left as it is) |
// { unreadable } (moved aside, at that path) | { data, projectName, otherTabs, ... } (to offer: `data` is set)
export async function readRecovery() {
  const unread = (error) => ({ unread: tr("Recovery copy kept, not read: autosave off until restart. {error}", { error }) });
  // TASKS.csv #341 / #475 / #4645 — a copy that cannot be used is moved aside and said, never written over
  const aside = async () => { const q = await autosaveQuarantine(); return q.ok ? { unreadable: q.unreadable } : q.error ? unread(q.error) : null; };
  // TASKS.csv #5545 — the copies are tried newest first until one can be offered. The autosave itself, found unusable, is moved aside before another copy's work is written over it
  let bad = false, mainBad = false, error = null;
  for (let n = 0; ; n++) {
    const res = await autosaveRead(n);
    if (res.unreadable) return { unreadable: res.unreadable }; // #341 — kept aside, say so
    if (res.ok) {
      const offer = await offerFrom(res, unread);
      if (offer) { if (mainBad) await autosaveQuarantine(); return offer; }
      bad = true; if (!res.from) mainBad = true;
    } else if (res.error) error = res.error;
    if (!res.more) return bad ? aside() : error ? unread(error) : null; // neither: there is no copy
  }
}
// one copy as something to offer; null: it cannot be used
async function offerFrom(res, unread) {
  try {
    let data = JSON.parse(res.content); // TASKS.csv #475 — parsed only here (not also in the main process)
    const chk = checkProjectFile(data);
    if (!chk.ok) return null; // #342 / #4645
    const clean = (p) => holeNamesAsText(withoutBadCounts(p)); // #4686, #5644
    data = clean(data); // the shown project's fields, then each other tab's: a failing one is named with the rest below
    if (Array.isArray(data.backgroundTabs)) data = { ...data, backgroundTabs: data.backgroundTabs.map((t) => (t?.payload ? { ...t, payload: clean(t.payload) } : t)) };
    data = await expandPayloadSliced(data); // TASKS.csv #3423 — expanded a slice at a time here, so restoreAutosave (synchronous: App reads its result) finds rows
    // #4645 — parts that would come back empty are named in the banner, and the copy as it is goes aside before anything can write over it
    const checked = recoveryDamage(data);
    data = checked.data;
    fieldsFromPayload(data); // #4745 — a copy whose project cannot be built is moved aside (below), not offered and then lost half restored
    const keep = checked.damaged.length ? await autosaveQuarantine({ keep: true, ...(res.from ? { from: res.from } : {}) }) : null;
    if (keep?.error) return unread(keep.error); // no copy of it as it is: nothing may be restored over it yet
    const kept = keep?.unreadable || null;
    // TASKS.csv #5935 — the labels the tabs had, and have again once restored
    const [projectName, ...bgNames] = tabLabels(numberTabs([{ name: data.project?.name, no: data.tabNo, project: data.project, collars: data.collars }, ...(data.backgroundTabs || []).map(payloadTab)]));
    // TASKS.csv #686 — say when the copy was written by a NEWER GeoStrix (the banner shows it, and restore marks the tabs so Save
    // asks first, as opening a newer file does). #4804 — and when a tab in it holds work from a newer file
    const newer = chk.newer || [data, ...(data.backgroundTabs || [])].reduce((top, t) => Math.max(top, Number(t.newerFormat) || 0), 0);
    const autosavedAt = data.autosavedAt || res.mtime || null, savedNewer = await savedAfter(data, autosavedAt);
    if (data.activeDirty === false && savedNewer.includes(data.activeFilePath)) data = { ...data, activeDirty: true }; // #5632 — not what its file holds: not shown as saved
    return { data, projectName, otherTabs: bgNames, autosavedAt, ...(savedNewer.length ? { savedNewer } : {}), ...(newer > PROJECT_VERSION ? { newer } : {}), ...(checked.damaged.length ? { damaged: checked.damaged, kept, note: recoveryNote(checked.damaged, kept) } : {}) };
  } catch (_) {
    return null;
  }
}
