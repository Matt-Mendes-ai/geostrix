// What is said about a save that did not happen and about a damaged recovery copy. Loaded on use, so it is not startup JavaScript (#476).
import { t as tr } from "./i18n.js";
import { askAlert, askConfirm } from "./confirmDialog.js";

// TASKS.csv #467 / #4643 / #4644 — res: what saveProject returned; the project stays open and unchanged. saveAs: runs Save As, when offered
export async function saveFailed(res, saveAs) {
  const file = String(res.filePath || "").split(/[\\/]/).pop();
  if (res.inUse) return askAlert(tr("{file} is open in another tab: not saved.", { file }));
  if (res.backupFailed && saveAs) { if (await askConfirm(tr("No backup of {file}, so not saved. Save As?\n\n{error}", { file, error: res.error }))) return saveAs(); return; }
  return askAlert(tr("Save to another folder: the project was not saved.\n\n{error}\n\nYour work is still open. A full disk, synced folder or antivirus can block saving.", { error: res.error }));
}

// TASKS.csv #4645 — added to the recovery banner: what would come back empty, and where the copy as it was went
export const recoveryNote = (damaged, kept) => ` ${tr("Unreadable, left empty: {list}.", { list: damaged.join(", ") })}${kept ? ` ${tr("Original kept: {path}", { path: kept })}` : ""}`;
