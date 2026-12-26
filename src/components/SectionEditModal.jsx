// TASKS.csv #240 follow-up — user request: "edit a single section but also bulk edit a bunch of
// sections." Single- and bulk-edit share this exact same modal (bulk is just a selection with more
// than one id) — there's only one "what does this section actually show" implementation to keep
// correct, and it maps directly onto buildSectionPayload's `scope` param in ViewerModule.jsx.
// Always writes an EXPLICIT, complete scope object (never a partial patch) so the result is
// deterministic regardless of what the selected section(s) had before, rather than trying to compute
// some intersection/union of possibly-differing existing scopes across a bulk selection — the modal
// always starts from "everything included" (matching the pre-#240-scope default behavior) and the
// user unchecks what they don't want.
import React, { useState } from "react";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell (Escape and the focus trap, #238)
import { LAYER_META } from "../lib/layers.js";
import DialogHelpCard from "./DialogHelpCard.jsx";
import { Field } from "./toolParts.jsx";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
import { acrossLabel } from "../lib/metreUnits.js"; // TASKS.csv #5340

const SECTION_LAYER_KEYS = ["litho", "alt", "vein", "breccia", "weath", "formation", "structzone", "geotech", "recovery", "sg", "litho_gc", "alt_gc", "mnlgy", "magsusc", "structure"];

// TASKS.csv #5779 (group 3, as Matt approved) — one screen in place of the steps of #4073: the width, then every kind of content in one grid under one All / None. Only what the
// project has data for is listed (data: { layers, assays, customLayers, terrain }); a kind that is not listed keeps what each section had saved, included where nothing was.
// onSave gets one [section id, patch] per section, because that kept part can differ between them.
const EXTRA = [["assays", "Assays", "showAssays"], ["custom", "Custom CSV layers", "showCustomLayers"], ["terrain", "Terrain profile", "showTerrain"]];
const some = (v) => (Array.isArray(v) ? v.length > 0 : !!v);
export function sectionPatches(sections, ticked, listed, voxelModelIds, corridor) {
  const on = (key, saved) => (listed.includes(key) ? ticked.has(key) : saved);
  return sections.map((s) => [s.id, {
    scope: {
      layerKeys: SECTION_LAYER_KEYS.filter((k) => on(k, s.scope?.layerKeys == null || s.scope.layerKeys.includes(k))), voxelModelIds: [...voxelModelIds],
      ...Object.fromEntries(EXTRA.map(([key, , field]) => [field, on(key, s.scope?.[field] !== false)])),
    },
    ...(corridor !== undefined ? { corridor } : {}),
  }]);
}

export default function SectionEditModal({ sections, data, voxelModels, onSave, onClose }) {
  const one = sections.length === 1, models = voxelModels || [];
  const [listed] = useState(() => [...SECTION_LAYER_KEYS.filter((k) => some(data.layers?.[k])), ...EXTRA.map(([k]) => k).filter((k) => some(k === "assays" ? data.assays : k === "custom" ? data.customLayers : data.terrain))]);
  const [ticked, setTicked] = useState(() => new Set(listed));
  const [voxelModelIds, setVoxelModelIds] = useState(() => new Set(models.map((m) => m.id)));
  // Corridor: undefined means "don't change it" — only relevant when the user actually edits the
  // field; single-section edit shows the section's real current value as a starting point, bulk edit
  // starts blank (touching it applies the SAME width to every selected section, leaving it blank
  // leaves each section's own existing width untouched).
  const [corridor, setCorridor] = useState(one ? sections[0].corridor ?? "" : "");
  const flip = (set) => (key) => set((p) => { const n = new Set(p); n.has(key) ? n.delete(key) : n.add(key); return n; });
  const save = () => onSave(sectionPatches(sections, ticked, listed, voxelModelIds, corridor !== "" && !isNaN(Number(corridor)) ? Number(corridor) : undefined));

  const heading = one ? tr("Edit section: {name}", { name: sections[0].name || sections[0].id }) : tr("Edit {n} sections", { n: sections.length });
  const nameOf = (key) => tr(EXTRA.find(([k]) => k === key)?.[1] || LAYER_META[key]?.label || key);
  const group = (title, columns, items, set, setSet) => items.length > 0 && (
    <div role="group" aria-label={title} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>
        <span style={{ flex: 1 }}>{title}</span>
        <button type="button" className="gs-btn gs-btn--sm" onClick={() => setSet(new Set(items.map(([id]) => id)))}>{tr("All")}</button>
        <button type="button" className="gs-btn gs-btn--sm" onClick={() => setSet(new Set())}>{tr("None")}</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: "7px 12px" }}>
        {items.map(([id, name]) => (
          <label key={id} title={name} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-base)", color: "var(--color-text)", cursor: "pointer", minWidth: 0 }}>
            <input type="checkbox" checked={set.has(id)} onChange={() => flip(setSet)(id)} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
          </label>
        ))}
      </div>
    </div>
  );
  const steps = [{ key: "content", label: heading, primary: { label: tr("Save"), onClick: save }, render: () => (
    <div style={{ flex: "1 1 100%", minWidth: 0, display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
        {/* the width is kept to each side of the line, as "Buffer ±" on the section itself */}
        <Field label={acrossLabel(tr("Width across the line ± (m)"))}><NumberInput allowEmpty min={0} value={corridor === "" ? null : corridor} onChange={(v) => setCorridor(v == null ? "" : String(v))} placeholder={one ? "" : tr("(unchanged)")} style={inp} /></Field>
        {!one && <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", paddingBottom: 7 }}>{tr("Blank: each keeps its own.")}</span>}
      </div>
      {group(tr("Layers"), 3, listed.map((k) => [k, nameOf(k)]), ticked, setTicked)}
      {group(tr("Voxel / block models"), 2, models.map((m) => [m.id, m.name]), voxelModelIds, setVoxelModelIds)}
    </div>
  ) }];
  return <StepDialog title={heading} onClose={onClose} steps={steps} at={0} onAt={() => {}} inlineHint width="min(640px, 95vw)" help={<DialogHelpCard lines={[
    tr("Choose what {v} {v2} when reopened: by default a section shows everything visible in the 3D view, unrelated content included.", { v: one ? tr("this section") : tr("these sections"), v2: one ? tr("shows") : tr("show") }),
    tr("A layer with no data is not listed and keeps its saved choice."),
  ]} />} />;
}

const inp = { width: 130, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
