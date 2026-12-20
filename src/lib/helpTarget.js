// TASKS.csv #5214 (usability phase 3, step 1) — what F1 opens. Loaded by App.jsx's F1 handler on the first press (nothing here is in the startup bundle).
// Order: (1) the topmost open dialog: its own help page, else its "?" card; Help is a side panel, so the dialog stays open and keeps its inputs;
// (2) the open tool pane's page (its "?"); (3) the active tab's page; (4) the Help contents. The pick is pure (helpTarget); readHelpFacts reads the page.
import { openHelp } from "./help.js";

// the active tab -> an existing Help page (src/help/pages). A tab with no entry (Mine Design, switched off) opens the contents.
export const TAB_HELP = { viewer: "view-basics", maps: "maps-plan-view", layout: "layout", surface: "geology-map", modelling: "guided-model", geochem: "grade-statistics", geophysics: "point-survey", targeting: "planned-drillholes" };

// facts: { dialog: null | { page, own, card, open }, pane: boolean, tab } -> { kind: "page", id } | { kind: "own" } | { kind: "card" } | { kind: "pane" }
export function helpTarget({ dialog = null, pane = false, tab = null } = {}) {
  if (dialog?.page) return { kind: "page", id: dialog.page };
  if (dialog?.own) return { kind: "own" };
  if (dialog?.card && !dialog.open) return { kind: "card" };
  if (pane) return { kind: "pane" };
  return { kind: "page", id: TAB_HELP[tab] || null };
}

const MODAL = '[role="dialog"][aria-modal="true"]';
const shown = (e) => e && e.offsetParent !== null;
const zOf = (e) => (e.z != null ? e.z : Number(globalThis.getComputedStyle?.(e.parentElement || e)?.zIndex) || 0);
export function readHelpFacts(doc, tab) {
  const all = [...doc.querySelectorAll(MODAL)].map((e, i) => [e, i]).filter(([e]) => shown(e));
  all.sort((a, b) => zOf(a[0]) - zOf(b[0]) || a[1] - b[1]);
  const top = all.length ? all[all.length - 1][0] : null;
  let dialog = null;
  if (top) {
    const link = top.querySelector("[data-dialog-help-page]"), btn = top.querySelector("[data-dialog-help-btn]");
    dialog = { page: link?.getAttribute("data-dialog-help-page") || null, own: !!top.querySelector(".ge-pane-help"), card: !!btn, open: btn?.getAttribute("aria-pressed") === "true", el: top };
  }
  const pane = [...doc.querySelectorAll(".ge-pane-help")].some((b) => shown(b) && !(dialog?.el && dialog.el.contains?.(b)));
  return { dialog, pane, tab };
}

// the F1 key: act on the pick
export function runF1(tab, doc = document) {
  const t = helpTarget(readHelpFacts(doc, tab)), d = readHelpFacts(doc, tab).dialog;
  if (t.kind === "page") openHelp(t.id);
  else if (t.kind === "own") d.el.querySelector(".ge-pane-help").click();
  else if (t.kind === "card") { // open the dialog's card, then its page when it has one (the card stays open: the task is not closed)
    d.el.querySelector("[data-dialog-help-btn]").click();
    setTimeout(() => { const p = d.el.querySelector("[data-dialog-help-page]")?.getAttribute("data-dialog-help-page"); if (p) openHelp(p); }, 0);
  } else { const b = [...doc.querySelectorAll(".ge-pane-help")].find(shown); if (b) b.click(); else openHelp(TAB_HELP[tab] || null); }
}
