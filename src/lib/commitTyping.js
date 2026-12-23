// TASKS.csv #5399 — a menu shortcut does not leave the box that has the focus, and a number box (NumberInput) reads its text on leaving or on Enter: Ctrl+S
// took the old number. The box is left (it reads its text; one it can't read stays there with its message), the screen takes the value, and the focus goes back.
// -> null when no box has the focus, so the caller goes on at once.
import { applyHeld } from "./leaveGuard.js";

export function commitTyping(doc = globalThis.document) {
  const el = doc?.activeElement;
  if (!el?.blur || !/^(INPUT|TEXTAREA)$/.test(el.tagName)) return null;
  el.blur();
  return new Promise((resolve) => setTimeout(() => { if (el.isConnected) el.focus({ preventScroll: true }); resolve(); }, 0));
}

// What a menu action that writes a file waits for. The exports take the box being typed in; Save and Save as also apply an open window's edits (#5428).
// -> null: go on now. A promise: true to go on once the screen has the values, false: nothing is saved.
export function readyForFile(action, doc = globalThis.document) {
  if (!/^(save-project|export-)/.test(action)) return null;
  const typed = commitTyping(doc);
  const apply = () => {
    const applied = /^save-project/.test(action) ? applyHeld() : null;
    if (applied === null) return true;
    return applied ? new Promise((resolve) => setTimeout(() => resolve(true), 0)) : false;
  };
  if (typed) return typed.then(apply);
  const now = apply();
  return now === true ? null : Promise.resolve(now);
}
