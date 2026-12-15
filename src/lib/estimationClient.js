import { cellsFromColumnsSliced, checkColumns, memberColumns } from "./estimationCells.js"; // TASKS.csv #661; sliced / checkColumns: #3060; memberColumns: #3163
import { packPointsSliced } from "./pointColumns.js"; // TASKS.csv #3008 — the points as columns, not 147,000 cloned objects; sliced: #3389
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
// TASKS.csv #520 — UI-thread side of estimation.worker.js. runEstimation("block" | "dense", points, opts,
// { onProgress(fraction), signal }) resolves with exactly what estimateBlockModel / estimateDenseGrid return; "crossval": crossValidate's (#4963).
// Aborting the signal terminates the worker and rejects with an error whose .cancelled is true. If a worker
// can't be started at all, the estimator runs on this thread instead (slower to feel, same result).
// #661 — a block model comes back as typed columns; the rest of the app reads cell objects, built here once
// TASKS.csv #3060 — built in slices (the window paints between them); `checkOnly`: no cells at all, only { checkColumns } (the lattice and
// values), for a model that is only joined against another (the Estimation dialog's nearest-neighbour check)
const withCells = async (r, { checkOnly = false, signal = null } = {}) => {
  if (!r?.columns) return r;
  const { columns, ...rest } = r;
  // TASKS.csv #3163 — a set's members estimated in the same run: their check columns, or their cells, beside the primary's
  const M = columns.mv?.length || 0;
  if (checkOnly) return { ...rest, checkColumns: checkColumns(columns), ...(M ? { memberCheckColumns: columns.mv.map((_, m) => checkColumns(memberColumns(columns, m))) } : {}) };
  const cells = await cellsFromColumnsSliced(columns, { signal });
  if (!M) return { ...rest, cells };
  const memberCells = [];
  for (let m = 0; m < M; m++) memberCells.push(await cellsFromColumnsSliced(memberColumns(columns, m), { signal }));
  return { ...rest, cells, memberCells };
};
export function runEstimation(kind, points, opts, { onProgress, signal, checkOnly = false } = {}) {
  return new Promise((resolve, reject) => {
    const cancelledError = () => Object.assign(new Error("Cancelled."), { cancelled: true });
    if (signal?.aborted) { reject(cancelledError()); return; }
    const inline = () => import("./estimation.js").then((m) => {
      if (signal?.aborted) throw cancelledError();
      const fn = kind === "crossval" ? m.crossValidate /* #4963 */ : kind === "dense" ? m.estimateDenseGrid : m.estimateBlockModel;
      // #3580 (b) — no worker: the shell's post-process here, the same result as the worker's
      if (kind === "dense" && opts.post) return import("./viewer/shellPost.js").then(({ shellPost }) => { const g = fn(points, { ...opts, onProgress }); const { values: _v, supportCode: _c, supportIndex: _i, ...rest } = g; return { ...rest, post: shellPost(g, { ...opts.post, inShellPoints: opts.post.inShellPoints || [], farPoints: opts.post.farPoints || null }) }; });
      return (checkOnly || opts.members) && kind !== "dense" ? withCells(fn(points, { ...opts, onProgress, columns: true }), { checkOnly }) : fn(points, { ...opts, onProgress }); // #3060; members (columns only): #3163
    }).then(resolve, reject);
    let worker;
    try {
      worker = new Worker(new URL("./estimation.worker.js", import.meta.url), { type: "module" });
    } catch {
      inline();
      return;
    }
    let settled = false, heard = false;
    const finish = (fn, v) => { if (settled) return; settled = true; worker.terminate(); signal?.removeEventListener?.("abort", onAbort); fn(v); };
    const onAbort = () => finish(reject, cancelledError());
    signal?.addEventListener?.("abort", onAbort, { once: true });
    worker.onmessage = (e) => {
      heard = true;
      const d = e.data || {};
      if (d.type === "progress") onProgress?.(d.fraction);
      else if (d.type === "done") { // #3060 — the worker is done with; the cells are built in slices, cancellable
        worker.terminate();
        withCells(d.result, { checkOnly, signal }).then((v) => finish(resolve, v), (err) => finish(reject, err));
      }
      else if (d.type === "error") finish(reject, Object.assign(new Error(d.message), d.weakFit ? { weakFit: d.weakFit } : {})); // weakFit: TASKS.csv #3273
    };
    worker.onerror = (e) => {
      e.preventDefault?.();
      if (heard) { finish(reject, new Error(e.message || tr("The estimation worker stopped."))); return; }
      // never started (module workers unavailable, a blocked script): run here instead
      if (settled) return;
      settled = true; worker.terminate(); signal?.removeEventListener?.("abort", onAbort);
      inline();
    };
    // TASKS.csv #3389 — the columns are packed in slices (the window paints between them); the worker, loading meanwhile, is sent them when ready.
    // opts.unsampledPoints (and each set member's) are arrays of {x, y, z} objects, one per unsampled drilled metre: cloned object by object they were
    // the main thread's biggest hand-off cost, so they go as columns too
    (async () => {
      const packed = await packPointsSliced(points, { signal });
      const send = { ...opts }, packedOpts = {};
      // #3580 (b) — the shell post-process's points as columns too
      if (opts.post) { send.post = { ...opts.post }; delete send.post.inShellPoints; delete send.post.farPoints; if (opts.post.inShellPoints?.length) packedOpts.postIn = await packPointsSliced(opts.post.inShellPoints, { signal }); if (opts.post.farPoints?.length) packedOpts.postFar = await packPointsSliced(opts.post.farPoints, { signal }); }
      if (opts.unsampledPoints?.length) { packedOpts.unsampledPoints = await packPointsSliced(opts.unsampledPoints, { signal }); delete send.unsampledPoints; }
      if (opts.members?.unsampled?.some((u) => u?.length)) {
        packedOpts.memberUnsampled = [];
        for (const u of opts.members.unsampled) packedOpts.memberUnsampled.push(u?.length ? await packPointsSliced(u, { signal }) : null);
        send.members = { ...opts.members, unsampled: opts.members.unsampled.map(() => null) };
      }
      if (!settled) worker.postMessage({ kind, packed, opts: send, packedOpts });
    })().catch((err) => finish(reject, err)); // #3008
  });
}
