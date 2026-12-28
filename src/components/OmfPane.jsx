// TASKS.csv #5944 — the OMF panel of 3D Modelling, which Geophysics opens too: the two files it reads, then what came from them. Its volumes are in Block models.
import React, { useRef } from "react";
import { Box, Eye, EyeOff, Globe, Loader2, Package, Trash2 } from "./icons.js";
import { RowPick, Squares, UnitBox } from "./tileParts.jsx";
import { Head, ImportNote } from "./paneParts.jsx";
import { useBlockModelActions } from "./blockModelActions.js";
import { useStore } from "../lib/store.jsx";
import { askConfirm } from "../lib/confirmDialog.js";
import { acrossLabel } from "../lib/metreUnits.js";
import { t as tr } from "../lib/i18n.js";

const KINDS = { points: () => tr("points"), lines: () => tr("lines"), surface: () => tr("surface") }; // what an object is, in lib/omfImport.js's words

export default function OmfPane({ header, onClose }) {
  const { collars, omfObjects, updateOmfObject, removeOmfObject } = useStore();
  const a = useBlockModelActions(), { omfCrop, omfChoices, omfPick } = a, holes = collars.length > 0;
  const omfInput = useRef(null), geoh5Input = useRef(null); // geoh5: TASKS.csv #1993
  const take = (e) => { a.importOmf(e.target.files[0]); e.target.value = ""; };
  return (
    <>
      <Head header={header} title="Open Mining Format (.omf)" icon={Package} tone="data" onClose={onClose} />
      <div className="gs-steps cp" data-tiles="" data-step-pane="omf">
        <div className="tl-card">
          <Squares items={[
            { id: "omf", Icon: Box, label: "OMF", title: tr("An .omf project: its points, lines, surfaces and block models. OMF v1 only."), disabled: a.omfBusy, onClick: () => omfInput.current.click() },
            // TASKS.csv #1993 — Geoscience ANALYST: points, curves, surfaces, block models and 2D grids (read only); drillholes later
            { id: "geoh5", Icon: Globe, label: "ANALYST", title: tr("A Geoscience ANALYST workspace (.geoh5): its points, curves, surfaces, block models and 2D grids are read. Drillholes and other objects are listed as not read."), disabled: a.omfBusy, onClick: () => geoh5Input.current.click() },
          ]} />
          <input ref={omfInput} type="file" accept=".omf" style={{ display: "none" }} onChange={take} />
          <input ref={geoh5Input} type="file" accept=".geoh5" style={{ display: "none" }} onChange={take} />
          {/* TASKS.csv #1596 — keep the native cells where the holes are instead of coarsening the whole district */}
          <label className="tl-switch" title={tr("A block model over the cell budget is coarsened to fit. Cropping it to the drilled area first keeps its own cell size there.")}>
            <span>{tr("Crop block models to the drillholes")}</span><input type="checkbox" checked={omfCrop.on && holes} disabled={!holes} onChange={(e) => a.setOmfCrop((p) => ({ ...p, on: e.target.checked }))} /></label>
          {omfCrop.on && holes && <UnitBox label={acrossLabel(tr("Crop buffer around the drillholes (m)"))} min={0} step={100} value={omfCrop.buffer} onChange={(v) => a.setOmfCrop((p) => ({ ...p, buffer: v == null ? "" : String(v) }))} />}
        </div>
        {a.omfBusy && <div className="tl-card" role="status"><span className="cp-tick"><Loader2 size={14} className="spin" />{tr("Reading…")}</span></div>}
        {a.omfError && <ImportNote of={a.omfError} />}
        {omfChoices?.choices.map((c) => { // TASKS.csv #1970 — another attribute of a volume, as a block model of its own
          const others = c.attributes.filter((x) => x !== c.shown), pick = omfPick[c.volume] ?? others[0];
          return (
            <div key={c.volume} className="tl-card">
              <div className="bm-line"><span dir="auto">{c.volume}</span>
                <RowPick value={pick} onChange={(e) => a.setOmfPick((p) => ({ ...p, [c.volume]: e.target.value }))} aria-label={tr("Another attribute of \"{volume}\"", { volume: c.volume })} title={c.volume}>
                  {others.map((x) => <option key={x} value={x}>{x}</option>)}
                </RowPick></div>
              <button type="button" className="gs-btn gs-btn--block" onClick={() => a.importOmf(omfChoices.file, { attribute: pick, volume: c.volume, volumesOnly: true })} disabled={a.omfBusy}>{tr("Add as a block model")}</button>
            </div>
          );
        })}
        {omfObjects.length > 0 && <div className="tl-card">
          {omfObjects.map((o) => { const shown = o.visible !== false, eye = tr("Show or hide {name}", { name: o.name }); return (
            <div key={o.id} className="sp-row">
              <input type="color" className="bm-colour" aria-label={`${tr("Colour")}: ${o.name}`} title={tr("Colour")} value={/^#[0-9a-fA-F]{6}$/.test(o.color) ? o.color : "#5a9bd4"} onChange={(e) => updateOmfObject(o.id, { color: e.target.value })} />
              <span className="sp-row-name"><span className="sp-two" title={o.name}><span dir="auto">{o.name}</span><small>{KINDS[o.kind]?.() ?? o.kind}</small></span></span>
              <button type="button" data-btn-own="" className="sp-row-icon" aria-pressed={shown} aria-label={eye} title={eye} onClick={() => updateOmfObject(o.id, { visible: !shown })}>{shown ? <Eye size={15} /> : <EyeOff size={15} />}</button>
              <button type="button" data-btn-own="" className="sp-row-icon" aria-label={tr("Remove \"{name}\"", { name: o.name })} title={tr("Remove \"{name}\"", { name: o.name })} onClick={async () => { if (await askConfirm(tr("Remove \"{name}\"?", { name: o.name }))) removeOmfObject(o.id); }}><Trash2 size={14} /></button>
            </div>); })}
        </div>}
      </div>
    </>
  );
}
