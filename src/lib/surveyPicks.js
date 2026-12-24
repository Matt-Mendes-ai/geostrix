// TASKS.csv #5665, #5666 — several survey files chosen or dropped at once (Geophysics > Point survey). The column picker shows one file (or one .xyz
// batch) at a time: the others of the same choice wait behind it and each opens when the one before is imported or cancelled. Before, the first .vs was
// taken and the rest dropped without a word, and one that could not be read was blamed on the first file. Pure.
import { gdfPair } from "./asegGdf.js";

// files -> { pairs: [{ dfn, dat }], vsets: [.vs files], rest: everything else, in the order given }
export function surveyDoors(files) {
  let rest = Array.from(files || []);
  const pairs = [];
  for (let p; (p = gdfPair(rest)); ) { pairs.push(p); rest = rest.filter((f) => f !== p.dfn && f !== p.dat); }
  const vsets = rest.filter((f) => /\.vs$/i.test(f.name));
  return { pairs, vsets, rest: rest.filter((f) => !vsets.includes(f)) };
}

// now: the picker shown (or null); next: another file's. The same choice (`pick`) waits behind it; a new choice replaces it, as it always did
export const queuePick = (now, next) => (now && now.pick && now.pick === next.pick ? { ...now, waiting: [...(now.waiting || []), next] } : next);

// the picker after this one is imported or cancelled, or null
export function nextPick(now) {
  const [next, ...waiting] = now?.waiting || [];
  return next ? { ...next, ...(waiting.length ? { waiting } : {}) } : null;
}
export const waitingNames = (now) => (now?.waiting || []).flatMap((p) => (p.batch ? p.batch.files.map((f) => f.name) : [p.fileName]));

// fn over each file, every failure with its own file -> { values, failed: [{ file, error }] }
export async function readEach(files, fn) {
  const failed = [], values = await Promise.all(Array.from(files, async (file) => { try { return await fn(file); } catch (error) { failed.push({ file, error }); return undefined; } }));
  return { values, failed: failed.sort((a, b) => files.indexOf(a.file) - files.indexOf(b.file)) };
}
