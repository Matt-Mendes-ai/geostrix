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
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const useFoldOffer = () => useSyncExternalStore(subscribe, getFoldOffer, getFoldOffer);
