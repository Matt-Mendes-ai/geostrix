// TASKS.csv #1580 — the Estimation dialog's settings per project, so it reopens as it was left (was inside GradeEstimationModal.jsx).
// TASKS.csv #3273 (Galore Creek review) — moved here so the Variogram tool can hand the dialog a fitted model ("Use this model in
// Estimation") without loading the dialog: three fits of one variogram, and the numbers had to be retyped by hand.
// TASKS.csv #4659 (Codex review 06) — kept under the open project's KEY (#3953, getProjectToken().key), never its name: two 'Untitled project'
// tabs, or one file name in two folders, shared the kriging model and the anisotropy. A rename or Save As keeps the key.
export const lastEstimateSettings = new Map(); // project key -> settings
export const estimateSettingsKey = (projectKey) => String(projectKey ?? "");

// the next Estimation dialog of the project opens on ordinary kriging for `symbol` with this model. A cap (and per-domain caps) kept for
// another element is dropped, as the dialog itself does when the element changes (#1736). `from` says where the model came from.
export function sendVariogramToEstimation(projectKey, { symbol, model, nugget, sill, range, from = "", drift = "none", heights = null }) {
  const key = estimateSettingsKey(projectKey);
  const next = withHandoff(lastEstimateSettings.get(key) || {}, { symbol, vgModel: model || "spherical",
    vgNugget: String(+Number(nugget).toPrecision(4)), vgSill: String(+Number(sill).toPrecision(4)), vgRange: String(+Number(range).toPrecision(4)), vgFrom: from, vgDrift: drift /* #4964 */, vgHeights: heights /* #5543: { from, print } of the surface the pairs were flattened on, or null */, handoffSeq: ++handoffSeq });
  lastEstimateSettings.set(key, next);
  for (const fn of handoffListeners) fn(key, next); // #4120: an Estimation dialog open at the time takes it now
  return next;
}

// TASKS.csv #4120 (#4107 sweep) — the hand-off was lost when the Estimation dialog was OPEN as the model was sent: the dialog stores what it shows
// when it closes, and that overwrote the hand-off. An open dialog on the same element now takes the model at once (onVariogramHandoff), and one
// on another element keeps the hand-off when it closes (storeEstimateSettings), so the next dialog still opens on it.
let handoffSeq = 0;
const handoffListeners = new Set();
const HANDOFF_KEYS = ["symbol", "vgModel", "vgNugget", "vgSill", "vgRange", "vgFrom", "vgDrift", "vgHeights", "handoffSeq"];
function withHandoff(prev, h) {
  const next = { ...prev, sourceKey: "assay", method: "ok" };
  for (const k of HANDOFF_KEYS) next[k] = h[k];
  next.drift = h.vgDrift || "none"; // #4964 — the dialog opens on the drift the variogram was fitted without
  if (prev.symbol !== h.symbol) { delete next.capValue; delete next.capByDomain; }
  return next;
}
export function onVariogramHandoff(fn) { handoffListeners.add(fn); return () => { handoffListeners.delete(fn); }; }
// the dialog's settings as it closes (`mine`, with the handoffSeq it last took): a hand-off sent since then is kept over them
export function storeEstimateSettings(key, mine) {
  const cur = lastEstimateSettings.get(key);
  const next = cur && cur.handoffSeq > (mine.handoffSeq || 0) ? withHandoff(mine, cur) : mine;
  lastEstimateSettings.set(key, next);
  return next;
}

// TASKS.csv #3079 (from #3011) — the downhole range as the flat search's vertical reach: the next Estimation dialog opens with a flat search of
// `radiusM` across and `reachM` up and down (the dialog's Search radius and Vertical reach). Never applied by itself: this is the geologist's click.
export function sendFlatSearchToEstimation(projectKey, { radiusM, reachM }) {
  const key = estimateSettingsKey(projectKey), prev = lastEstimateSettings.get(key) || {};
  const next = { ...prev, searchRadius: +Number(radiusM).toPrecision(4), flatReach: +Number(reachM).toPrecision(4) };
  lastEstimateSettings.set(key, next);
  return next;
}
// the continuity down the holes against the continuity between them, from two fits (each { range }): the ratio and a flat search that follows it
// TASKS.csv #3786 (Scottie Gold) — 'A flat search fits: 60 m across and 6 m up and down' came from a between-holes fit of r² 0.04 (the dialog called it unconstrained two lines below), on holes
// dipping 41-67 degrees through a steep zone. No conclusion from a fit under minR2 (weak), and a flat search only where the holes are near-vertical (vertical: verticalShare >= 0.5, the test
// 'Compute both' uses); on inclined holes 'down the holes' is not 'up and down'.
export const ANISOTROPY_MIN_R2 = 0.3;
export function anisotropyFromFits(downhole, across, { minR2 = ANISOTROPY_MIN_R2, vertical = true, unknown = false } = {}) { // unknown: #4962
  const a = Number(downhole?.range), b = Number(across?.range);
  if (!(a > 0) || !(b > 0)) return null;
  const weakOf = (f) => f?.rSquared != null && Number.isFinite(f.rSquared) && f.rSquared < minR2;
  const weak = weakOf(downhole) || weakOf(across);
  return { downholeM: a, acrossM: b, ratio: b / a, weak, weakFit: weak ? (weakOf(across) ? "across" : "downhole") : null, inclined: !vertical && !unknown, unknownAttitude: !vertical && unknown, flat: !weak && vertical && b / a >= 2 };
}

