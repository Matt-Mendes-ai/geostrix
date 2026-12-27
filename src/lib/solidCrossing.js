// TASKS.csv #5504 (Codex geology review) — a solid that crosses itself or another of its parts has no sure volume: two boxes overlapping by
// 500 m3 gave 9,000 m3 for 8,500. The kept solid check (#860 / #3791) says which; too big a mesh is not checked, and that is said.
import { validateSolidAsync } from "./solidValidateClient.js";
import { t as tr } from "./i18n.js";

export async function solidCrossing(geometry) {
  const p = geometry?.attributes?.position?.array, i = geometry?.index?.array;
  if (!p || !i) return { crossing: false, unchecked: false };
  const v = await validateSolidAsync(p, i);
  return { crossing: v.selfIntersectingPairs > 0, unchecked: v.checked === false };
}

// the params without their volume and tonnage figures, for a solid whose surfaces cross
export const withoutVolume = (params) => params && Object.fromEntries(Object.entries(params).filter(([k]) => !/volume|tonn|m3$/i.test(k)));

// TASKS.csv #5889 — the record a solid tool saves: an open result has no inside, so it keeps no volume, neither its own nor among its parameters
// (an export prints those, and the card lists them). spec: { closure, volumeM3, params, … }
export const savedSolid = (spec) => (spec.closure === "open" ? { ...spec, volumeM3: null, params: withoutVolume(spec.params) } : spec);

// TASKS.csv #5518 — the same answer from plain arrays (a pick list, a build's notice), kept per index array
const seen = new WeakMap();
export function solidCrosses(positions, indices) {
  if (!positions?.length || !indices?.length) return Promise.resolve(false);
  let p = seen.get(indices);
  if (!p) seen.set(indices, (p = solidCrossing({ attributes: { position: { array: positions } }, index: { array: indices } }).then((r) => r.crossing, () => false)));
  return p;
}

export const crossText = () => tr("Surfaces cross.");
