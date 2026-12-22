// TASKS.csv #321 — the one running SimPEG job, held at MODULE level rather than in a component's state.
// An inversion can take minutes; if its polling loop lived in the Geophysics panel, switching tabs (which
// unmounts or hides the panel) would orphan the job — still computing in the sidecar, with nobody left to
// collect the result or offer Cancel (software-design review, #321). Here it survives any UI change, and it
// drives the status bar's progress chip through the store's stable setter.
import { landed } from "./projectJobs.js"; // TASKS.csv #3953
import { t as tr } from "./i18n.js";
import { sidecarStartPotentialJob, sidecarStartDcipJob, sidecarStartDcip3dJob, sidecarJobStatus, sidecarJobResult, sidecarCancelJob, abandonSidecarJob, cancelNote, JOB_POLL_MAX_MISSES } from "./desktopJobs.js"; // TASKS.csv #4712: out of desktop.js
import { metresBlock } from "./metresBlock.js"; // TASKS.csv #5340

let current = null; // { id, request, meta, status, result, error, onDone }
let starting = false; // #4815 — a start the engine hasn't answered yet holds the slot too
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn(current));

export function subscribeInversionJob(fn) {
  listeners.add(fn);
  fn(current);
  return () => listeners.delete(fn);
}
export const currentInversionJob = () => current;

// meta: { label, surveyName, ... } — carried to onDone so the caller can build provenance.
// setTaskProgress: the store's stable status-bar setter. onDone(result, job) runs once on success.
// kind: "potential" (mag/grav, #321), "dcip2d" (2D DC resistivity / IP, #322) or "dcip3d" (#643) — one job at a time.
// startJob: the store's startProjectJob (TASKS.csv #3953) — the run belongs to the project it started in: onDone runs only when that project is shown
// (at once, or when its tab is shown again), and closing that project cancels the run in the engine.
export async function startInversionJob(request, meta, { setTaskProgress, onDone, kind = "potential", startJob = null }) {
  const blocked = metresBlock(); if (blocked) return { ok: false, error: blocked }; // TASKS.csv #5340
  if (starting || current?.status?.state === "running") return { ok: false, error: "An inversion is already running." };
  // TASKS.csv #4815 — registered BEFORE the engine is asked: after its reply the shown project may be another one
  let own = null, res;
  const projectJob = startJob?.({ label: meta?.label || "Inversion", cancel: () => { if (current === own && own?.status?.state === "running") sidecarCancelJob(own.id); } }) || null; // #3953
  starting = true;
  try { res = await (kind === "dcip2d" ? sidecarStartDcipJob(request) : kind === "dcip3d" ? sidecarStartDcip3dJob(request) : sidecarStartPotentialJob(request)); }
  finally { starting = false; if (!res?.ok) projectJob?.end(); }
  if (!res.ok) return res;
  if (projectJob?.gone) { await abandonSidecarJob(res.data.id); return { ok: false, cancelled: true, error: tr("Cancelled.") }; } // its project went meanwhile
  current = { id: res.data.id, request, meta, plan: res.data.plan, status: { state: "running", progress: { stage: "starting" }, history: [] }, result: null, error: null, startedAt: Date.now() };
  own = current;
  current.projectJob = projectJob;
  emit();
  poll(current, setTaskProgress, onDone);
  return { ok: true, id: current.id };
}

export async function cancelInversionJob() {
  if (!current || current.status?.state !== "running") return;
  await sidecarCancelJob(current.id);
}

const STAGE_TEXT = {
  starting: "Starting", loading: "Loading SimPEG", mesh: "Building the mesh", sensitivities: "Computing sensitivities",
  iterating: "Iterating", forward: "Forward modelling", dc: "Resistivity", ip: "Chargeability",
};

// TASKS.csv #4820 — whatever goes wrong while following the job, the run ends as failed and says why
async function poll(job, setTaskProgress, onDone) {
  try { await follow(job, setTaskProgress, onDone); }
  catch (e) { job.status = { ...job.status, state: "failed" }; job.error = e.message; setTaskProgress?.(null); job.projectJob?.end(); emit(); }
}

async function follow(job, setTaskProgress, onDone) {
  let misses = 0;
  while (current === job) {
    const st = await sidecarJobStatus(job.id);
    if (current !== job) return;
    if (!st.ok) {
      if (++misses >= JOB_POLL_MAX_MISSES) {
        // #515 — cancel before letting go, so the job doesn't keep the engine's one slot (and its RAM)
        const c = await abandonSidecarJob(job.id);
        job.status = { ...job.status, state: "failed" };
        job.error = `Lost contact with the Python engine (${misses} status checks in a row failed: ${st.error})${cancelNote(c)}`;
        job.projectJob?.end(); // TASKS.csv #4821 — given up on: closing the project has nothing to cancel
        setTaskProgress?.(null); emit(); return;
      }
    } else {
      misses = 0;
      // TASKS.csv #4817 — running until its result is here: 'done' alone let a second start take the slot and this result was dropped
      job.status = st.data.state === "done" ? { ...st.data, state: "running" } : st.data;
      const p = st.data.progress || {};
      // Real progress only (UX review): an iteration count and misfit, never an invented percentage.
      const stage = STAGE_TEXT[p.stage] || "Working";
      const iterating = (p.stage === "iterating" || p.stage === "dc" || p.stage === "ip") && p.iter; // #322: dc / ip stages
      const label = iterating
        ? `${job.meta.label}: ${p.stage === "dc" ? "resistivity " : p.stage === "ip" ? "chargeability " : ""}iteration ${p.iter}/${p.maxIter}${p.phi_d ? ` — misfit ${(p.phi_d / p.target).toFixed(2)}x target` : ""}`
        : p.stage === "forward" && p.iter ? `${job.meta.label}: model ${p.iter}/${p.maxIter}` : `${job.meta.label}: ${stage}…`;
      const pct = p.iter && p.maxIter ? Math.min(99, Math.round((100 * p.iter) / p.maxIter)) : null;
      setTaskProgress?.({ label, pct: pct ?? 5, indeterminate: pct == null, onCancel: () => cancelInversionJob() });
      if (st.data.state !== "running") {
        setTaskProgress?.(null);
        if (st.data.state === "done") {
          const r = await sidecarJobResult(job.id);
          if (current !== job) return;
          job.status = st.data;
          // TASKS.csv #3953 — into its own project: shown, at once; in another tab, when that tab is shown (a newer run may have started by then); closed, never
          if (r.ok && job.projectJob && !(await landed(job.projectJob))) { job.status = { ...job.status, state: "cancelled" }; emit(); return; }
          if (r.ok) { job.result = r.data; try { onDone?.(r.data, job); } catch (e) { job.error = `Result could not be added: ${e.message}`; } }
          else { job.status = { ...job.status, state: "failed" }; job.error = r.error; } // #4820
        } else if (st.data.state === "failed") {
          job.error = st.data.error || "The job failed.";
        }
        job.projectJob?.end(); // TASKS.csv #3953 — finished: a later close has nothing to cancel
        emit();
        return;
      }
      emit();
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}
