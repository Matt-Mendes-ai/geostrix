// TASKS.csv #5877 — how deep a magnetic or gravity model counts as seen (Matt, 2026-12-28). A cell is seen where a stated body, a cube of so many metres
// and so much contrast, would stand at least SEEN_TIMES times out of the noise if it lay there. The engine gives each cell that number for its reference
// cube (support, potential.py seen_support); any other cube is a multiple of it, so the body can be changed on a finished model without a new run.
// It says how well the data see a place, never that what is drawn there is right. The cells below are marked `unmeasured`, as in a 3D DC / IP model
// (#5863): grey as it opens, hidden or in colour, on the model's card. Models made before keep their own supportCutoff and are not touched.
export const SEEN_TIMES = 5;
export const SEEN_SIDES = [100, 200, 500, 1000];
export const SEEN_LEAST = 0.02; // a start that shows less than this share of the model shows next to nothing: the next larger cube is stated
const strength = (b) => b.contrast * b.side ** 3, unitOf = (method) => (method === "grav" ? "g/cm³" : "SI");
export const bodyText = (body, method) => `a ${body.side} m cube of ${body.contrast} ${unitOf(method)}`; // for the records and files: English
export const validBody = (b) => b?.side > 0 && b?.contrast > 0 && Number.isFinite(strength(b));
// the support a cell needs for this body
export const seenCut = (body, reference) => (SEEN_TIMES * strength(reference)) / strength(body);
export const seenBy = (c, body, reference) => c.support >= seenCut(body, reference);
export function seenShare(cells, body, reference) {
  const cut = seenCut(body, reference);
  let all = 0, seen = 0;
  for (const c of cells) { const v = c.dx * c.dy * c.dz; all += v; if (c.support >= cut) seen += v; }
  return all > 0 ? seen / all : 0;
}
// the body a model opens with: what the user stated, else the smallest of SEEN_SIDES that shows at least SEEN_LEAST of the model,
// or the largest when none does (the card then says how little it shows)
export function startBody(cells, reference, { side, contrast } = {}) {
  const c = contrast > 0 ? Number(contrast) : reference.contrast;
  if (side > 0) return { side: Number(side), contrast: c };
  return { side: SEEN_SIDES.find((s) => seenShare(cells, { side: s, contrast: c }, reference) >= SEEN_LEAST) ?? SEEN_SIDES[SEEN_SIDES.length - 1], contrast: c };
}
// what the model holds for a body: its cells marked, how the unseen ones show, and its record (English, as every record). The values are never touched.
export function seenPatch(model, body, reference = model.seenBody.reference) {
  const cut = seenCut(body, reference);
  let seen = 0;
  const cells = model.cells.map((c) => {
    const out = !(c.support >= cut);
    if (!out) seen++;
    if (out === (c.unmeasured === true)) return c;
    const { unmeasured: _was, ...rest } = c;
    return out ? { ...rest, unmeasured: true } : rest;
  });
  return {
    cells, seenBody: { ...body, reference }, supportCutoff: 0,
    unmeasured: seen < cells.length ? model.unmeasured || "grey" : undefined,
    params: { ...model.params, sensitivityLimit: `${seen} of ${cells.length} blocks are inside it: there ${bodyText(body, model.method)} would stand at least ${SEEN_TIMES} times out of the noise (contrast x volume x the root of the summed squares of sensitivity / error). It does not say that what is drawn there is right`,
      supportMeasure: `times out of the noise, for ${bodyText(reference, model.method)}` },
  };
}
