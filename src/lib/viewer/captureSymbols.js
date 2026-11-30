// TASKS.csv #4267 (Kendal review, a regression of #3855 by another door) — at a fixed scale a Layout viewport drew the rock-sample symbols at the size
// the LIVE 3D zoom had built them for (#1597 sizes them for the view's metres per pixel when they are built): dots 1.5 mm wide after one Refresh, blobs
// 4 mm wide after another, and specks in the export's print pass, all at the same 1 : 10,000. #3855 gave the collar markers the capture's own frame;
// the symbols sized from a metres-per-pixel get it here. While a true-scale capture renders, each kind is sized for the capture's metres per frame px,
// then put back for the live view. Pure: the viewer passes what each kind does.
//   surface samples  — rebuilt at the capture's metres per px (their floor is in the mesh sizes), then rebuilt at the live one
//   survey points    — their floor uniform set in place (#3401); back to the size they were built for
//   outcrop symbols  — their strike-line floor uniform (#3844); the render loop sets the live one again on its next frame
// Already right: collar markers and tubes (#3855's shader floor), hole / sample / section labels (sized against the capture camera).
// kinds: [{ on: bool, sizedFor: number (the mpp it was built for, or NaN), size(mpp) -> bool (false: could not), back() }]
export const sameMpp = (a, b) => Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0 && Math.abs(Math.log2(a / b)) < 0.01;
export function sizeSymbolsFor(mpp, kinds) {
  const back = [];
  if (!(mpp > 0)) return () => {};
  for (const k of kinds || []) {
    if (!k?.on || sameMpp(k.sizedFor, mpp)) continue;
    let done = false;
    try { done = k.size(mpp) !== false; } catch { done = false; }
    if (done && k.back) back.push(k.back);
  }
  return () => { for (const f of back) { try { f(); } catch { /* the live view rebuilds on its next zoom */ } } };
}
