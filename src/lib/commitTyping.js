// TASKS.csv #5399 — a menu shortcut does not leave the box that has the focus, and a number box (NumberInput) reads its text on leaving or on Enter: Ctrl+S
// took the old number. The box is left (it reads its text; one it can't read stays there with its message), the screen takes the value, and the focus goes back.
// -> null when no box has the focus, so the caller goes on at once.
export function commitTyping(doc = globalThis.document) {
  const el = doc?.activeElement;
  if (!el?.blur || !/^(INPUT|TEXTAREA)$/.test(el.tagName)) return null;
  el.blur();
  return new Promise((resolve) => setTimeout(() => { if (el.isConnected) el.focus({ preventScroll: true }); resolve(); }, 0));
}
