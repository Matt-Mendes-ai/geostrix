// TASKS.csv #5219 — before #5218 a collar column picked as an extra field in the import dialog was saved on the collar itself (c.Pad), while
// the hole filter, the Layout collar table, the edit table and the SQL collars table read the collar's fields from c.attrs only: in a project
// saved then, the field stayed hidden from them. On load the collar's own plain fields (text, or a finite number) move into attrs, where an
// import puts them now. Only a collar with a hole_id is looked at. Not moved: the base columns, an id, keys starting with _, attrs itself,
// a blank or non-plain value (null, '', NaN, true, an object), and the notes the app keeps on a collar's elevation (ELEVATION_NOTES:
// written and read on the collar, never a field).
// A field attrs already holds with another value stays on the collar too, so nothing is lost. Pure; unchanged collars (and the array, when
// none changes) are returned as they are, and a second pass changes nothing.
const BASE = new Set(["hole_id", "x", "y", "z", "azimuth", "dip", "length", "attrs", "id"]);
// zAssumed: collarElevation.js (#2169); zSuspect: collarElevationTrust.js; z_before_snap / z_source: the Data QC snap (#558) and Collar Z from terrain
export const ELEVATION_NOTES = new Set(["zAssumed", "zSuspect", "z_before_snap", "z_source"]);
const movable = (k, v) => !BASE.has(k) && !k.startsWith("_") && !ELEVATION_NOTES.has(k)
  && ((typeof v === "string" && v.trim() !== "") || (typeof v === "number" && Number.isFinite(v)));

function migrateCollar(c) {
  if (!c || typeof c !== "object" || c.hole_id == null || c.hole_id === "") return c;
  const attrs = c.attrs && typeof c.attrs === "object" && !Array.isArray(c.attrs) ? c.attrs : null;
  let out = null;
  for (const [k, v] of Object.entries(c)) {
    if (!movable(k, v)) continue;
    const held = attrs && Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : undefined;
    if (held !== undefined && held !== null && held !== "" && String(held) !== String(v)) continue; // both kept
    if (!out) out = { ...c, attrs: { ...(attrs || {}) } };
    if (held === undefined || held === null || held === "") out.attrs[k] = v;
    delete out[k];
  }
  return out || c;
}

export function migrateCollarFields(collars) {
  if (!Array.isArray(collars)) return collars;
  let changed = false;
  const out = collars.map((c) => { const m = migrateCollar(c); if (m !== c) changed = true; return m; });
  return changed ? out : collars;
}
