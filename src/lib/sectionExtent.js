// TASKS.csv #4315 (Matt: "I want to be able to resize the width and height of the cross section") — a section's drawn extent, set in its window:
// Length (m along the line) and Top / Bottom (elevation, m), each blank = Auto as before. Saved on the section (lengthM, zTop, zBottom), so the
// project file, Layout snapshots, the exports and the ‹ › steps keep them.
// Length recuts the line about its own centre and azimuth; the length it had before the first change is kept (autoLengthM), so Auto restores
// that line exactly (a stepped section moves its centre, not its length). Top / Bottom replace the automatic (padded) ends of the drawn range.

const finite = (v) => v != null && v !== "" && Number.isFinite(Number(v));

export const sectionLength = (s) => Math.hypot(s.bx - s.ax, s.by - s.ay);

// the section's ends cut to `length` m about its centre, along its own direction
export function recutAbout(s, length) {
  const len = sectionLength(s) || 1, h = Math.max(1, length) / 2;
  const ux = (s.bx - s.ax) / len, uy = (s.by - s.ay) / len, cx = (s.ax + s.bx) / 2, cy = (s.ay + s.by) / 2;
  return { ax: cx - ux * h, ay: cy - uy * h, bx: cx + ux * h, by: cy + uy * h };
}

// the saved section after the window set its extent: { lengthM, zTop, zBottom }, a number or null (Auto) each; a key left out is unchanged.
// Auto is the key set to undefined, not deleted: the store's upsertSection merges into the saved section (a deleted key would survive there);
// undefined is left out of the project file.
export function withSectionExtent(s, extent = {}) {
  const next = { ...s };
  if ("lengthM" in extent) {
    const L = finite(extent.lengthM) && Number(extent.lengthM) >= 1 ? Math.min(100000, Number(extent.lengthM)) : null;
    const auto = finite(s.autoLengthM) ? Number(s.autoLengthM) : Math.round(sectionLength(s) * 100) / 100;
    if (L != null) Object.assign(next, recutAbout(s, L), { lengthM: L, autoLengthM: auto });
    else Object.assign(next, finite(s.autoLengthM) ? recutAbout(s, auto) : {}, { lengthM: undefined, autoLengthM: undefined });
  }
  for (const k of ["zTop", "zBottom"]) if (k in extent) next[k] = finite(extent[k]) ? Number(extent[k]) : undefined;
  if (finite(next.zTop) && finite(next.zBottom) && next.zTop <= next.zBottom) Object.assign(next, { zTop: undefined, zBottom: undefined }); // a range upside down: Auto
  return next;
}

// what a step or a new section carries over from the one it came from
export const extentOf = (s) => Object.fromEntries(["lengthM", "autoLengthM", "zTop", "zBottom"].filter((k) => finite(s?.[k])).map((k) => [k, Number(s[k])]));

// the drawn elevation range: minZ / maxZ are what the data span (Infinity / -Infinity when nothing); the automatic ends are padded 8 % as before,
// a set Top / Bottom is drawn exactly
export function drawnZRange(minZ, maxZ, zTop = null, zBottom = null) {
  let lo = minZ, hi = maxZ;
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) { lo = 0; hi = 100; }
  const pad = (hi - lo) * 0.08 || 10;
  lo -= pad; hi += pad;
  const top = finite(zTop) ? Number(zTop) : null, bottom = finite(zBottom) ? Number(zBottom) : null;
  if (top != null && bottom != null && top <= bottom) return { minZ: lo, maxZ: hi };
  if (top != null) { hi = top; if (lo >= hi) lo = hi - Math.max(10, pad); }
  if (bottom != null) { lo = bottom; if (hi <= lo) hi = lo + Math.max(10, pad); }
  return { minZ: lo, maxZ: hi };
}
