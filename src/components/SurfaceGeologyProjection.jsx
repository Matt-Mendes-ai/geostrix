// TASKS.csv #318 — "use [surface mapping data] to project surface geology underground" (Matt).
//
// 3D Modelling sidebar section with two ways to take a mapped contact below the ground:
//   1. Dip projection — sweep the draped contact trace down-dip to a chosen depth as a surface, the dip
//      at each point along the trace taken from the nearest outcrop measurements of chosen types (or a
//      typed dip/dip direction where there are none). No sidecar needed; works before any drilling.
//   2. Implicit-model constraint — hand the same draped trace (as interface points) and the nearby
//      outcrop measurements (as orientations) to the existing GemPy "Top of unit" run alongside the
//      drillhole contacts. ViewerModule's gatherLithoSurfaceSpec does the feeding; this component only
//      owns the choice of layer/contact/measurement types, passed up as `mapConstraint`.
//
// Which mapped contact corresponds to which drillhole surface is the geologist's call (a map unit's
// polygon boundary is both its top and its base), so the user picks one unit PAIR explicitly — nothing is
// matched by name.
import React, { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine } from "./icons.js";
import { extractMapContacts, STRUCTURE_CLASS_LABELS } from "../lib/mapLayers.js";
import { mapTooLargeText } from "../lib/mapTooLarge.js"; // TASKS.csv #5924
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read

const DEFAULT_CLASSES = ["bedding", "foliation", "contact", "cleavage"];

