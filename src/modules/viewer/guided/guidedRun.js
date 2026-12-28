// TASKS.csv #3932 (batch 2, Main 2026-11-21) — a guided tool's "Build it for me" without its card: what an AI app's modelling change tools run (lib/mcpActions.js, through the
// StrixViewer hook modules/viewer/useMcpModelActions.js). It is GuidedTool.jsx's own build, as a promise: the tool's check, its automatic settings, the settings put in place,
// the run once they have rendered, and the surfaces it made (the ones not there before) once the engine's busy flag has fallen. The engine's progress and Cancel are in the status
// bar, as for the card. Nothing is chosen here: every value and verdict is the tool's (guidedTools.js), so an AI app gets exactly the card's answers and refusals.
//   getApi(): the api GuidedTool is given (ViewerModule.jsx), read afresh each time: a setting takes a render to arrive; getCtx(): the tool's ctx, from the store as GuidedTool builds it
import { autoSurface, QUICK_RESOLUTION, runReasons } from "../../../lib/auto/autoSurface.js"; // runReasons: #4206
import { detailsText } from "../../../lib/noticeDetails.js"; // TASKS.csv #5287
import { roleForLithology } from "../../../lib/layers.js";
import { toolById, BODIES, COVER, GRADE, ROCK_LAYERS, BODY_ROLES, unitsByHoles, VEINS, ALTERATION } from "./guidedTools.js"; // VEINS, ALTERATION: #3932 batch 3
import { trendInUse } from "../../../lib/trend.js"; // TASKS.csv #5544

const fail = (error) => ({ ok: false, error });
const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const SETTINGS_WAIT_MS = 5000, QUIET_MS = 1500, RUN_WAIT_MS = 9 * 60000;

// the tool's ctx, as GuidedTool.jsx builds it (a test holds the two to the same fields)
export function guidedCtx(store, computeIntercepts, gradePrep = null) { // gradePrep: #5068, the grade run's own settings (guidedApi.gradePrep)
  const rows = store.layers?.litho || [], mcodes = store.modellingCodes?.codes || [];
  let cache = null;
  return { rows, veins: store.layers?.vein || [], structures: store.layers?.structure || [], alt: store.layers?.alt || [] /* #3932 batch 3 */, custom: store.customLayers || [] /* #4210 */, assays: store.assays || [], survey: store.survey || [], gradePrep, assayElements: store.assayElements || [], hasDensity: (store.layers?.sg || []).length > 0, gradeTrend: trendInUse(store.structuralTrends, "gradeShell"), collars: store.collars || [], hasTerrain: !!store.terrain,
    describe: () => "", target: (v) => (mcodes.some((c) => c.name === v) ? `mcode:${v}` : v), roleOf: (v) => mcodes.find((c) => c.name === v)?.role || roleForLithology(v), isCover: (v) => (mcodes.find((c) => c.name === v)?.role || roleForLithology(v)) === "overburden",
    intercepts: () => (cache ||= (computeIntercepts?.() || []).filter((c) => c.layerKey === "litho")) };
}

// which guided tool builds this rock, by its role (Modelling codes, else its name): a cover's base when it is overburden, a body when it is an intrusion, dyke, vein or breccia, else the layers of the rocks that
// lie in a steady order (Rock layers). -> a guided tool
export const toolForRock = (ctx, rock) => (ctx.isCover(rock) ? COVER : BODY_ROLES.has(ctx.roleOf(rock)) ? BODIES : ROCK_LAYERS);
export { toolById, GRADE, ROCK_LAYERS, unitsByHoles, VEINS, ALTERATION };

