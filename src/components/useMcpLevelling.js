// TASKS.csv #4093 (AI app access batch 5, piece D; Matt, 2026-11-25) — an AI app's level_surveys runs THE Level surveys dialog (LevellingPanel, #1001), as a person would: Geochem opens it, the sample type, the
// element, the column that tells surveys apart, the two surveys and the tie distance the call names are put in it, its own method rule decides (tie samples first; Huber on the same ties or quantile matching only
// when asked, and quantile is labelled statistical), and its own Write is pressed. It writes ONE new element column (Cu -> Cu_lev) with a basis column saying how each value got there; the source values are
// never touched, and a levelled column already there is never replaced. The dialog's own refusals (too few shared sites, one survey only) come back in its words. The answer's `revert` (mcpActions.js) takes the
// column out again.
//   g(): the dialog's state, setters and its write, read afresh (the panel passes a getter over a ref).
import { useRef } from "react";
import { useModuleAction } from "../lib/menuRequests.js";

const fail = (error) => ({ ok: false, error });
const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lower = (v) => String(v ?? "").trim().toLowerCase();
const METHODS = ["ties", "huber", "quantile"];
const names = (list, n = 12) => list.slice(0, n).map((x) => `'${String(x).slice(0, 50)}'`).join(", ");

// p: { medium?, element?, column?, reference?, survey?, radius_m?, method? } -> { ok, changed: 'calculated element', name, ... } | { ok: false, error }
export async function levelAction(g, p, { sleep = realSleep } = {}) {
  let s = g();
  for (let w = 0; !s && w < 15000; w += 100) { await sleep(100); s = g(); }
  if (!s) return fail("The Level surveys dialog did not open in GeoStrix. Try again.");
  if (!s.surfaceSamples?.length || !s.elements?.length) return fail("This project has no surface samples to level.");
  const method = p?.method == null ? "ties" : lower(p.method);
  if (!METHODS.includes(method)) return fail("'method' is 'ties' (the default: the median ratio at sites both surveys sampled), 'huber' (a line fitted on the same ties) or 'quantile' (statistical, for surveys with no shared sites).");
  if (p?.radius_m != null && !(Number(p.radius_m) > 0)) return fail("'radius_m' is the distance in metres within which two samples are the same site, more than 0.");
  if (p?.medium != null) {
    const m = s.media.find((x) => lower(x) === lower(p.medium));
    if (!m) return fail(`No sample type '${String(p.medium).slice(0, 40)}'. The types: ${names(s.media)}.`);
    if (s.medium !== m) { s.setMedium(m); s.setMsg(null); }
  }
  if (p?.element != null) {
    const e = s.elements.find((x) => lower(x.symbol) === lower(p.element));
    if (!e) return fail(`No element '${String(p.element).slice(0, 32)}' to level. The elements: ${s.elements.slice(0, 24).map((x) => x.symbol).join(", ")}.`);
    if (s.symbol !== e.symbol) { s.setSymbol(e.symbol); s.setMsg(null); }
  }
  if (p?.column != null) {
    const c = s.columns.find((x) => lower(x) === lower(p.column));
    if (!c) return fail(`'${String(p.column).slice(0, 40)}' does not tell surveys apart here. The columns: ${names(s.columns)}.`);
    if (s.column !== c) { s.setColumn(c); s.setMsg(null); }
  }
  await sleep(400); s = g();
  const keys = s.surveys.map((x) => x.key);
  if (keys.length < 2) return fail("One survey under this column: choose another that tells surveys apart, such as year or lab ('column').");
  for (const [arg, set] of [["reference", s.setRefPick], ["survey", s.setSurPick]]) {
    if (p?.[arg] == null) continue;
    const k = keys.find((x) => lower(x) === lower(p[arg]));
    if (!k) return fail(`No survey '${String(p[arg]).slice(0, 50)}' under '${s.column}' in ${s.medium}. The surveys: ${names(keys)}.`);
    set(k); s.setMsg(null);
  }
  if (p?.radius_m != null) s.setRadiusM(Number(p.radius_m));
  await sleep(500); s = g();
  // the dialog never adjusts a survey to itself: when it kept another one than the call named, say so instead of levelling a different pair
  if ((p?.reference != null && lower(s.reference) !== lower(p.reference)) || (p?.survey != null && lower(s.survey) !== lower(p.survey)) || s.reference === s.survey) return fail("Reference and the survey to adjust must be two different surveys: name them ('reference', 'survey').");
  if (!s.fit) return fail("There is nothing to level with these choices.");
  // the dialog's own method rules
  if (method === "ties" && !s.canTies) return fail(`${s.fit.ties?.n || 0} shared site(s) between '${s.reference}' and '${s.survey}'; ${s.MIN_TIES} needed. A larger 'radius_m' finds more; 'quantile' is the statistical fallback for surveys with no shared sites (it assumes both sampled the same population).`);
  if (method === "huber" && !s.canHuber) return fail("The Huber line needs more shared sites than these surveys have: use 'ties', or a larger 'radius_m'.");
  if (method === "quantile" && !s.canStat) return fail(`Quantile matching needs ${s.MIN_STAT} measured samples in each survey (here ${s.fit.nReference} and ${s.fit.nSurvey}).`);
  s.setMethodPick(method === "ties" ? null : method);
  await sleep(300); s = g();
  if (s.method !== method) return fail(`The dialog would level by '${s.method || "nothing"}', not '${method}': ${s.fit.ties?.huber ? "" : "the Huber line needs more shared sites. "}choose another method.`);
  const col = s.levelledSymbol(s.symbol);
  if (s.surfaceElements.some((e) => e.symbol === col)) return fail(`'${col}' already exists: GeoStrix does not replace a levelled column. Remove it in Geochem first.`);
  const before = s.preview, ties = s.fit.ties;
  const out = { ok: true, changed: "calculated element", name: col, element: s.symbol, medium: s.medium, column: s.column, reference: s.reference, survey: s.survey, method,
    ...(method !== "quantile" && ties?.ok ? { tie_sites: ties.n, factor: Number(Number(ties.factor).toPrecision(4)), factor_low: Number(Number(ties.low).toPrecision(3)), factor_high: Number(Number(ties.high).toPrecision(3)) } : {}),
    ...(before ? { median_before: Number(Number(before.before.median).toPrecision(4)), median_after: Number(Number(before.after.median).toPrecision(4)), median_reference: Number(Number(before.reference.median).toPrecision(4)) } : {}),
    ...(method === "quantile" ? { warning: "Estimated, not tied: statistical quantile matching assumes both surveys sampled the same population; each sample records it in its basis column." } : {}) };
  s.write();
  await sleep(300); s = g();
  const withValue = (s.surfaceSamples || []).filter((x) => x.medium === out.medium && Number.isFinite(x.values?.[col]));
  const refN = withValue.filter((x) => String(x.attrs?.[`${col}_basis`] || "").startsWith("reference")).length;
  out.levelled_samples = withValue.length - refN; out.reference_samples = refN;
  s.onClose?.();
  return out;
}

export function useMcpLevelling(getState) {
  const ref = useRef(null);
  ref.current = getState();
  useModuleAction(["mcp-levelling-run"], async (_a, p) => {
    const reply = (r) => { try { p?.reply?.(r); } catch { /* gone */ } };
    try { reply(await levelAction(() => ref.current, p)); } catch { reply(fail("The surveys could not be levelled.")); }
  });
}