// TASKS.csv #3499 (from #3079) — the Variogram tool's last anisotropy (downhole and across ranges) per project and element, for the Grade shell
// pane's offer of the flat search. Session only, like the rest of this module.
const anisotropyMemory = new Map(); // project key -> Map(element -> anisotropy)
export function rememberAnisotropy(projectKey, symbol, an) {
  if (!an || !symbol) return;
  const key = estimateSettingsKey(projectKey);
  if (!anisotropyMemory.has(key)) anisotropyMemory.set(key, new Map());
  anisotropyMemory.get(key).set(symbol, an);
}
export const anisotropyFor = (projectKey, symbol) => anisotropyMemory.get(estimateSettingsKey(projectKey))?.get(symbol) || null;
export function forgetAnisotropy(projectKey, symbol) { anisotropyMemory.get(estimateSettingsKey(projectKey))?.delete(symbol); } // #4850

// TASKS.csv #4850 (Codex audit 23, GS-203) — the downhole fit and the fit across the holes were paired by element alone, so a 10 m range down the
// holes in one domain and an 80 m one between the holes in another made an 8:1 anisotropy no population had. A fit is now kept with the
// population it came from (samples and holes, unit, compositing, domain, unsampled fill, model, estimator); a fit from another population
// starts a new pair. The lag and the direction are not part of it: they differ between the two fits by design.
export const anisotropyPopulationKey = ({ samplesFrom = "all", holes = null, unit = "", compositeLength = null, minCoverage = null, domainKey = "", domainValue = "", unsampled = "", model = "", estimator = "" } = {}) =>
  JSON.stringify([samplesFrom, holes, unit, compositeLength, minCoverage, domainKey || "", domainKey ? domainValue : "", unsampled, model, estimator]);
export function keepAnisotropyFit(kept, { symbol, projectKey, population }, side, fit) {
  const same = kept && kept.symbol === symbol && kept.projectKey === projectKey && kept.population === population;
  const base = same ? kept : { symbol, projectKey, population, downhole: null, across: null, flatSent: false };
  return side === "downhole" || side === "across" ? { ...base, [side]: fit, flatSent: false } : base;
}

// TASKS.csv #4659 — the store drops a closed project's settings. A reprojection gives the same project a new key (#3953: its running jobs must
// not land), so they move to it; a typed block-grid origin is left behind when the coordinates changed (newCoordinates)
export function forgetEstimates(projectKey) {
  const key = estimateSettingsKey(projectKey);
  lastEstimateSettings.delete(key);
  anisotropyMemory.delete(key);
}
export function moveEstimates(fromKey, toKey, { newCoordinates = false } = {}) {
  const from = estimateSettingsKey(fromKey), to = estimateSettingsKey(toKey);
  if (from === to) return;
  const settings = lastEstimateSettings.get(from), aniso = anisotropyMemory.get(from);
  if (settings) {
    const next = { ...settings };
    if (newCoordinates) { delete next.originE; delete next.originN; }
    lastEstimateSettings.set(to, next);
  }
  if (aniso) anisotropyMemory.set(to, aniso);
  forgetEstimates(fromKey);
}

// TASKS.csv #3508 (from #3499) - the block height that goes with a flat search from the downhole range: a quarter of it (four cells down a range),
// to the half metre, at least half a metre. A suggestion the geologist applies with the flat search; never by itself.
export const cellHeightFromRange = (downholeM) => (Number(downholeM) > 0 ? Math.max(0.5, Math.round((Number(downholeM) / 4) * 2) / 2) : null);
