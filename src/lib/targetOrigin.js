// TASKS.csv #6001 (Matt, 2026-12-29: "yes, have all five sides start those jobs") — where a planned hole's target came from, kept on the hole as `origin`; every field is optional, and a hole of
// an older project has none. The project report reads it; nothing else shows it.
// { kind: "overlay" | "shell" | "undrilled" | "program" | "endInOre", modelId, name, element, unit, number, count, modelDate, date, score, backed }: place 1 of 5, backed "4 of 4", dates as ISO text
const DEPTH_FROM = ["modelId", "name", "element", "unit", "modelDate"]; // what gave the elevation

// handed: the target as it arrived in the form's boxes, with its origin; target: the boxes as they are when the hole is added. -> the origin to keep | null
// Another easting or northing is another target: no origin. Another elevation was typed: the place stays, what gave its elevation goes (an overlay's only: a zone's or a shell's target is its own).
export function originToKeep(handed, target) {
  const o = handed?.origin, same = (k) => String(target[k]) === String(handed[k]) || (target[k] !== "" && handed[k] !== "" && Number(target[k]) === Number(handed[k]));
  if (!o || !same("x") || !same("y")) return null;
  return same("z") || o.kind !== "overlay" ? o : Object.fromEntries(Object.entries(o).filter(([k]) => !DEPTH_FROM.includes(k)));
}
