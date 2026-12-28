// TASKS.csv #2104 (review #2013, Woodjam) — the planned-hole form's collar list and the As-drilled list were selects of every collar in import
// order (545 entries on Woodjam) with no search: sorted by hole id (numbers in order: DH-2 before DH-10) and, over 20 collars, a filter box
// above. The chosen collar stays in the list while the filter hides the others.
import React, { useMemo, useState } from "react";
import { t as tr } from "../lib/i18n.js";

import { sortHoleIds, filterHoleIds } from "../lib/holeIdList.js";

import { PickBox } from "./tileParts.jsx"; // TASKS.csv #5946

// ids: the hole ids offered; value / onChange(id) as a select's; first: the empty option's text; label: its name over the box
export default function CollarPicker({ ids, value, onChange, first, label, ariaLabel, title }) {
  const [q, setQ] = useState("");
  const sorted = useMemo(() => sortHoleIds(ids || []), [ids]);
  const shown = useMemo(() => filterHoleIds(sorted, q, value), [sorted, q, value]);
  return (
    <div className="tl-holes" style={{ gap: 4 }}>
      <PickBox label={label} name={ariaLabel} title={title} value={value} onChange={onChange} options={[["", first], ...shown.map((id) => [id, id])]} />
      {sorted.length > 20 && <div className="tl-box"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Filter {n} holes…", { n: sorted.length })} aria-label={tr("Filter the hole list")} style={{ fontWeight: 400 }} /></div>}
      {q && shown.length <= (value ? 1 : 0) && <div className="tl-note">{tr("No hole id contains \"{q}\".", { q })}</div>}
    </div>
  );
}
