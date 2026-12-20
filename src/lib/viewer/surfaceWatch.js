// TASKS.csv #5277 — what happens after the surface list changes, in one module loaded on first use (ViewerModule is in the startup chunk; this is not, and adds nothing to it):
// a hidden big mesh gives its GPU copy back under pressure, the triangles held and shown go to the crash log's context (src/lib/crashContext.js), and past the display budget
// the caller is told to say so once. meshes: id -> mesh; armed: the budget warning's state from the last call. -> { armed, warnShown: millions of triangles | null }
import { releaseHiddenGpu } from "./gpuRelease.js";
import { surfaceTriangles, budgetStep } from "../surfaceBudget.js";
import { setCrashContext } from "../crashContext.js";

export function watchSurfaces(meshes, surfaces, armed) {
  releaseHiddenGpu(meshes);
  const t = surfaceTriangles(surfaces);
  setCrashContext({ shownTriangles: t.shown, heldTriangles: t.held, surfaces: t.surfaces });
  const step = budgetStep(t.shown, armed);
  return { armed: step.armed, warnShown: step.warn ? Math.round(t.shown / 1e6) : null };
}
