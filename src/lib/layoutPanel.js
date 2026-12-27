// TASKS.csv #5779 (group 18) — Layout's side panel: which of its three tabs is open, and a placeholder written into a text. No React, no text.
export const PANEL_TABS = ["element", "page", "templates"];

// what: 'select' (one element or several, by a click, or just added) | 'empty' (a click on the empty page) | 'gone' (nothing is selected any more: removed, another page)
//     | 'templates' (the ribbon's Templates, or a template just saved or imported) | 'used' (a template went onto the page) | a tab's own name, clicked
export function nextTab(tab, what) {
  if (PANEL_TABS.includes(what) && what !== "templates") return what;
  if (what === "select") return "element";
  if (what === "empty" || what === "used") return "page";
  if (what === "gone") return tab === "element" ? "page" : tab;
  if (what === "templates") return "templates";
  return tab;
}

// TASKS.csv #5900 — a press on the sheet changes the selection before the panel's box loses the cursor, so the number typed in it was written to the element pressed (or, on the empty page, lost).
// The box is left first, while its own element is still the selected one
export function leaveBox(panel, active = document.activeElement) { if (active && panel?.contains(active)) active.blur(); }

// ← → among the tabs, the other way round on a right-to-left page; null for any other key
export function tabBeside(tab, key, rtl = false) {
  const step = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
  return step ? PANEL_TABS[(PANEL_TABS.indexOf(tab) + (rtl ? -step : step) + PANEL_TABS.length) % PANEL_TABS.length] : null;
}

// the page's own placeholders (LayoutModule PLACEHOLDER): the ones on their own buttons, and those behind the three dots, before the atlas's
export const TEXT_FILLS = ["date", "page", "scale", "crs", "credits", "north"];
export const MORE_FILLS = ["project", "pages", "pagename", "convergence"];

// {token} written where the cursor is (over what is marked), or at the end when the text has no cursor yet. -> { text, caret (after it) }
export function insertFill(text, token, start = null, end = start) {
  const s = String(text ?? ""), at = (v) => Math.max(0, Math.min(s.length, v));
  const a = Number.isFinite(start) ? at(start) : s.length, b = Number.isFinite(end) ? Math.max(a, at(end)) : a, put = `{${token}}`;
  return { text: s.slice(0, a) + put + s.slice(b), caret: a + put.length };
}
