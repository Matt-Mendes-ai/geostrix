// TASKS.csv #5723 — what the person is told when a planned hole, saved lines or a snapshot arrive from the section window of a project no longer shown (loaded on use)
import { EXPORT_RESULT_EVENT, answerSection } from "./desktop.js";
import { refusedWords } from "./lateWriter.js";

export function refusedText({ tabIdOfProjectKey, workspaceTabs }, key) {
  const id = tabIdOfProjectKey(key);
  return refusedWords(id == null ? null : workspaceTabs.find((t) => t.id === id));
}

export function sayRefused(store, key, ask) { // ask: the section window that waits for the answer
  const message = refusedText(store, key);
  window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail: { ok: false, message } }));
  answerSection(ask, message);
}
