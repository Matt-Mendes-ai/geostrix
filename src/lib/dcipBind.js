// TASKS.csv #4816 — a DC/IP run's section goes back to the line it was run on: by id, and only while that line holds the readings
// that were inverted. Matched by name, a re-imported L1 took the old section and a deleted L1 came back.
export const dcipRevision = (l) => JSON.stringify([l.readings, l.rho, l.ip ?? null]);
export const newDcipLineId = () => `dcip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

// -> the lines with the section attached, or null when no line passes
export function attachTo(lines, id, same, section) {
  if (!lines.some((l) => l.id === id && same(l))) return null;
  return lines.map((l) => (l.id === id && same(l) ? { ...l, section } : l));
}
