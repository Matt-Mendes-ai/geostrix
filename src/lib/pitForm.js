// TASKS.csv #4877 — the Pit shell's typed fields, read without a silent default. Pure.
import { joinAlso } from "./pitShell.js";

// an extra metal's recovery: blank is 100 %, a typed number is itself (a typed 0 was priced at 100)
export const alsoRecovery = (v) => (v == null || v === "" ? 100 : Number(v));
export const recoveryOutOfRange = (v) => !(alsoRecovery(v) > 0 && alsoRecovery(v) <= 100);

// TASKS.csv #4879 — the models a saved shell priced, charged or reported, for running it again: by id, then by name (a shell saved before
// ids). lost: the priced and penalty ones that are gone or (given the shell's model) off its grid; a gone one only reported is left out. -> { also: [{ g, m }], penalty: [model], lost: [name] }
export function seriesModels(params, voxelModels = [], main = null) {
  const find = (id, name) => (id != null && voxelModels.find((m) => (m.id ?? m.name) === id)) || voxelModels.find((m) => m.name === name) || null;
  const grades = (params?.otherGrades || []).map((g) => ({ g, m: find(g.modelId, g.blockModel) }));
  const lines = params?.inputs?.priceBasis === "product" ? params.inputs.penalties || [] : [];
  const penalty = lines.map((l) => find(l.modelId, l.modelName));
  const off = (m) => !!main && !joinAlso(main.cells, [m]).matched[0]; // on another grid since the shell was run
  const lost = [...grades.filter((x) => x.g.pricing && (!x.m || off(x.m))).map((x) => x.g.blockModel), ...lines.filter((l, i) => !penalty[i] || off(penalty[i])).map((l) => l.modelName || l.label)];
  return { also: grades.filter((x) => x.m), penalty: penalty.map((m) => m || { cells: [] }), lost: [...new Set(lost)] };
}
