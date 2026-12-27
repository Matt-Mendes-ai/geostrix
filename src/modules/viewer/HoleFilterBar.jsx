// TASKS.csv #1316 — Matt: "a filter on the hole list so I can uncheck or check them quickly". The filter box could only narrow the list: 398 holes meant 398 clicks.
import { t as tr } from "../../lib/i18n.js";
import { holesForFilter, collarAttrChoices, visibilityPatch } from "../../lib/holeFilter.js"; import { pickTerm } from "../../lib/holePick.js"; // collars / attrs: #1504; collar-field text: #1703
import { useMemo } from "react";
import { Highlighter } from "../../components/icons.js"; // TASKS.csv #4319
import { useStore } from "../../lib/store.jsx"; // TASKS.csv #3742
import { collarTwinGroups, mergeCollarTwins, twinGroupText } from "../../lib/attrTwins.js"; // TASKS.csv #3742
import { LAYER_META } from "../../lib/layers.js"; // TASKS.csv #3690
import { holeFieldPicks, holesWithoutField, noValuePick } from "../../lib/viewer/holeFieldPicks.js"; // TASKS.csv #3074


export default function HoleFilterBar({ collars, filter, setFilter, visibleHoles, setVisibleHoles, colourBy = "", setColourBy = null, holeSets = null, onApplied = null, onHighlight = null }) { // colourBy: #1504; holeSets: #3554; onHighlight: #4319
  const ids = [...new Set(collars.map((c) => c.hole_id))]; // #5800: one entered twice is one hole, here and in the listed ones
  const none = holesWithoutField(collars, filter), found = none ? { holes: none, byField: false } : holesForFilter(collars, filter, { holeSets }); // #1504; none: #3074 — "drill_type=RC" picks by a collar field; #1703 — or text in one
  const shown = [...new Set(found.holes.map((c) => c.hole_id))];
  const choices = useMemo(() => collarAttrChoices(collars), [collars]);
  const picks = useMemo(() => holeFieldPicks(collars, choices), [collars, choices]); // #3074 — one field per split, with its (no value)
  const { setCollars } = useStore();
  const twins = useMemo(() => collarTwinGroups(collars), [collars]); // TASKS.csv #3742 — values that are one value spelled two ways (D Zone / D zone)
  const ticked = ids.filter((id) => visibleHoles[id] !== false).length;
  const apply = (mode) => { setVisibleHoles((p) => visibilityPatch(p, ids, shown, mode)); onApplied?.(mode); }; // onApplied: #3695 — the view follows 'Only these' / 'Uncheck'
  const termOf = (ch, v) => pickTerm(ch.key, v, ch.values); // the key too (#2488); a value with a twin exact (#5386)
  // TASKS.csv #3356 — terms on one field join by OR, across fields by AND (#3278): with a field pick in the box, a second menu adds one to it
  const terms = filter.trim().split(/\s+/).filter(Boolean), adding = terms.some((t) => /^[^=]+=./.test(t)) && !holesWithoutField(collars, filter);
  const fieldOptions = (more) => picks.map((ch) => <optgroup key={ch.key} label={ch.also.length ? tr("{field} (also {others})", { field: ch.key, others: ch.also.join(", ") }) : ch.key}>{ch.values.map((v) => <option key={v} value={termOf(ch, v)} disabled={more && terms.includes(termOf(ch, v))}>{`${ch.key} = ${v}`}</option>)}{!more && ch.missing > 0 && <option value={noValuePick(ch.key)}>{tr("{field} = (no value): {n} hole(s)", { field: ch.key, n: ch.missing })}</option>}</optgroup>);
  const selStyle = { width: "100%", boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4, padding: "3px 6px", fontSize: "var(--font-size-sm)", color: "var(--color-text)", marginBottom: 4 };
  return (
    <div style={{ marginBottom: 6 }}>
      <input placeholder={ids.length >= 2 ? tr("Filter holes… ({examples})", { examples: `${ids[0]}, ${ids[1]}` }) /* #2941 — this project's own ids */ : tr("Filter holes…")} aria-label={tr("Filter holes")} value={filter} onChange={(e) => setFilter(e.target.value)}
        style={{ width: "100%", boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4, padding: "4px 6px", fontSize: "var(--font-size-sm)", color: "var(--color-text)", marginBottom: 4 }} />
      {choices.length > 0 && ( /* TASKS.csv #1504 — pick holes by a field of the collar file (year, drill type, prospect...) */
        <select value="" aria-label={tr("Filter holes by a collar field")} onChange={(e) => { if (e.target.value) setFilter(e.target.value); }} style={selStyle}>
          <option value="">{tr("By a collar field…")}</option>
          {fieldOptions(false)}
        </select>
      )}
      {choices.length > 0 && adding && ( /* #3356 */
        <select value="" aria-label={tr("Add a collar field pick to the filter")} title={tr("Values of one field: holes with either. Different fields: holes with both.")} onChange={(e) => { if (e.target.value) setFilter(`${filter.trim()} ${e.target.value}`); }} style={selStyle}>
          <option value="">{tr("+ Add another…")}</option>
          {fieldOptions(true)}
        </select>
      )}
      {holeSets && Object.keys(holeSets).length > 0 && ( /* TASKS.csv #3554 — holes with / without data: the typed 'has:assays' / 'no:assays' as picks */
        <select value="" aria-label={tr("Filter holes by what they have")} onChange={(e) => { if (e.target.value) setFilter(e.target.value); }} style={selStyle}>
          <option value="">{tr("By what holes have…")}</option>
          {Object.keys(holeSets).flatMap((k) => { const what = tr(k === "assays" ? k : LAYER_META[k.replace(/ /g, "_")]?.label || k); /* #3690 — the layer's own name (Specific gravity), not its key (sg) */ return [<option key={`has:${k}`} value={`has:${k.replace(/\s+/g, "_")}`}>{tr("Holes with {what}", { what })}</option>, <option key={`no:${k}`} value={`no:${k.replace(/\s+/g, "_")}`}>{tr("Holes with no {what}", { what })}</option>]; })}
        </select>
      )}
      {choices.length > 0 && setColourBy && ( /* TASKS.csv #1504 — colour the collars and traces by a collar field; the legend lists the values */
        <select value={colourBy} aria-label={tr("Colour holes by a collar field")} onChange={(e) => setColourBy(e.target.value)}
          style={{ width: "100%", boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4, padding: "3px 6px", fontSize: "var(--font-size-sm)", color: "var(--color-text)", marginBottom: 4 }}>
          <option value="">{tr("Colour holes: one colour")}</option>
          {picks.map((p) => { const key = p.also.includes("hole type") ? "hole type" : p.key; /* TASKS.csv #3538 — one entry per split (hole_type and 'hole type' split the holes alike); the app's own normalized field wins */ return <option key={key} value={key}>{tr("Colour holes by {field}", { field: key })}</option>; })}
        </select>
      )}
      {twins.length > 0 && setCollars && ( /* TASKS.csv #3742 — the import notice named them (#3733); here one click makes each group one value, in the filter, the colours and Grade statistics */
        <div role="status" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", marginBottom: 4, lineHeight: 1.4 }}>
          {tr("These collar values look like one value spelled two ways: {list}.", { list: twins.slice(0, 3).map((g) => `${g.col}: ${twinGroupText(g)}`).join("; ") + (twins.length > 3 ? "; …" : "") })}{" "}
          <button className="gs-btn gs-btn--sm" style={{ flex: "none" }} type="button" onClick={() => setCollars((p) => mergeCollarTwins(p).collars)} title={tr("Rewrites the less common spelling of each group to the commoner one, on every collar. Undo brings them back.")}>{tr("Make them one")}</button>
        </div>
      )}
      <div style={{ display: "flex", gap: 4 }}>
        <button className="gs-btn gs-btn--sm" style={{ flex: 1, minWidth: 0 }} type="button" onClick={() => apply("show")} title={tr("Show every hole listed below")}>{tr("Check {n}", { n: shown.length })}</button>
        <button className="gs-btn gs-btn--sm" style={{ flex: 1, minWidth: 0 }} type="button" onClick={() => apply("hide")} title={tr("Hide every hole listed below")}>{tr("Uncheck {n}", { n: shown.length })}</button>
        <button className="gs-btn gs-btn--sm" style={{ flex: 1, minWidth: 0 }} type="button" onClick={() => apply("only")} title={tr("Show the holes listed below and hide all the others")}>{tr("Only these")}</button>
        {onHighlight && filter.trim() && shown.length > 0 && ( /* TASKS.csv #4319 — highlight the holes listed */
          <button className="gs-btn gs-btn--sm" style={{ flex: "none" }} type="button" onClick={() => onHighlight(shown)} title={tr("Highlight {n}", { n: shown.length })}><Highlighter size={12} /></button>
        )}
      </div>
      <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 3 }}>{tr("{ticked} of {total} checked", { ticked, total: ids.length })}</div>
      {!shown.length && filter.trim() && ( /* TASKS.csv #3554 — nothing listed: say what the box reads (it said nothing for 'year>=2017') */
        <div role="status" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", marginTop: 2, lineHeight: 1.4 }}>{found.hint?.kind === "set" ? tr("No data called {name}: use has:assays, no:assays or a layer name.", { name: found.hint.names.join(", ") }) : tr("No hole matches. Try part of an id, field=value, year>=2017, year=2017..2023 or has:assays.")}</div>
      )}
      {found.byField && <div role="status" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 2 }}>{tr("No hole id has this text: {n} hole(s) with it in a collar field.", { n: shown.length })}</div>}{/* #1703 */}
    </div>
  );
}
