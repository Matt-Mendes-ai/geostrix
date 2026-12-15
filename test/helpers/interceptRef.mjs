// Codex batch 34 (#5017-#5032): one synthetic assay shape for Best Intercepts, the section and the mining-width route
export const units = { Au: "ppm", Ag: "ppm" };
export const row = (hole_id, from, to, Au, extra = {}) => ({ hole_id, from, to, values: { Au }, ...extra });
export const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
// what the section window is sent for one element of these rows
export const sectionPoints = (rows, sym = "Au", u = "ppm") => rows.filter((r) => r.values[sym] != null).map((r) => ({ hole_id: r.hole_id, md: (r.from + r.to) / 2, assay: { sym, value: r.values[sym], from: r.from, to: r.to, u, ...(r.qualifiers?.[sym] ? { q: r.qualifiers[sym] } : {}), ...(r.source === "pXRF" ? { pxrf: true } : {}) } }));
