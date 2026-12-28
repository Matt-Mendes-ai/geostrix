// TASKS.csv #2562 — a name already taken gets ' (2)', ' (3)' ...: two rasters were both 'SYNTHETIC_groundmag_mga50 IDW 25 m, blanked > 75 m'
export function uniqueName(name, taken) {
  const set = new Set(taken || []);
  if (!set.has(name)) return name;
  let k = 2;
  while (set.has(`${name} (${k})`)) k++;
  return `${name} (${k})`;
}
// #5974 — is it that name, or that name with a number: a tool that replaces its own raster finds it either way
export const isNamed = (name, base) => name === base || (String(name).startsWith(base) && /^ \(\d+\)$/.test(String(name).slice(base.length)));
