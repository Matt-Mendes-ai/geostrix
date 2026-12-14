// Synthetic closed meshes for the solid / volume tests (TASKS.csv #4695-#4699): an outward-wound box, and helpers to move or flip one.
export const box = (name, [x0, y0, z0], [x1, y1, z1]) => ({
  name,
  positions: new Float64Array([x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]),
  indices: new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]),
});
// meshes joined into one (vertex ids offset)
export const join = (...ms) => {
  const pos = [], idx = [];
  for (const m of ms) { const o = pos.length / 3; pos.push(...m.positions); for (const i of m.indices) idx.push(i + o); }
  return { positions: new Float64Array(pos), indices: new Uint32Array(idx) };
};
// every triangle reversed (an inside-out shell)
export const flipped = (m) => { const ix = Uint32Array.from(m.indices); for (let t = 0; t < ix.length; t += 3) [ix[t + 1], ix[t + 2]] = [ix[t + 2], ix[t + 1]]; return { ...m, indices: ix }; };
