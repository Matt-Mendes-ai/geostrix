// TASKS.csv #5543 — a short print of what an estimate's heights were measured from (a surface, the terrain), kept with the model: another print
// now means it was changed since. Rounded to the centimetre, so a project saved and opened again prints the same. Pure.
import { terrainPrint } from "./explicitBuild.js";

const prints = new WeakMap(), f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
function printOf(lists) {
  let h = 2166136261;
  for (const a of lists) for (let i = 0; i < a.length; i++) { f64[0] = Math.round(a[i] * 100) + 0; h = Math.imul(h ^ u32[0], 16777619); h = Math.imul(h ^ u32[1], 16777619); }
  return (h >>> 0).toString(36);
}
const kept = (src, make) => { if (!prints.has(src)) prints.set(src, make()); return prints.get(src); };

// from: "ground" | "surface:<id>" -> the print, or null when it is no longer there. The ground is the loaded terrain
export function heightsPrint(from, { surfaces, terrain }) {
  if (from === "ground") return terrain ? `t${terrainPrint(terrain)}` : null;
  const s = (surfaces || []).find((x) => `surface:${x.id}` === from);
  return s ? kept(s, () => printOf([s.vertices || [], s.indices || []])) : null;
}

// rec: a model's params.heightsFrom ({ from, print })
export const heightsStale = (rec, now) => !!rec?.print && heightsPrint(rec.from, now) !== rec.print;
