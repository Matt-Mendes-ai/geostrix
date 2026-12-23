// TASKS.csv #5397 — a window that keeps its own copy of what is edited (the data table's cells, control points placed on a picture) is not left with
// work in it unasked, and closing the app asks about it as about the project's own unsaved changes.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { askChoice } from "./confirmDialog.js";
import { t as tr } from "./i18n.js";

let held = 0;
const listeners = new Set();
const tell = () => listeners.forEach((f) => f());
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const unsavedHeld = () => held > 0;
export const useUnsavedHeld = () => useSyncExternalStore(subscribe, unsavedHeld, unsavedHeld);

// changed: the window holds work of its own. message: the question. save: keeps the work, when the window can. -> what Escape, the X and Close call.
// The window's own "done" path calls onClose itself.
export function useLeaveGuard(onClose, changed, { message, save = null }) {
  const asking = useRef(false);
  useEffect(() => {
    if (!changed) return undefined;
    held++; tell();
    return () => { held--; tell(); };
  }, [changed]);
  return async () => {
    if (!changed) { onClose(); return; }
    if (asking.current) return;
    asking.current = true;
    const answer = await askChoice(message(), [{ label: tr("Keep editing"), value: "keep", primary: !save }, { label: tr("Don't save"), value: "discard" }, ...(save ? [{ label: tr("Save"), value: "save", primary: true }] : [])]);
    asking.current = false;
    if (answer === "save") save();
    if (answer === "save" || answer === "discard") onClose();
  };
}
