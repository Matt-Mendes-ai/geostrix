// TASKS.csv #5960 — which rows of an IP table go into the averages, by the contractor's own flag column (lib/ipFlag.js): all of them until the user chooses
import React from "react";
import { t as tr } from "../lib/i18n.js";
import { usedRows, flagRows } from "../lib/ipFlag.js";

export default function IpFlagRows({ flag, onChoose, disabled = false }) {
  const all = flag.values.map((_, i) => i), use = flag.use || all, head = flag.each ? tr("Rows used, by {column}", { column: flag.column }) /* #5975 */ : tr("Rows averaged, by {column}", { column: flag.column });
  return (
    <div role="group" aria-label={head} data-ip-flag="" className="cp-body">
      <b>{head}</b>
      {flag.values.map(([v, n], i) => { const on = use.includes(i); return (
        <label key={v} className="cp-tick"><input type="checkbox" checked={on} disabled={disabled || (on && use.length === 1)} onChange={() => onChoose(on ? use.filter((k) => k !== i) : [...use, i])} />
          <span>{v === "" ? tr("{column} blank: {n} rows", { column: flag.column, n: n.toLocaleString() }) : tr("{column} {value}: {n} rows", { column: flag.column, value: v, n: n.toLocaleString() })}</span></label>
      ); })}
      <div className="cp-note">{tr("Ask the contractor what {column} means, then untick the rejected rows.", { column: flag.column })}</div>
    </div>
  );
}

// the choice beside a result; each: #5975
export const flagText = (flag) => (flag.use
  ? tr(flag.each ? "{n} of {total} rows used. Left out: {list}." : "{n} of {total} rows averaged. Left out: {list}.", { n: usedRows(flag).toLocaleString(), total: flagRows(flag).toLocaleString(), list: flag.values.filter((_, i) => !flag.use.includes(i)).map(([v]) => (v === "" ? tr("{column} blank", { column: flag.column }) : `${flag.column} ${v}`)).join(", ") })
  : tr(flag.each ? "All {n} rows used, whatever their {column}." : "All {n} rows averaged, whatever their {column}.", { n: flagRows(flag).toLocaleString(), column: flag.column }));