export default function SurfaceGeologyProjection({ mapLayers, surfaceStructures, terrain, onProject, mapConstraint, setMapConstraint, busy }) {
  const polygonLayers = mapLayers.filter((l) => l.geomType === "polygon" && l.styleField);
  const [layerId, setLayerId] = useState("");
  const [contactKey, setContactKey] = useState("");
  const [classes, setClasses] = useState(DEFAULT_CLASSES);
  const [radius, setRadius] = useState(500);
  const [depth, setDepth] = useState(300);
  const [manualDip, setManualDip] = useState(60);
  const [manualDipDir, setManualDipDir] = useState(90);
  const [tolerance, setTolerance] = useState(2);

  const layer = polygonLayers.find((l) => l.id === layerId) || polygonLayers[0] || null;
  // Contacts depend on geometry + colour-by field only, not on colours or visibility — keyed so a
  // legend colour edit doesn't re-run the extraction (~0.1 s on a 100-polygon map).
  const contactsResult = useMemo(() => {
    if (!layer) return null;
    return extractMapContacts(layer, layer.styleField, { tolerance, spacing: 5 });
  }, [layer?.id, layer?.features, layer?.styleField, tolerance]);
  const contacts = contactsResult?.contacts || [];
  const tooLarge = contactsResult?.tooLarge || null; // TASKS.csv #5886 — the search was not started
  const contact = contacts.find((c) => c.key === contactKey) || contacts[0] || null;
  const labelFor = (v) => layer?.categories?.find((c) => c.value === v)?.label || (v == null ? "(no value)" : v);

  const allRows = surfaceStructures.flatMap((s) => s.rows || []);
  const classCounts = {};
  allRows.forEach((r) => { classCounts[r.cls] = (classCounts[r.cls] || 0) + 1; });
  const chosenRows = allRows.filter((r) => classes.includes(r.cls));

  const settings = () => ({
    layerId: layer?.id, contactKey: contact?.key, units: contact?.units, classes, radius: Number(radius) || 500,
    depth: Number(depth) || 300, manualDip: Number(manualDip), manualDipDir: Number(manualDipDir), tolerance: Number(tolerance) || 2,
  });
  const constraintOn = !!mapConstraint && mapConstraint.layerId === layer?.id && mapConstraint.contactKey === contact?.key;
  const held = !!tooLarge && !!mapConstraint && mapConstraint.layerId === layer?.id; // #5886 — still set, as it was before the refused tolerance: it can be taken off
  // While this contact is the active implicit-model constraint, keep it in step with the controls — a
  // ticked box that silently kept the measurement types/radius from when it was ticked would be a trap.
  useEffect(() => {
    if (constraintOn) setMapConstraint(settings());
  }, [constraintOn, classes, radius, tolerance, manualDip, manualDipDir]);

  const small = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 };
  const sel = { width: "100%", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "5px 7px", color: "var(--color-text)", fontSize: "var(--font-size-sm)", marginBottom: 6 };
  const num = { width: 64, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4, padding: "3px 5px", color: "var(--color-text)", fontSize: "var(--font-size-sm)" };
  const row = { display: "flex", alignItems: "center", gap: 6, marginBottom: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" };

  return (
    <>
      {!polygonLayers.length ? (
        <div style={{ ...small, marginBottom: 10 }}>{tr("Import a polygon geology map: Geological Mapping > Geology map.")}</div>
      ) : (
        <>
          <select value={layer?.id || ""} onChange={(e) => { setLayerId(e.target.value); setContactKey(""); }} style={sel}>
            {polygonLayers.map((l) => <option key={l.id} value={l.id}>{tr("{name} (by {styleField})", { name: l.name, styleField: l.styleField })}</option>)}
          </select>
          <select value={contact?.key || ""} onChange={(e) => setContactKey(e.target.value)} style={sel} disabled={!contacts.length}>
            {!contacts.length && <option value="">{tooLarge ? "–" : tr("No contacts found between different units")}</option>}
            {contacts.map((c) => (
              <option key={c.key} value={c.key}>{labelFor(c.units[0])} | {labelFor(c.units[1])} — {c.lengthM >= 1000 ? `${(c.lengthM / 1000).toFixed(1)} km` : `${Math.round(c.lengthM)} m`}</option>
            ))}
          </select>
          <div style={row} title={tr("How close two units' boundaries must be to count as touching.")}>{tr("Snap tolerance")}{" "}<NumberInput min={0.1} step={0.5} value={tolerance} onChange={setTolerance /* #5886 — the number: as text it was joined to a coordinate, and the window ran out of memory */} style={num} /> m
          </div>
          {tooLarge && <div role="status" style={{ ...small, color: "var(--color-warn-text)", marginBottom: 6 }}>{tooLarge === "map" ? mapTooLargeText() : tr("Tolerance too large for this map.")}</div>}

          <div style={{ ...small, marginBottom: 4 }}>{tr("Dip from outcrop measurements of type:")}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 6 }}>
            {Object.keys(STRUCTURE_CLASS_LABELS).filter((k) => classCounts[k]).map((k) => {
              const on = classes.includes(k);
              return (
                <span role="button" tabIndex={0} onKeyDown={activateOnKey} key={k} onClick={() => setClasses((p) => (on ? p.filter((x) => x !== k) : [...p, k]))}
                  style={{ fontSize: "var(--font-size-sm)", padding: "2px 7px", borderRadius: 10, cursor: "pointer", userSelect: "none", background: on ? "var(--color-success-bg)" : "var(--color-bg)", color: on ? "var(--color-success-text)" : "var(--color-text-secondary)", border: `1px solid ${on ? "var(--color-success-border)" : "var(--color-border)"}` }}>
                  {tr(STRUCTURE_CLASS_LABELS[k]) /* #1448 */} {classCounts[k]}
                </span>
              );
            })}
            {!allRows.length && <span style={small}>{tr("No outcrop measurements: the typed dip is used.")}</span>}
          </div>
          <div style={row}>{tr("Search radius")}{" "}<NumberInput min={10} step={50} value={radius} onChange={setRadius} style={num} /> m
          </div>
          <div style={row} title={tr("Used wherever no chosen measurement lies within the search radius")}>{tr("Otherwise dip")}{" "}<NumberInput min={10} max={90} value={manualDip} onChange={setManualDip} style={{ ...num, width: 46 }} />{tr("° toward")}{" "}<NumberInput min={0} max={359} value={manualDipDir} onChange={setManualDipDir} style={{ ...num, width: 52 }} />°
          </div>
          <div style={row}>{tr("Depth below surface")}{" "}<NumberInput min={10} step={50} value={depth} onChange={setDepth} style={num} /> m
          </div>
          <button
            onClick={() => onProject(settings(), contact, layer, chosenRows)}
            disabled={!contact || !terrain || busy}
            className="gs-btn gs-btn--block" style={{ marginBottom: 6, opacity: contact && terrain && !busy ? 1 : 0.5, cursor: contact && terrain && !busy ? "pointer" : "default" }}
            title={terrain ? tr("Build a surface by sweeping this contact down-dip") : tr("Needs a terrain surface to drape the contact trace on (Maps → Terrain)")}
          ><ArrowDownToLine size={14} />{" "}{tr("Project contact to depth")}</button>
          <label style={{ ...row, cursor: (contact && terrain) || held ? "pointer" : "default", opacity: (contact && terrain) || held ? 1 : 0.5 }}
            title={tr("Adds this contact and the chosen nearby measurements to the next Implicit surface run (one unit)")}>
            <input type="checkbox" checked={constraintOn || held} disabled={(!contact || !terrain) && !held}
              onChange={(e) => setMapConstraint(e.target.checked ? settings() : null)} />{tr("Use this contact in the next implicit model run")}</label>
          {mapConstraint && !constraintOn && !held && (
            <div style={{ ...small, marginBottom: 6 }}>{tr("A different mapped contact ({v}) is currently set for the implicit model.", { v: mapConstraint.units?.map(labelFor).join(" | ") })}</div>
          )}
          {!terrain && <div style={{ ...small, marginBottom: 8 }}>{tr("Load a terrain first.")}</div>}
        </>
      )}
    </>
  );
}
