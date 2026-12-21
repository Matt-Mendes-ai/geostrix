// TASKS.csv #5216 (usability phase 5, slice 3) — the suggestion for the project as it is right now, for the three places that show it: the Next row in the Tasks list, the dot on the
// Tasks button and the first line of Find. One function, so they never disagree. It reads the session's pieces the engine itself must not (the 3D view's unchecked holes, the dismissals,
// the tab the person is on): the engine stays pure. A lazy file (never startup JavaScript).
import { t as tr } from "./i18n.js";
import { nextSteps } from "./startChecklistNext.js";
import { nextPrefs } from "./nextStepsPrefs.js";
import { holeVisibilityNow } from "./holeVisibilityShare.js";

export const projectKey = (store) => store.getProjectToken?.().key ?? store.activeTabId ?? "";
// where the person is, by the active module tab's own words ("maps" | "layout" | null): Maps and Layout draw only the holes checked in the 3D view
export const tabNow = () => {
  const on = typeof document !== "undefined" ? document.querySelector('.ge-tool-btn[aria-current="page"]')?.textContent?.trim() : "";
  return on && on === tr("Maps") ? "maps" : on && on === tr("Layout") ? "layout" : null;
};
// { key, step, pending, hidden } (the engine's answer minus what this person set aside, for this project)
export function suggestionFor(store, { objective = null, guideOpen = false, tab = tabNow() } = {}) {
  const key = projectKey(store);
  return { key, ...nextSteps({ ...store, holeVisibility: holeVisibilityNow() }, { objective, guideOpen, tab, hidden: nextPrefs.hidden(key), off: nextPrefs.off() }) };
}
// the dot: a suggestion the person has not been shown yet. "Import drilling" on an empty project is not announced (the empty project already says it); a seen one stays quiet until its evidence changes
export function dotFor(store, opts) {
  const s = suggestionFor(store, opts);
  return s.step && s.step.id !== "empty" && !nextPrefs.seen(s.key)(s.step.id, s.step.sig) ? s.step : null;
}
