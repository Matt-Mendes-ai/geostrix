// TASKS.csv #5397 — a window that keeps its own copy of what is edited (the data table's cells, control points placed on a picture) is not left with
// work in it unasked, and closing the app asks about it as about the project's own unsaved changes.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { askChoice, askAlert } from "./confirmDialog.js";
import { t as tr } from "./i18n.js";

let held = 0;
const savers = new Set(); // the save of each window that holds edits it can apply
const questions = new Set(); // such a window's question, while it is up: Save answers it (nothing is unsaved any more)
const windows = new Set(); // every such window: it holds one project's rows, so it is left before the project changes (#5435)
const drafts = new Set(); // unfinished work on screen (#5436): asked about or cleared before the project changes; at app close only a drawing (atClose, #5875)
const listeners = new Set();
const tell = () => listeners.forEach((f) => f());
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const unsavedHeld = () => held > 0;
export const useUnsavedHeld = () => useSyncExternalStore(subscribe, unsavedHeld, unsavedHeld);

// TASKS.csv #5428 — Save: a window's edits go into the project first (the data table's own 'Save changes'). -> null: nothing held, true: applied,
// false: one could not be applied (its message is shown) and the project is not saved.
export function applyHeld() {
  if (!savers.size) return null;
  for (const ref of [...savers]) {
    try { ref.current(); } catch (e) { askAlert(e?.message || String(e)); return false; }
  }
  for (const q of questions) q.abort();
  return true;
}

// TASKS.csv #5436 — unfinished work (a line being drawn, a form typed into, a dialog) belongs to the project it was made in. draft: a ref of
// { work, discard }: work is the name of what would be lost, falsy when there is nothing to lose. -> the function that takes it off the list.
export function addDraft(draft) { drafts.add(draft); return () => drafts.delete(draft); }
export function useProjectDraft(work, discard, atClose = false) {
  const draft = useRef(null);
  draft.current = { work, discard, atClose };
  useEffect(() => addDraft(draft), []);
  useEffect(() => { if (!atClose) return undefined; tell(); return tell; }, [work, atClose]);
}
// TASKS.csv #5875 (Matt, 2026-12-27: "Fix all three") — the names of the half-drawn outlines and lines, "" for none: closing the app asks about them too
export const unfinishedDrawings = () => [...new Set([...drafts].map((d) => d.current.atClose && d.current.work).filter(Boolean))].join(" · ");
export const useUnfinishedDrawings = () => useSyncExternalStore(subscribe, unfinishedDrawings, unfinishedDrawings);
export const unfinishedText = (what) => tr("{what}: not finished, and not saved.", { what });
// -> true: keep editing (Escape, or the question taken down)
export const keptFor = async (names) => (await askChoice(unfinishedText([...new Set(names)].join(" · ")), [{ label: tr("Keep editing"), value: "keep", primary: true }, { label: tr("Don't save"), value: "discard" }])) !== "discard";
const stay = () => {};
// TASKS.csv #5465 — a change of language re-mounts the app (main.jsx), and unfinished work on screen went with it without a word: the same one question
// first, naming too what is still running or waiting for its project (a model run's surfaces go into the view, and that view is gone after the
// re-mount). jobs: { running(): their names, drop(): stop them }. -> true: go ahead. No draft is discarded here: the re-mount does that, and
// leaveProjectWindows would also drop the files still waiting to be imported, which go on across a re-mount. The windows that hold edits
// (useLeaveGuard) are modals over the language list, so none can be open.
export async function mayRemount(jobs) {
  const names = [...[...drafts].map((d) => d.current.work).filter(Boolean), ...jobs.running()];
  if (!names.length) return true;
  if (await keptFor(names)) return false;
  jobs.drop();
  return true;
}
// #5436 — a form whose fields are kept only by its primary button: touched once anything in it was changed. -> [touch, clear]
export function useTouchedDraft(name) {
  const [touched, setTouched] = useState(false);
  useEffect(() => { setTouched(false); }, [name]); // another file in the same dialog (the next of a queue) starts untouched
  useProjectDraft(touched ? name : null, stay); // its owner closes it
  return [() => setTouched(true), () => setTouched(false)];
}

// TASKS.csv #5435 — before another project is opened, made or shown: a window with changes asks, and every one closes (its rows belong to the
// project that is leaving). -> false: the person is still editing, so the project stays.
// #5436 — a window that can save asks its own question first; everything else with work is named in ONE question. Nothing is saved or closed until
// every question was answered, so Keep editing leaves all of it as it was.
export async function leaveProjectWindows() {
  if (!windows.size && !drafts.size) return true;
  const saves = [], names = [];
  for (const ref of [...windows]) {
    const w = ref.current;
    if (w.asking()) { if (!(await w.asking())) return false; continue; } // its own question is already up
    if (!w.work) continue;
    if (!w.save) { names.push(w.name); continue; }
    const answer = await w.question();
    if (answer !== "save" && answer !== "discard") return false;
    if (answer === "save") saves.push(w.save);
  }
  for (const draft of drafts) if (draft.current.work) names.push(draft.current.work);
  if (names.length && (await keptFor(names))) return false;
  for (const save of saves) {
    try { save(); } catch (e) { askAlert(e?.message || String(e)); return false; }
  }
  for (const ref of [...windows]) ref.current.close();
  for (const draft of [...drafts]) draft.current.discard();
  await new Promise((resolve) => setTimeout(resolve, 0)); // what was saved reaches the project on the next render, and the caller reads it after this
  return true;
}

// changed: the window holds work of its own. message: the question. save: keeps the work, when the window can. name: what a project switch calls it
// (a window that cannot save). -> what Escape, the X and Close call. The window's own "done" path calls onClose itself.
export function useLeaveGuard(onClose, changed, { message, save = null, name = null }) {
  const asking = useRef(null), saver = useRef(save), leaving = useRef(null);
  saver.current = save;
  useEffect(() => { windows.add(leaving); return () => { windows.delete(leaving); }; }, []);
  useEffect(() => {
    if (!changed) return undefined;
    held++; tell();
    if (saver.current) savers.add(saver);
    return () => { held--; savers.delete(saver); tell(); };
  }, [changed]);
  // -> true: closed, false: kept (or the save was refused, which is said)
  const close = () => { windows.delete(leaving); onClose(); return true; };
  const question = async () => {
    const up = new AbortController();
    if (save) questions.add(up);
    const answer = await askChoice(message(), [{ label: tr("Keep editing"), value: "keep", primary: !save }, { label: tr("Don't save"), value: "discard" }, ...(save ? [{ label: tr("Save"), value: "save", primary: true }] : [])], { signal: up.signal });
    questions.delete(up);
    return answer;
  };
  const ask = async () => {
    const answer = await question();
    if (answer === "save") {
      try { save(); } catch (e) { askAlert(e?.message || String(e)); return false; }
    }
    return answer === "save" || answer === "discard" ? close() : false;
  };
  leaving.current = { work: changed, name, save: save ? () => saver.current() : null, question, close, asking: () => asking.current };
  return () => (!changed ? Promise.resolve(close()) : asking.current || (asking.current = ask().finally(() => { asking.current = null; })));
}