// -> { ok: true, built: [names], ids, reasons: [text], notes: [text] } | { ok: false, error }
// the run's own warnings, word for word (data support, closed at the search radius, extrapolation, one hole): the messages it added under the sidebar that say how far to trust it
const PROTECTIVE = /ARTIFICIALLY|data support|extrapolat|not a resource|NOT a statistical|one hole alone|Part of this shell|beyond the drilling|dilute/i;
// #5287: a describeError notice's details too (the engine's words; its More is a lazy element carrying them, #5214)
const detailsOf = (n) => (typeof n?.more === "string" ? n.more : n?.more?.props?.children?.props?.details ? detailsText(n.more.props.children.props.details) : "");
const noticeText = (n) => (typeof n === "string" ? n : n?.message ?? [n?.text, detailsOf(n)].filter(Boolean).join(" "));
export async function runGuided({ tool, value, mode, ctx, getApi, getNotices = () => [], sleep = realSleep, settingsWaitMs = SETTINGS_WAIT_MS, quietMs = QUIET_MS, runWaitMs = RUN_WAIT_MS }) {
  if (!tool) return fail("Unknown model tool.");
  const feed = tool.feed(ctx);
  if (feed) return fail(feed);
  const why = tool.check(ctx, value);
  if (why) return fail(why);
  const auto = tool.auto ? tool.auto(ctx, value, mode) : autoSurface({ collars: ctx.collars, contacts: tool.contacts(ctx, value), hasLogs: true, maxResolution: QUICK_RESOLUTION, survey: ctx.survey });
  if (!auto.ok) return fail((auto.verdict || []).join(" ") || "The data cannot support this yet.");
  const api0 = getApi();
  if (!api0) return fail("StrixViewer is not ready.");
  if (api0.busy) return fail("Another model is running in GeoStrix: one at a time. Try again when it has finished.");
  const before = new Set((api0.surfaces || []).map((s) => s.id)), noticesBefore = new Set(getNotices() || []);
  try { (tool.prepare || ((a, v) => a.setModelResolution(v.resolution)))(api0, auto.values); } catch { return fail("The model's settings could not be put in place."); }
  const ready = tool.ready || ((a, v) => a.modelResolution === v.resolution);
  for (let waited = 0; !ready(getApi(), auto.values); waited += 30) { if (waited >= settingsWaitMs) return fail("GeoStrix did not apply the model's settings. Try again."); await sleep(30); }
  const api = getApi();
  let sawBusy = false, returned = false, quiet = 0;
  let started; try { started = Promise.resolve(tool.run(api, value, ctx, auto.values)); } catch { return fail("The model could not be started."); }
  let rejected = null; // TASKS.csv #5078 — the run's own failure, kept (a run that threw after making a surface came back ok, its message lost)
  const run = started.then(() => { returned = true; }, (e) => { returned = true; rejected = e || new Error("failed"); });
  // a run is finished when the busy flag it raised falls; one that never raised it (it stopped with a message) a moment after it returned (GuidedTool's rule)
  for (let waited = 0; ; waited += 50) {
    const busy = !!getApi()?.busy;
    if (busy) { sawBusy = true; quiet = 0; } else if (returned) { quiet += 50; if (sawBusy || quiet >= quietMs) break; }
    if (waited >= runWaitMs) return fail("The model is still running in GeoStrix; check its progress in the status bar.");
    await sleep(50);
  }
  await run;
  const made = (getApi()?.surfaces || []).filter((s) => !before.has(s.id));
  if (rejected) { // #5078 — a failure is a failure: its message, and what it left listed apart (not as built)
    const msg = String(rejected?.message ?? rejected).replace(/\s+/g, " ").trim().slice(0, 900);
    const left = made.length ? ` It left ${made.map((x) => x.name).join(", ").slice(0, 300)} in the scene, not complete.` : ""; // the AI app's door passes on the error text only
    return { ok: false, error: `The model run failed: ${msg}${left}`, ...(made.length ? { partial: made.map((s) => s.name), partialIds: made.map((s) => s.id) } : {}) };
  }
  if (!made.length) { // TASKS.csv #3932 batch 3 — the run's own message, word for word (live: a vein code that is a set said only "Nothing was built")
    const why = (getNotices() || []).filter((n) => !noticesBefore.has(n)).map(noticeText).map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean).slice(-2);
    return fail(why.length ? `Nothing was built: ${why.join(" ").slice(0, 900)}` : "Nothing was built: it was cancelled, or the run stopped with a message (the messages at the foot of the side panel say why).");
  }
  const reasons = (tool.auto ? (auto.reasons || []).map((x) => x.text) : runReasons(auto, made) /* #4206 — what the run used */).filter(Boolean);
  const notes = [...(tool.result ? tool.result(made, ctx, getApi()) : []), ...(auto.notes || []), ...tool.notes(ctx, value)].filter(Boolean);
  const messages = (getNotices() || []).filter((n) => !noticesBefore.has(n)).map(noticeText).filter((t) => PROTECTIVE.test(t)).map((t) => t.replace(/\s+/g, " ").trim().slice(0, 900)).slice(0, 5);
  return { ok: true, built: made.map((s) => s.name), ids: made.map((s) => s.id), made, reasons, notes, messages };
}
