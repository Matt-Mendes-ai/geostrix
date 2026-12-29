// TASKS.csv #5877 (Matt, 2026-12-29: "Do both") — the ground a magnetic or gravity model's survey cannot see is drawn striped: grey, with the cell's own
// colour, dulled, in the narrower stripes between. The saved choice is still "grey" (model.unmeasured) and the rule is lib/seenBody.js; only the look is
// here. A 3D DC / IP model has no seenBody and keeps its plain grey (#5863). Everything that has no stripes (KMZ, DXF, a row's plain colour) stays grey too.
export const GREY = 168; // #a8a8a8, UNMEASURED_GREY in lib/layers.js
export const STRIPE = { step: 8, grey: 0.72, dull: 0.35 }; // px from one stripe to the next, square to them; how much of that is grey; how far the colour goes to it
export const isStriped = (m) => m?.unmeasured === "grey" && !!m.seenBody;
export const dulled = (c) => c.map((x) => Math.round(x + (GREY - x) * STRIPE.dull)); // [r, g, b] 0-255
export const css = (c) => `rgb(${c.join(", ")})`;

const n1 = (v) => +v.toFixed(2);
// the diagonal lines across a box, rising to the right, clipped to it: [[x1, y1, x2, y2], ...], `step` px apart square to them
export function diagonals(x, y, w, h, step = STRIPE.step) {
  const out = [], d = step * Math.SQRT2;
  for (let s = Math.ceil((x + y) / d) * d; s < x + w + y + h; s += d) { // the line X + Y = s
    const x1 = Math.max(x, s - y - h), x2 = Math.min(x + w, s - y);
    if (x2 > x1) out.push([x1, s - x1, x2, s - x2]);
  }
  return out;
}
export const diagonalPath = (...box) => diagonals(...box).map((l) => `M${n1(l[0])} ${n1(l[1])}L${n1(l[2])} ${n1(l[3])}`).join("");
// a legend's stripes for the values drawn: four of their colours, low to high (band: value -> colour)
export function stripesOf(values, band) {
  let lo = Infinity, hi = -Infinity;
  for (const v of values) { if (v < lo) lo = v; if (v > hi) hi = v; }
  return hi > lo ? [0, 0.33, 0.67, 1].map((t) => band(lo + t * (hi - lo))) : hi === lo ? [band(lo)] : [];
}
// a legend's swatch: grey, each stripe in the next of these colours
export function stripeSwatch(colours, w = 14, h = 14) {
  const lines = diagonals(0, 0, w, h, 4.6);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#a8a8a8"/>${lines.map((l, i) => `<path d="M${n1(l[0])} ${n1(l[1])}L${n1(l[2])} ${n1(l[3])}" stroke="${colours[Math.floor((i * colours.length) / lines.length)]}" stroke-width="1.9"/>`).join("")}<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" fill="none" stroke="#999"/></svg>`;
}
// the same as a CSS background, over a bar of these colours, low to high
export const stripeCss = (colours) => `repeating-linear-gradient(135deg, #a8a8a8 0 ${n1(STRIPE.step * STRIPE.grey)}px, transparent ${n1(STRIPE.step * STRIPE.grey)}px ${STRIPE.step}px), linear-gradient(90deg, ${colours.length > 1 ? colours.join(", ") : `${colours[0]}, ${colours[0]}`})`;
// a stripe's step on a drawing that is shown fitted to a window or a page: a tall or long one is drawn small, and at 8 of its own units its stripes ran together
// into a pale colour. From its size, so the screen, an exported file and the page agree
export const stepFor = (w, h) => Math.max(STRIPE.step, w / 150, h / 80);
// an SVG pattern of the grey stripes alone, laid over the cells' dulled colours
export const patternSvg = (id, step = STRIPE.step) => `<pattern id="${id}" width="${n1(step)}" height="${n1(step)}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${n1(step * STRIPE.grey)}" height="${n1(step)}" fill="#a8a8a8"/></pattern>`;
// and on a canvas, over the boxes given ([x, y, w, h] in its px)
export function stripeCanvas(ctx, boxes) {
  if (!boxes.length) return;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  ctx.save(); ctx.beginPath();
  for (const [x, y, w, h] of boxes) { ctx.rect(x, y, w, h); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); }
  ctx.clip(); ctx.beginPath();
  for (const l of diagonals(x0, y0, x1 - x0, y1 - y0)) { ctx.moveTo(l[0], l[1]); ctx.lineTo(l[2], l[3]); }
  ctx.lineWidth = STRIPE.step * STRIPE.grey; ctx.strokeStyle = "#a8a8a8"; ctx.stroke(); ctx.restore();
}
// of the cells in the drawn range: how many, how many of them the survey sees, and their share of the volume
export function drawnSeen(m) {
  let n = 0, seen = 0, all = 0, vol = 0;
  for (const c of m.cells) if (!(c.value < m.threshold) && !(c.value > m.rangeMax)) { const v = c.dx * c.dy * c.dz; n++; all += v; if (!c.unmeasured) { seen++; vol += v; } }
  return { n, seen, share: all ? vol / all : 1 };
}
// asked first (Seen only, or All, extrapolated): a striped model whose drawn range is mostly unseen
export const asksFirst = (m) => { const p = isStriped(m) ? drawnSeen(m) : null; return p && p.share < 0.5 ? p : null; };
