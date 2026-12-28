// TASKS.csv #3895 — an imported OMF point set, line set or surface in StrixViewer's "Boundaries and models" list: show / hide, its name, its
// colour and opacity right here (they were only in the Geophysics tab), zoom to, and remove. Moved out of ViewerModule.jsx (its size cap).
import React from "react";
import { MapPin, Waypoints, Triangle, Trash2, ZoomIn } from "../../components/icons.js";
import { ListRow } from "../../components/listParts.jsx";
import { RowPick, Squares } from "../../components/tileParts.jsx";
import { confirmDestructive } from "../../lib/confirmDestructive.js";
import { t as tr } from "../../lib/i18n.js";

const OPACITIES = [1, 0.75, 0.5, 0.25];

export default function OmfObjectRow({ o, update, remove, zoom, openRowMenu, open, onOpen }) {
  const shown = o.visible !== false, colour = o.color || "#5a9bd4", opacity = Number.isFinite(o.opacity) ? o.opacity : 1;
  const ask = async () => { if (await confirmDestructive(tr("Remove OMF object \"{name}\"?", { name: o.name }))) remove(o.id); };
  const Icon = o.kind === "points" ? MapPin : o.kind === "lines" ? Waypoints : Triangle;
  return (
    <ListRow id={`omf:${o.id}`} name={o.name} mark={<Icon size={15} style={{ color: colour, flexShrink: 0 }} />} open={open} onOpen={onOpen} eye={{ on: shown, onClick: () => update(o.id, { visible: !shown }) }}
      onMenu={(e) => openRowMenu(e, o.name, [{ label: shown ? "Hide" : "Show", onClick: () => update(o.id, { visible: !shown }) }, { label: tr("Zoom to"), onClick: zoom }, "-", { label: tr("Remove…"), onClick: ask }])}>
      <div className="bm-line"><span>{tr("Colour")}</span><input type="color" className="bm-colour" value={colour} onChange={(e) => update(o.id, { color: e.target.value })} aria-label={tr("Colour of {name}", { name: o.name })} /></div>
      {o.kind === "surface" && <label className="bm-line"><span>{tr("Opacity")}</span>
        <RowPick value={opacity} onChange={(e) => update(o.id, { opacity: Number(e.target.value) })} aria-label={tr("Opacity of {name}", { name: o.name })}>{OPACITIES.map((v) => <option key={v} value={v}>{`${Math.round(v * 100)} %`}</option>)}</RowPick></label>}
      <Squares items={[{ id: "zoom", Icon: ZoomIn, label: tr("Zoom"), title: tr("Zoom to"), onClick: zoom }, { id: "remove", Icon: Trash2, label: tr("Remove"), title: tr("Remove OMF object \"{name}\"", { name: o.name }), onClick: ask }]} />
    </ListRow>
  );
}
