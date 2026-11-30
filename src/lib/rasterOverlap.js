// TASKS.csv #4176 — two [xmin, ymin, xmax, ymax] boxes share some ground (a raster and a terrain): the store drapes a raster still at its import default when a
// terrain that overlaps it arrives. Pure.
export const rasterOverlaps = (a, b) => Array.isArray(a) && Array.isArray(b) && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
