// TASKS.csv #5600 — the Inversion pane names a magnetic survey's stations that read far off their neighbours, before the run, with a
// choice to leave them out (off until ticked: #564, no data dropped unasked). The check runs in the survey-checks worker.
import React, { useEffect, useMemo, useState } from "react";
import { surveyChecksKey, farOffFor } from "../lib/surveyChecksClient.js";
import { useKeptBy } from "../lib/keptState.js";
import { t as tr } from "../lib/i18n.js";

const NAMED = 5;

// survey: what names it, its readings (#6040); rows: its stations (method "mag" only) -> { rows (without the ones left out), left, pending, note }
export function useFarOffStations(keptScope, survey, rows, method) {
  const [leaveOut, setLeaveOut] = useKeptBy(keptScope, "inversion.leaveOutFarOff", survey, false); // #6047: the survey's own
  const on = method === "mag" && rows.length > 0;
  const key = useMemo(() => (on ? surveyChecksKey(survey, rows) : ""), [on, survey, rows]);
  const [found, setFound] = useState({ key: "", list: [] });
  useEffect(() => {
    let alive = true;
    if (key) farOffFor(key, rows).then((list) => { if (alive) setFound({ key, list }); }, () => { if (alive) setFound({ key, list: [] }); });
    return () => { alive = false; };
  }, [key]); // the key names the rows
  const list = key && found.key === key ? found.list : [];
  const leave = !!list.length && leaveOut;
  const kept = useMemo(() => { if (!leave) return rows; const out = new Set(list.map((f) => f.i)); return rows.filter((_, i) => !out.has(i)); }, [leave, list, rows]);
  const note = list.length ? (
    <div style={{ fontSize: "var(--font-size-xs)", lineHeight: 1.45, marginTop: 6 }}>
      <div role="status" style={{ color: "var(--color-warn-text)" }}>
        {list.length === 1 ? tr("1 station far off its neighbours:") : tr("{n} stations far off their neighbours:", { n: list.length.toLocaleString() })}
        {list.slice(0, NAMED).map(({ i, off }) => <div key={i}>{tr("E {e}, N {n} ({d} nT)", { e: Math.round(rows[i].x).toLocaleString(), n: Math.round(rows[i].y).toLocaleString(), d: (off > 0 ? "+" : "") + Math.round(off).toLocaleString() })}</div>)}
        {list.length > NAMED && <div>{tr("and {n} more", { n: (list.length - NAMED).toLocaleString() })}</div>}
      </div>
      <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3, color: "var(--color-text-secondary)" }}>
        <input type="checkbox" checked={leave} onChange={(e) => setLeaveOut(e.target.checked)} />{tr("Leave out of this run")}
      </label>
    </div>
  ) : null;
  return { rows: kept, left: leave ? list.length : 0, pending: !!key && found.key !== key, note };
}
