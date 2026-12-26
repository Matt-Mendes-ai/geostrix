// TASKS.csv #5723 — what the person is told when a planned hole, saved lines or a snapshot arrive from the section window of a project no longer shown (loaded on use)
import { EXPORT_RESULT_EVENT, answerSection } from "./desktop.js";
import { t as tr } from "./i18n.js";

export function refusedText({ tabIdOfProjectKey, workspaceTabs }, key) {
  const id = tabIdOfProjectKey(key), tab = id != null && workspaceTabs.find((t) => t.id === id);
  return tab ? tr("Not done for \"{project}\": another project was opened meanwhile.", { project: tab.name }) : tr("Not added: the project it was for is no longer open.");
}

export function sayRefused(store, key, ask) { // ask: the section window that waits for the answer
  const message = refusedText(store, key);
  window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail: { ok: false, message } }));
  answerSection(ask, message);
}
