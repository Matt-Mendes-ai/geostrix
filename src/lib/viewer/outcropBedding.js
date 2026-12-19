// TASKS.csv #5243 — outcrop bedding (Geological Mapping > Outcrop structures, the project's surfaceStructures): the measurements a
// stack could take as orientations. The GemPy stack takes its orientations from structures logged in the holes only, so a project with
// outcrop bedding stations got the same result as without them and no word of it (folded synthetic case, #5239: 12 stations left out
// silently). The run now says how many were left out; using them is #5245.
export function outcropBeddingRows(sets) {
  const out = [];
  for (const s of sets || []) for (const r of s?.rows || []) {
    if (r?.cls !== "bedding") continue;
    if (![r.x, r.y, r.dip, r.dipDir].every((v) => v !== null && v !== "" && Number.isFinite(Number(v)))) continue;
    out.push(r);
  }
  return out;
}
