// TASKS.csv #5251 — the fold trend on offer after a stack run found folded layers with a bedding girdle: { key, axis: { trend, plunge, n },
// axialDip, side }. Session only (never saved): the stack run sets it, the Strat. stack pane edits and adds it, the stereonet draws it.
// A tiny store rather than props, so it does not thread through ViewerModule.
import { useSyncExternalStore } from "react";

let offer = null;
const subs = new Set();
export const getFoldOffer = () => offer;
export function setFoldOffer(next) {
  const v = typeof next === "function" ? next(offer) : next;
  if (v === offer) return;
  offer = v;
  subs.forEach((f) => f());
}
// TASKS.csv #5252 — the offer after a run: from: { key, axis } (the stack's girdle axis, or null), solved: a GemPy solve that landed (false
// for a layer-cake, which clears it). The same axis keeps the dip and side the user set; anything else starts at a vertical axial plane.
export function nextFoldOffer(prev, from, solved) {
  const axis = solved ? from?.axis : null;
  if (!axis) return null;
  return prev?.key === from.key && prev.axis.trend === axis.trend && prev.axis.plunge === axis.plunge ? prev : { key: from.key, axis, axialDip: 90, side: 1 };
}
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const useFoldOffer = () => useSyncExternalStore(subscribe, getFoldOffer, getFoldOffer);
