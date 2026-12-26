// Moved out of mapGraduated.js, which re-exports it: the class of a value (TASKS.csv #1600), all mapLayers.js needs at the start.
export const num = (v) => (v == null || v === "" ? NaN : typeof v === "number" ? v : Number(String(v).trim().replace(/^</, "")));

export function graduatedClassKey(value, breaks) {
  const n = num(value);
  if (!Number.isFinite(n)) return null;
  let i = 0;
  while (i < breaks.length && n >= breaks[i]) i++;
  return `g${i}`;
}
