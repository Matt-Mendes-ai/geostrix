// TASKS.csv #5277 — how many triangles the model surfaces hold and show. A surface's full mesh stays in memory (the picking, sections, volumes and export read it) whether it is shown or not,
// about 100 bytes of the window's 4 GB JS heap per triangle with the copies kept for saving, and a shown one is also on the GPU (about 40 bytes): measured on synthetic DXF solids
// (TASKS.csv #5277). SHOWN_TRIANGLE_WARN is where the window says so, once; faceCount is the triangle count each surface carries.
export const SHOWN_TRIANGLE_WARN = 20_000_000;

export function surfaceTriangles(surfaces) {
  let shown = 0, held = 0, n = 0;
  for (const s of surfaces || []) {
    const t = Number(s?.faceCount) || 0;
    held += t; n++;
    if (s?.visible !== false) shown += t;
  }
  return { shown, held, surfaces: n };
}

// the warning is given when the shown triangles cross the budget upward, and again only after they have been under it: -> { warn, armed }
export function budgetStep(shown, armed, limit = SHOWN_TRIANGLE_WARN) {
  if (shown > limit) return { warn: armed, armed: false };
  return { warn: false, armed: true };
}
