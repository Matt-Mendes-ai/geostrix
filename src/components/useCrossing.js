// TASKS.csv #5518 — the ids of the solids in a pick list whose surfaces cross: their volume is not shown
import { useEffect, useState } from "react";
import { solidCrosses } from "../lib/solidCrossing.js";

export function useCrossing(solids) {
  const [ids, setIds] = useState(() => new Set());
  const key = solids.map((s) => `${s.id}:${s.indices.length}`).join();
  useEffect(() => {
    let live = true;
    Promise.all(solids.map(async (s) => ((await solidCrosses(s.positions, s.indices)) ? s.id : null))).then((r) => { if (live) setIds(new Set(r.filter(Boolean))); });
    return () => { live = false; };
  }, [key]);
  return ids;
}
