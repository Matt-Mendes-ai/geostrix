// TASKS.csv #5745 — one rule for "the same interval of the same hole", used wherever samples are matched by hole, from and to. A depth in feet became
// 85.34400000000001 m, the exports write 85.344, and the two were compared to the last digit: one sample counted as two. Pure.
const round = (v, k) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * k) / k : v);
export const mm = (v) => round(v, 1000);
export const metres6 = (v) => round(v, 1e6); // a depth converted from feet, without the noise of the product
// from and to as they are compared: to the millimetre. A piece under a centimetre (and a point, from = to) to a millionth of a metre, so two thin
// samples inside one millimetre stay two. 0.0094: no length anyone logs, so noise never puts one interval on both sides
export const ivEnds = (r) => { const k = r.to - r.from > 0.0094 ? 1000 : 1e6; return [round(r.from, k), round(r.to, k)]; };
export const ivKey = (r) => { const [f, t] = ivEnds(r); return `${f}|${t}`; };
export const holeIvKey = (r) => `${r.hole_id}|${ivKey(r)}`;
