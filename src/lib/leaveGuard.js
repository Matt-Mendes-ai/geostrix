// TASKS.csv #5397 — a window that keeps its own copy of what is edited (the data table's cells, control points placed on a picture) is not left with
// work in it unasked, and closing the app asks about it as about the project's own unsaved changes.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { askChoice, askAlert } from "./confirmDialog.js";
import { t as tr } from "./i18n.js";

let held = 0;
const savers = new Set(); // the save of each window that holds edits it can apply
const questions = new Set(); // such a window's question, while it is up: Save answers it (nothing is unsaved any more)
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

// changed: the window holds work of its own. message: the question. save: keeps the work, when the window can. -> what Escape, the X and Close call.
// The window's own "done" path calls onClose itself.
export function useLeaveGuard(onClose, changed, { message, save = null }) {
  const asking = useRef(false), saver = useRef(save);
  saver.current = save;
  useEffect(() => {
    if (!changed) return undefined;
    held++; tell();
    if (saver.current) savers.add(saver);
    return () => { held--; savers.delete(saver); tell(); };
  }, [changed]);
  return async () => {
    if (!changed) { onClose(); return; }
    if (asking.current) return;
    asking.current = true;
    const up = new AbortController();
    if (save) questions.add(up);
    const answer = await askChoice(message(), [{ label: tr("Keep editing"), value: "keep", primary: !save }, { label: tr("Don't save"), value: "discard" }, ...(save ? [{ label: tr("Save"), value: "save", primary: true }] : [])], { signal: up.signal });
    questions.delete(up);
    asking.current = false;
    if (answer === "save") save();
    if (answer === "save" || answer === "discard") onClose();
  };
}
