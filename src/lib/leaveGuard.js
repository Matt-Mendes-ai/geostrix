// TASKS.csv #5397 — a window that keeps its own copy of what is edited (the data table's cells, control points placed on a picture) is not left with
// work in it unasked, and closing the app asks about it as about the project's own unsaved changes.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { askChoice, askAlert } from "./confirmDialog.js";
import { t as tr } from "./i18n.js";

let held = 0;
const savers = new Set(); // the save of each window that holds edits it can apply
const questions = new Set(); // such a window's question, while it is up: Save answers it (nothing is unsaved any more)
const windows = new Set(); // every such window: it holds one project's rows, so it is left before the project changes (#5435)
const drafts = new Set(); // unfinished work on screen (#5436): asked about or cleared before the project changes, never at app close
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
export function useProjectDraft(work, discard) {
  const draft = useRef(null);
  draft.current = { work, discard };
  useEffect(() => addDraft(draft), []);
}
const keepDraft = async (work) => (await askChoice(tr("{what}: not finished, and not saved.", { what: work }), [{ label: tr("Keep editing"), value: "keep", primary: true }, { label: tr("Don't save"), value: "discard" }])) !== "discard";

// TASKS.csv #5435 — before another project is opened, made or shown: a window with changes asks, and every one closes (its rows belong to the
// project that is leaving). -> false: the person is still editing, so the project stays.
// #5436 — what holds work is asked first; nothing without work is closed until every question was answered.
export async function leaveProjectWindows() {
  if (!windows.size && !drafts.size) return true;
  for (const leave of [...windows]) if (leave.work && !(await leave.current())) return false;
  for (const draft of [...drafts]) if (draft.current.work && (await keepDraft(draft.current.work))) return false;
  for (const leave of [...windows]) if (!(await leave.current())) return false;
  for (const draft of [...drafts]) draft.current.discard();
  await new Promise((resolve) => setTimeout(resolve, 0)); // what was saved reaches the project on the next render, and the caller reads it after this
  return true;
}

// changed: the window holds work of its own. message: the question. save: keeps the work, when the window can. -> what Escape, the X and Close call.
// The window's own "done" path calls onClose itself.
export function useLeaveGuard(onClose, changed, { message, save = null }) {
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
  const ask = async () => {
    const up = new AbortController();
    if (save) questions.add(up);
    const answer = await askChoice(message(), [{ label: tr("Keep editing"), value: "keep", primary: !save }, { label: tr("Don't save"), value: "discard" }, ...(save ? [{ label: tr("Save"), value: "save", primary: true }] : [])], { signal: up.signal });
    questions.delete(up);
    if (answer === "save") {
      try { save(); } catch (e) { askAlert(e?.message || String(e)); return false; }
    }
    return answer === "save" || answer === "discard" ? close() : false;
  };
  leaving.work = changed;
  leaving.current = () => (!changed ? Promise.resolve(close()) : asking.current || (asking.current = ask().finally(() => { asking.current = null; })));
  return () => leaving.current();
}
