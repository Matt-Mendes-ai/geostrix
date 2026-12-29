// TASKS.csv #488 — the "Source CRS" of a file being imported, shown BY NAME and chosen with the same searchable
// picker as Cartography's project CRS (was a bare "EPSG" number box in each importer). Blank value = the
// importer's own default, spelled out in `defaultText` (e.g. "Same as project — NAD83(CSRS) / UTM zone 9N", or
// "From the file's own CRS tag"). Warns for NAD27 (approximate datum shift, #299) and for codes GeoStrix can't
// convert (#489: any approximate datum shift, via datumNote). value: "" | number | numeric string; onChange(code | "").
// TASKS.csv #2684 (#2275 / #2586) — mineGrid (opt-in): lib/mineGrid.js mineSourceOf(project). When given, the picker also offers 'Local mine
// grid (no CRS)', value "mine" (MINE_SOURCE): on a CRS project the file is read on the mine grid and brought in through its tie; on a project
// with no CRS its numbers are the project's own. A CRS project with no mine grid shows the answer disabled, saying where to set one up.
import React, { useState } from "react";
import CrsPicker from "./CrsPicker.jsx";
import { DownMark } from "./foldMarks.jsx";
import { crsName, datumNote } from "../lib/reproject.js";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { MINE_SOURCE, isMineSource, mineSourceOf } from "../lib/mineGrid.js"; // TASKS.csv #2684
import { onLocalGrid } from "../lib/projectTarget.js";

const linkBtn = { background: "none", border: "none", padding: 0, color: "var(--color-accent-dark)", cursor: "pointer", fontSize: "var(--font-size-sm)", fontFamily: "inherit", flexShrink: 0 };

export default function SourceCrsField({ value, onChange, defaultText, label = "Source CRS", title, line = false, near = false, mineGrid = null, tile = false /* #5948: a side panel's: a box that opens the picker */ }) {
  const [open, setOpen] = useState(false);
  const mine = !!mineGrid && isMineSource(value); // #2684
  const set = value !== "" && value != null && !mine;
  const name = set ? crsName(value) : null;
  const mineText = mine ? mineChoiceText(mineGrid) : null, nameText = set ? name || tr("Unrecognized CRS") : null, code = set && tr("· EPSG:{value}", { value });
  const reset = (look) => (set || mine) && <button data-btn-own="" type="button" {...look} onClick={() => { onChange(""); setOpen(false); }} title={tr("Back to the default")}>{tr("Reset")}</button>;
  const picker = (
    <div style={{ marginTop: 6 }}>
      {mineGrid && ( /* #2684 */
        <button data-btn-own="" type="button" style={{ ...linkBtn, display: "block", marginBottom: 6, ...(mineGrid.kind === "none" ? { color: "var(--color-text-faint)", cursor: "default" } : null) }}
          disabled={mineGrid.kind === "none"} aria-pressed={mine}
          title={mineGrid.kind === "none" ? tr("This project has no mine grid beside its CRS: set one up under Maps > Project CRS first.") : mineGrid.kind === "local" ? tr("The file's x / y are the project's own local-grid numbers: they are kept as they are.") : tr("The file's x / y are on the project's mine grid: they are brought into the project CRS through the grid's tie.")}
          onClick={() => { onChange(MINE_SOURCE); setOpen(false); }}>
          {mineGrid.name ? tr("Local mine grid \"{name}\" (no CRS)", { name: mineGrid.name }) : tr("Local mine grid (no CRS)")}
        </button>
      )}
      <CrsPicker value={set ? value : null} onChange={(c) => { onChange(c); setOpen(false); }} height={150} />
    </div>
  );
  const notes = <>
    {set && !name && (
      <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-danger-fg)", marginTop: 4, lineHeight: 1.4 }}>{tr("GeoStrix can't convert from EPSG:{value}, so the coordinates would be used as they are. Pick a CRS from the list.", { value })}</div>
    )}
    {set && datumNote(value) && (
      <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", marginTop: 4, lineHeight: 1.4 }}>
        ⚠ {datumNote(value)}
      </div>
    )}
  </>;
  if (tile) return (
    <div className="tl-field" title={title}>
      <span className="crs-top"><span>{tr(label)}</span>{reset({ className: "mp-link" })}</span>
      <button data-btn-own="" type="button" className="tl-box tl-pick crs-box" aria-label={`${tr(label)}: ${mine ? mineText : set ? nameText : defaultText}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span>{mine ? mineText : set ? <>{nameText} <small>{code}</small></> : defaultText}</span><DownMark /></button>
      {open && picker}
      {notes}
    </div>
  );
  return (
    <div style={{ marginBottom: 10 }} title={title}>
      <div style={{ display: "flex", flexWrap: set && !line ? "wrap" : "nowrap" /* in a narrow card the name takes a line of its own */, alignItems: "baseline", gap: "2px 6px", fontSize: "var(--font-size-sm)" }}>
        <span style={{ color: "var(--color-text-faint)", flexShrink: 0, marginInlineEnd: near ? -3 : undefined /* #5779: one sentence, so a word space */ }}>{line ? tr("CRS:") : tr(label)}</span>
        <span style={{ flex: line || near /* #5779: Change stands after the text */ ? "0 1 auto" : set ? "1 1 130px" : 1, minWidth: 0, color: set || mine ? "var(--color-text)" : "var(--color-text-secondary)", ...(set || mine || line ? null : { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }) }} title={set || mine ? undefined : defaultText /* #1301 — one line; the whole sentence on hover */}>
          {mine ? mineText : set ? <>{nameText} <span style={{ color: "var(--color-text-muted)" }}>{code}</span></> : defaultText}
        </span>
        {reset({ style: linkBtn })}
        {line && <span aria-hidden="true" style={{ color: "var(--color-text-muted)" }}>·</span>}
        <button data-btn-own="" type="button" style={linkBtn} onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? tr("Close") : line ? tr("change") : tr("Change")}</button>
      </div>
      {open && picker}
      {notes}
    </div>
  );
}

// TASKS.csv #6016 — with nothing chosen, on a local mine grid: the numbers are the grid's own, not in "the project CRS, not chosen yet". null in any other project
export const ownGridText = (project) => (onLocalGrid(project) ? mineChoiceText(mineSourceOf(project)) : null);
// TASKS.csv #2684 — the chosen answer, spelled out
function mineChoiceText(m) {
  if (m.kind === "local") return m.name ? tr("Local mine grid \"{name}\" (no CRS): the project's own numbers", { name: m.name }) : tr("Local mine grid (no CRS): the project's own numbers");
  if (m.kind === "tie") return m.name ? tr("Local mine grid \"{name}\" (no CRS), moved by its tie", { name: m.name }) : tr("Local mine grid (no CRS), moved by its tie");
  return tr("Local mine grid (no CRS): none set up, coordinates kept as they are");
}
