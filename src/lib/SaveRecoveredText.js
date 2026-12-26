// What is said about a save that did not happen and about a damaged recovery copy. Loaded on use, so it is not startup JavaScript (#476).
import { t as tr } from "./i18n.js";
import { askAlert, askConfirm } from "./confirmDialog.js";
import { layersInBackup, missingLayerIds, strayLayers } from "./openFindings.js";
import { readProjectBackup } from "./desktop.js";
import { creditFilled } from "./oldSampleCredit.js";

// TASKS.csv #467 / #4643 / #4644 — res: what saveProject returned; the project stays open and unchanged. saveAs: runs Save As, when offered
export async function saveFailed(res, saveAs) {
  const file = String(res.filePath || "").split(/[\\/]/).pop();
  if (res.inUse) return askAlert(tr("{file} is open in another tab: not saved.", { file }));
  if (res.tooLarge) return askAlert(res.error); // #4812 — the message says why and what to do
  if (res.backupFailed && saveAs) { if (await askConfirm(tr("No backup of {file}, so not saved. Save As?\n\n{error}", { file, error: res.error }))) return saveAs(); return; }
  return askAlert(tr("Save to another folder: the project was not saved.\n\n{error}\n\nYour work is still open. A full disk, synced folder or antivirus can block saving.", { error: res.error }));
}

// TASKS.csv #4645 — added to the recovery banner: what would come back empty, and where the copy as it was went
export const recoveryNote = (damaged, kept) => ` ${tr("Unreadable, left out: {list}.", { list: damaged.join(", ") })}${kept ? ` ${tr("Original kept: {path}", { path: kept })}` : ""}`;

// TASKS.csv #1262 / #4633 / #5766 — said once after opening a file: fields of the wrong form, a local-grid tie that cannot be used
export async function openNotes(res) {
  if (res.dropped?.length) askAlert(tr("Save under another name to keep the original. Wrong form, left out: {list}.", { list: res.dropped.join(", ") }));
  if (res.dropped?.twice) askAlert(tr("Saved twice, kept once: {list}.", { list: res.dropped.twice.join(", ") })); // TASKS.csv #5763
  const stray = strayLayers(res.loaded.collars, res.loaded.customLayers); // #5763
  if (stray.length) askAlert(tr("Layers with no holes in this project: {list}.", { list: stray.join(", ") }));
  if (res.repeated) askAlert(res.repeated.map(({ name, n }) => tr("{name}: {why}", { name, why: tr("{n} repeated block(s) counted once.", { n: n.toLocaleString() }) })).join("\n")); // #5766 — block models that listed a block twice (lib/repeatedBlocks.js modelsOnce)
  const credit = creditFilled(res.data); // #5796
  if (credit) askAlert(tr("Sample data credit added: {credit}", { credit }));
  if (res.tieSingular) askAlert(tr("Local grid tie ignored (points coincide): fix in Maps › Project CRS."));
  // TASKS.csv #5763 — layers the file names and lacks: said only when the .bak holds them, read once the project is on screen
  const missing = res.file ? missingLayerIds(res.data) : [];
  if (!missing.length) return;
  await new Promise((r) => (window.requestIdleCallback ? window.requestIdleCallback(r, { timeout: 5000 }) : setTimeout(r, 1000)));
  const bak = await readProjectBackup(res.file);
  const n = bak.ok ? layersInBackup(bak.content, missing, res.loaded.collars) : 0;
  const file = res.file.split(/[\\/]/).pop();
  if (n === 1) askAlert(tr("The .bak beside {file} holds a custom layer not in it. If you did not remove it, copy the .bak before you save.", { file }));
  else if (n) askAlert(tr("The .bak beside {file} holds {n} custom layers not in it. If you did not remove them, copy the .bak before you save.", { file, n }));
}

// TASKS.csv #340 — Discard deletes the only copy of the recovered work, so it is asked first. ago: the banner's "5 minutes ago". -> true to delete
export function confirmDiscard(recovery, ago) {
  const when = recovery?.autosavedAt ? ` autosaved ${ago(recovery.autosavedAt)}` : "";
  const others = recovery?.otherTabs?.length ? ` and ${recovery.otherTabs.length} other unsaved tab(s)` : "";
  return askConfirm(tr("Permanently delete the recovered work for \"{v}\"{others}{when}? This can't be undone.", { v: recovery?.projectName, others, when }));
}
