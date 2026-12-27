// TASKS.csv #5853 — under a run's figures: the pane's own next step, then the built surface's look, its export and its row in Model; "More": what the pane keeps there
import { useState } from "react";
import { t as tr } from "../../../lib/i18n.js";
import { Download, Ellipsis, Layers3, Palette } from "../../../components/icons.js";
import { Squares } from "../../../components/tileParts.jsx";
import { SURFACE_ROW_EVENT } from "../../../lib/sidePanelTabs.js";
import { ExportMesh, said, surfaceActs } from "../ModelCardParts.jsx";

export default function ResultSquares({ surface, panel, first = null, more = null }) {
  const [open, setOpen] = useState(null), flip = (k) => () => setOpen((o) => (o === k ? null : k)), words = said();
  if (!surface || !panel) return null;
  return <>
    <Squares items={[first,
      { id: "style", Icon: Palette, label: tr("Style"), title: words.style, onClick: () => surfaceActs(panel).style(surface) },
      { id: "export", Icon: Download, label: tr("Export"), title: words.exportMesh, on: open === "export", onClick: flip("export") },
      { id: "model", Icon: Layers3, label: tr("Model"), title: tr("Properties"), onClick: () => { panel.setExpandedSurfaceId(surface.id); window.dispatchEvent(new CustomEvent(SURFACE_ROW_EVENT, { detail: surface.id })); } },
      more && { id: "more", Icon: Ellipsis, label: tr("More"), on: open === "more", onClick: flip("more") }]} />
    {open === "export" && <div className="tl-card"><ExportMesh s={surface} p={panel} bare /></div>}
    {more && <div className="tl-card" hidden={open !== "more"}>{more}</div>}
  </>;
}
