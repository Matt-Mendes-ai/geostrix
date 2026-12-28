// TASKS.csv #3895 (Matt, 2026-11-17: "we should be able to import .omf"; a consultant's .omf volume solid dropped on the 3D view was refused) —
// an Open Mining Format file dropped on StrixViewer, or picked with Add data, goes to the SAME reader as 3D Modelling > OMF (lib/omfImport.js, in a
// worker: points, lines and surfaces become omfObjects, listed in StrixViewer's sidebar; volumes become block models). No second parser.
// - An OMF gives coordinates but seldom their CRS: a project whose CRS was never chosen is asked once (the project CRS dialog); the answer is
//   the project's, so the next import is not asked again. "Decide later" imports as the file is.
// - Speed first: a file over OMF_MAX_MB is refused with a plain message before it is read; the volumes are reduced to the cell budget (the one
//   Geophysics sets, remembered on this computer); a result over BIG_BLOCKS blocks is asked about, as Geophysics does.
import { omfToProjectObjectsAsync } from "../../lib/omfImport.js";
import { MAX_CELLS } from "../../lib/voxel.js";
import { clampCellBudget } from "../../lib/estimationMeta.js";
import { requestProjectCrs } from "../../lib/projectCrsRequest.js";
import { notice, errorNotice, infoNotice } from "../../lib/notices.js";
import { readFailure } from "../../lib/importErrors.js"; // TASKS.csv #5285
import { t as tr, fmtNum } from "../../lib/i18n.js";
import { askConfirm } from "../../lib/confirmDialog.js"; // TASKS.csv #3957
import { withLook } from "../../lib/unitLook.js";
import { describeError } from "../../lib/describeError.js"; // TASKS.csv #5217 B4

export const OMF_MAX_MB = 1024, BIG_BLOCKS = 500000;
export const isOmfName = (name) => /\.omf$/i.test(String(name || ""));

// env: { project, cellBudget, addOmfObject, addVoxelModel, setNotices, confirm, read, gone } (read: the reader, replaceable in tests; gone: #5436,
// true once another project is shown: nothing is added)
export async function importOmfFile(file, env) {
  const { project, cellBudget = null, addOmfObject, addVoxelModel, setNotices, confirm = (m) => askConfirm(m), read = omfToProjectObjectsAsync, gone = () => false } = env;
  const say = (n) => setNotices((p) => [...p, n]);
  const mb = file.size / 1048576;
  if (mb > OMF_MAX_MB) { say(errorNotice(tr("{name} is {mb} MB, more than the {cap} MB an OMF can be read here in one go. Export a smaller area or fewer elements from the program that wrote it.", { name: file.name, mb: fmtNum(Math.round(mb)), cap: fmtNum(OMF_MAX_MB) }))); return { added: 0 }; }
  // the coordinate system, once per project
  if (!project?.crsSet && !project?.localGrid) {
    await requestProjectCrs(tr("{name}: an OMF gives coordinates but not the coordinate system they are in. Choose it: it becomes the project's, and the next import uses it.", { name: file.name }));
    if (gone()) return { added: 0 }; // #5436
  }
  say(infoNotice(tr("Reading {name} ({mb} MB)…", { name: file.name, mb: fmtNum(Math.max(0.1, Math.round(mb * 10) / 10)) })));
  let res;
  try {
    res = await read(await file.arrayBuffer(), clampCellBudget(cellBudget) || MAX_CELLS, {});
  } catch (err) { say(readFailure([{ file, error: err }])); return { added: 0 }; }
  const blocks = res.voxelModels.reduce((n, m) => n + (m.cells?.length || 0), 0);
  if (blocks > BIG_BLOCKS && !(await confirm(tr("\"{name}\" holds {n} blocks, about {gb} GB of memory: this can slow a laptop. Import it? (A lower cell budget coarsens it.)", { name: file.name, n: blocks.toLocaleString(), gb: (blocks * 0.4e-6).toFixed(1) })))) {
    say(notice(tr("\"{name}\" was not imported.", { name: file.name }))); return { added: 0 };
  }
  if (gone()) return { added: 0 }; // #5436
  res.omfObjects.forEach((o) => addOmfObject(o));
  res.voxelModels.forEach((m) => addVoxelModel(withLook(m))); // #5516
  const count = (k) => res.omfObjects.filter((o) => o.kind === k).length;
  const pointsCount = count("points"), linesCount = count("lines"), surfacesCount = count("surface"), volumesCount = res.voxelModels.length;
  const parts = [];
  if (pointsCount) parts.push(tr("{pointsCount} point set(s)", { pointsCount }));
  if (linesCount) parts.push(tr("{linesCount} line set(s)", { linesCount }));
  if (surfacesCount) parts.push(tr("{surfacesCount} surface(s)", { surfacesCount }));
  if (volumesCount) parts.push(tr("{volumesCount} block model(s)", { volumesCount }));
  if (!parts.length) { // TASKS.csv #5217 B4 — what, the next step; the reader's notes behind More
    const said = [...(res.notes || []), res.skipped?.length ? tr(" Skipped: {skipped}.", { skipped: res.skipped.join("; ") }).trim() : null].filter(Boolean).join(" ");
    say(describeError({ what: tr("\"{name}\" parsed but nothing usable was found.", { name: file.name }), next: tr("Export points, lines, surfaces or a block model, then import that file."), details: { file: file.name, message: said || null } }));
    return { added: res.omfObjects.length + volumesCount };
  }
  let msg = tr("Imported \"{name}\" — {parts}.", { name: file.name, parts: parts.join(", ") });
  if (res.notes?.length) msg += ` ${res.notes.join(" ")}`;
  if (res.choices?.length) msg += ` ${tr("A volume holds other values: 3D Modelling > OMF adds another as a block model.")}`;
  if (res.skipped?.length) msg += tr(" Skipped: {skipped}.", { skipped: res.skipped.join("; ") });
  say(infoNotice(msg));
  return { added: res.omfObjects.length + volumesCount };
}
