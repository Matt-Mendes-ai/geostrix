// Is this a GeoStrix project, and from which version of it? Asked when a file is opened and when a recovery copy is read, both of which
// load the on-demand chunk first (lib/saveLazy.js), so it is not startup JavaScript (#476).
import { PROJECT_VERSION } from "./projectFields.js";

// TASKS.csv #342 — PROJECT_VERSION used to be written but never read. A file from a NEWER GeoStrix can
// carry fields this build doesn't know; loadProjectPayload silently drops unknown keys, and saving the
// file again would make that loss permanent. And any JSON (a package.json, a GeoJSON) used to "open" as
// an empty project. Returns { ok, error?, newer? }. Older versions need no migration today (every format
// change so far was additive with defaults in loadProjectPayload); an ordered migrations table goes here
// the first time one isn't.
export function checkProjectFile(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, error: "This file isn't a GeoStrix project (it isn't a project object)." };
  const known = ["collars", "survey", "layers", "assays", "project"];
  if (!known.some((k) => k in data)) return { ok: false, error: "This file isn't a GeoStrix project (none of collars/survey/layers/assays/project is in it)." };
  const v = Number(data.version);
  if (Number.isFinite(v) && v > PROJECT_VERSION) return { ok: true, newer: v };
  return { ok: true };
}
