import { Field } from "../../../components/toolParts.jsx";
import { MetresNote } from "../../../components/MetresOnly.jsx";
import { t as tr } from "../../../lib/i18n.js";
import { metresBlock } from "../../../lib/metresBlock.js";
import { SurfaceFold, dipButtons, mapDipWords, note, problemOf, problemWord, r1, sourceWord, warn } from "../TraceFitBlock.jsx";
import { Chips, Pair, box } from "./paneParts.jsx";

// TASKS.csv #5779 (Matt: "Build as drawn") — a traced line's fit in the Vein / dyke and Faults (#5949) panes: the numbers as chips, Heights and Surface side by side
export default function TraceFitColumn({ id, name, fit: f, sel = {}, hasZ = false, setSel, onRemove, surfaceOnly = true /* false: the Faults pane, where a fault has no thickness */ }) {
  const pl = f.plane || {}, order = sel.order || 1, problem = problemOf(pl);
  return (
    <div data-trace-fit={id} style={{ ...note, display: "flex", flexDirection: "column", gap: 8 }}>
      {f.usedMapDip ? <div>{mapDipWords(f)}</div> : metresBlock() ? <MetresNote />
        : <Chips items={[[tr("Dip"), `${Math.round(f.dip)}° → ${Math.round(f.dipDir)}° ± ${Math.round(pl.dipErrorDeg ?? 0)}°`], [tr("Misfit"), `${r1(pl.rms ?? 0)} m`, tr("Contact misfit (RMS)")], [tr("Points"), f.points.toLocaleString(), sourceWord(f.source)]]} />}
      {problem && !metresBlock() && <div style={warn}>{problemWord(problem, f)}</div>}
      {pl.ok && (problem || sel.mapDip) && <div>{dipButtons(pl, problem, sel, setSel)}</div>}
      <Pair>
        {hasZ && <Field label={tr("Heights")}><select value={sel.heights || "auto"} onChange={(e) => setSel({ heights: e.target.value })} style={box} aria-label={tr("Heights of {name}", { name })}><option value="auto">{tr("The line's")}</option><option value="terrain">{tr("The terrain")}</option></select></Field>}
        <Field label={tr("Surface")}><select value={order} onChange={(e) => setSel({ order: Number(e.target.value) })} style={box} aria-label={tr("Surface of {name}", { name })}>
          <option value={1}>{tr("Plane")}</option><option value={2}>{tr("Order 2 surface")}</option><option value={3}>{tr("Order 3 surface")}</option></select></Field>
      </Pair>
      {(order > 1 || f.dropped > 0) && <SurfaceFold key={order > 1 ? "open" : "closed"} f={f} order={order} />}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}><span>{surfaceOnly && tr("A surface only, no thickness.")}</span><button type="button" className="gs-btn gs-btn--sm" style={{ whiteSpace: "nowrap" }} onClick={onRemove}>{tr("Remove line")}</button></div>
    </div>
  );
}
