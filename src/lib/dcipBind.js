// TASKS.csv #4816 — a DC/IP run's section goes back to the line it was run on: by id, and only while that line holds the readings
// that were inverted. Matched by name, a re-imported L1 took the old section and a deleted L1 came back.
export const dcipRevision = (l) => JSON.stringify([l.readings, l.rho, l.ip ?? null]);
export const newDcipLineId = () => `dcip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

// -> the lines with the section attached, or null when no line passes
export function attachTo(lines, id, same, section) {
  if (!lines.some((l) => l.id === id && same(l))) return null;
  return lines.map((l) => (l.id === id && same(l) ? { ...l, section } : l));
}

const data = (v) => (Array.isArray(v) && v.length && v.every((x) => x == null) ? null : v ?? null); // #4980 — all empty = none
export const sameData = (a, c, k) => JSON.stringify(data(a[k])) === JSON.stringify(data(c[k]));
// #4973 — are these the readings a shown result was made from? (obs holds no errors)
export const sameReadings = (a, c) => ["readings", "rho", "ip"].every((k) => sameData(a, c, k));

// #4973 — saving over a line. A save with apparent resistivities is a whole dataset: when the data differ, the old errors, pole side
// and inverted section (with its predicted values) belong to readings that are gone. Partial updates (placement, pole flip) keep them.
export function mergeSavedLine(old, entry) {
  const differs = (k) => !sameData(old, entry, k);
  let base = old;
  if (Array.isArray(entry.rho) && ["readings", "rho", "ip", "err"].some(differs)) {
    base = { ...old };
    for (const k of ["err", "poleSide", "ipKind", "section", "currentUnit", "leftOut" /* #5598 */, "flag" /* #5960 */]) delete base[k];
  }
  return { ...base, ...entry, id: old.id };
}

// TASKS.csv #5605 — whether the Place step's position is a whole one that the kept line does not hold yet
export function placementChanged(kept, now) {
  if (!["x0", "y0", "x1", "y1"].every((k) => String(now?.[k] ?? "").trim() !== "" && Number.isFinite(Number(now[k])))) return false;
  return ["x0", "y0", "x1", "y1", "scale", "ground", "positions", "stations", "pts"].some((k) => JSON.stringify(kept?.[k] || null) !== JSON.stringify(now[k] || null));
}
