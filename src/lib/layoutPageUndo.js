// TASKS.csv #3935 — adding, deleting or switching a Layout page used to clear the whole undo history (store addLayoutPages, #130), so after a
// one-click sheet, an atlas, a Best intercepts page or an AI app's page, Ctrl+Z could not take back anything done before it. Page changes are
// now ordinary undo steps. The history keeps the pages list itself (#463): a step holds references to the same page objects and their
// pictures, never copies, so a page with big images costs nothing more for being in it.
//
// Which page the Layout shows once an Undo or Redo has put `targetPages` back, so the change is in front of the user:
//  - a page the step brings back (an undone delete, a redone add): that page;
//  - else the page the step was made on (stepPageId), when it still exists;
//  - else the page now shown, when it still exists (an undone add whose page was shown: back to the one before);
//  - else the first page.
// A data credit the store adds to a page after the page was made (the credit's code arrived after it, store creditLater) is a system refresh, not
// the user's work: it is never an undo step of its own, and it is written into every step of the history that holds the page, so no Undo or Redo
// can put that page back without it (the credit is required on the pages of the licensed and CC BY samples). `steps` are the history's snapshots
// ({ layoutPages, ... }), changed in place (the WeakMaps that name them keep working); credit(page) -> the page with its credit (the same page when
// it prints one already). -> how many steps were changed.
export function creditIntoSteps(steps, ids, credit) {
  const want = new Set(ids || []);
  let n = 0;
  for (const st of new Set(steps || [])) {
    if (!st || !Array.isArray(st.layoutPages) || !st.layoutPages.some((p) => want.has(p?.id))) continue;
    st.layoutPages = st.layoutPages.map((p) => (want.has(p?.id) ? credit(p) || p : p));
    n++;
  }
  return n;
}

// TASKS.csv #3960 — the undo watcher's question for a change it sees: is it ONLY the app's own Layout refresh (the pages list the quiet setter
// made, store setLayoutElementsQuietly: a starter's credit box refitted, a snapshot's long numbers rounded, a fit's flags cleared), with no
// edit burst and no page step under way? Then it is no step: the baseline moves over it. current / prev: the watcher's snapshots; quietPages:
// the pages list the quiet setter made last (or null).
export function isQuietRefresh(current, prev, quietPages, { burst = false, ownStep = false } = {}) {
  if (!quietPages || burst || ownStep || !current || !prev || current.layoutPages !== quietPages) return false;
  return Object.keys(current).every((k) => k === "layoutPages" || current[k] === prev[k]);
}

// TASKS.csv #5342 — a tidy-up the app works out again from the project itself (starter furniture moved for a long credit, a snapshot's long
// numbers rounded, terrain turned see-through over the holes) is not work to save: it marked an untouched project unsaved. parents (a WeakMap)
// holds what each tidied value was made from; -> true when current leads back to prev through tidy-ups alone
export function isDerivedRefresh(current, prev, parents) {
  for (let v = current; v; v = parents.get(v)) if (v === prev) return true;
  return false;
}

export function pageAfterUndo(curPages, targetPages, activeId, stepPageId) {
  const target = Array.isArray(targetPages) ? targetPages : [];
  if (!target.length) return activeId;
  const now = new Set((Array.isArray(curPages) ? curPages : []).map((p) => p?.id));
  const back = target.find((p) => p && !now.has(p.id));
  if (back) return back.id;
  const has = (id) => id != null && target.some((p) => p?.id === id);
  if (has(stepPageId)) return stepPageId;
  if (has(activeId)) return activeId;
  return target[0].id;
}

// TASKS.csv #5184 (Codex audit 42, GS-519) — the page and the label of an undo step live in WeakMaps keyed by the step's snapshot object, and the history caps (undoMapLayerCap, undoTableCap)
// replace a step by a copy when they drop a big layer or table from it: the copy had neither, so Undo stayed on the page it was on and the tooltip lost the step's name. Each map's entry for a
// replaced step is given to its copy (the steps are matched by place: both caps return the same number of steps). -> how many steps were replaced
export function carryStepMeta(before, after, maps) {
  if (!Array.isArray(before) || !Array.isArray(after) || before === after || before.length !== after.length) return 0;
  let n = 0;
  for (let i = 0; i < before.length; i++) {
    const a = before[i], b = after[i];
    if (!a || !b || a === b || typeof a !== "object" || typeof b !== "object") continue;
    n++;
    for (const m of maps || []) if (m.has(a) && !m.has(b)) m.set(b, m.get(a));
  }
  return n;
}

// TASKS.csv #5185 (Codex audit 42, GS-520) — the undo watcher's baseline after a deferred credit (store creditLater): the credit is written into the history and is no step, but the old
// code then took the whole current snapshot as the baseline, so an edit of another field in the same React commit was never compared (an assay edit batched with the credit could not be undone).
// The pages are the credit's: the baseline takes them from the current snapshot and every other field stays as it was. -> { creditOnly: nothing else changed (no step), baseline }
export function creditBaseline(prev, current) {
  if (!prev || !current) return { creditOnly: true, baseline: current };
  if (Object.keys(current).every((k) => k === "layoutPages" || current[k] === prev[k])) return { creditOnly: true, baseline: current };
  return { creditOnly: false, baseline: { ...prev, layoutPages: current.layoutPages } };
}
