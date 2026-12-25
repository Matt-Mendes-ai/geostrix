// TASKS.csv #2530 (review #2486, WA lithium) — the same code in the same 30 holes gave 160.8 Mm³, 4.85 Mm³, 0.53 Mm³, 0.30 Mm³ or nothing,
// depending on the tool, each printed to the cubic metre (528,073 m³). An indicator envelope's volume moves by tens of percent with its cell
// and search, so it is given to two significant figures, beside a check anyone can redo by hand: the logged length of the code times the
// area each hole stands for (handVolume.js, #5724). The reviewer's hand figure for pegmatite there was 0.48-0.54 Mm³.

// 528,073 -> 530,000; 4,851,143 -> 4,900,000; 0 / bad -> 0
export function roundVolume(m3, sig = 2) {
  const v = Number(m3);
  if (!(v > 0) || !Number.isFinite(v)) return 0;
  const p = Math.pow(10, Math.floor(Math.log10(v)) - (sig - 1));
  return Math.round(v / p) * p;
}
