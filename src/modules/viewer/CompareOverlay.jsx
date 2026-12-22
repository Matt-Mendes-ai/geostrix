// TASKS.csv #5302b — Compare in the 3D view, mounted by InterpretationSync while Compare is open (compareState.js): the two names as dropdowns over
// the two halves and a Difference toggle (the pane's Compare closes it); no other text in the view (the volume table is in the Strat. stack pane, CompareTable.jsx).
// It works out the comparison (lib/interpretationCompare.js) from the two solved blocks, draws the two sides (compareView.js), and in Difference
// one view of the cells where they differ, in one colour, the two units on hover. Never runs a model.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useStore } from "../../lib/store.jsx";
import { t as tr } from "../../lib/i18n.js";
import { smallSel } from "../../lib/sidebarStyles.js";
import { viewCentre } from "../../lib/viewCentreShare.js";
import { terrainGroundAt } from "../../lib/viewer/geomath.js";
import { interpretationsFromFile, unitBlockOf, sideVisibility } from "../../lib/interpretations.js";
import { compareBlocks, differCells, NONE } from "../../lib/interpretationCompare.js";
import { makeSplit, setPicking, differenceMesh, disposeMesh, cellUnder } from "./compareView.js";
import { useCompare, setCompare } from "./compareState.js";

const box = { position: "absolute", top: 8, zIndex: 4, display: "flex", alignItems: "center", gap: 6 };

// surfaces: the view's model surfaces (implicitSurfaces)
export default function CompareOverlay({ surfaces }) {
  const { interpretations: raw, voxelModels, terrain } = useStore();
  const I = useMemo(() => interpretationsFromFile(raw), [raw]);
  const cmp = useCompare(), refs = viewCentre.refs;
  const recA = I?.list.find((r) => r.id === cmp.a), recB = I?.list.find((r) => r.id === cmp.b);
  const [tip, setTip] = useState(null);
  const meshRef = useRef(null);
  useEffect(() => { if (I && (!recA || !recB)) setCompare({ on: false, diff: false }); }, [I, recA, recB]); // one of the two deleted (or undone away)
  const wake = () => { if (refs?.lastActivityRef) refs.lastActivityRef.current = Date.now(); };

  // the two blocks on one grid (the terrain's ground cuts it)
  useEffect(() => {
    const a = unitBlockOf(recA), b = unitBlockOf(recB);
    const result = a && b ? compareBlocks(a, b, { groundAt: terrain ? (x, y) => terrainGroundAt(terrain, x, y) : null }) : null;
    setCompare({ result, I });
  }, [recA?.block, recB?.block, terrain]);
  useEffect(() => { setCompare({ I }); }, [I]);

  // what each side shows (or, with Difference, none of either's own outputs)
  useEffect(() => {
    if (!I || !refs) return undefined;
    const live = { surfaces, voxels: voxelModels };
    const va = sideVisibility(I, cmp.a, live), vb = sideVisibility(I, cmp.b, live);
    const sides = cmp.diff ? [new Map([...va.keys(), ...vb.keys()].map((id) => [id, false]))] : [va, vb];
    viewCentre.split = makeSplit(refs, sides);
    setPicking(refs, sides); // the pointer meets what its half draws
    wake();
    return () => { viewCentre.split = null; setPicking(null); wake(); };
  }, [I, cmp.a, cmp.b, cmp.diff, surfaces, voxelModels]);

  // Difference: the cells that differ, one colour; their units on hover
  useEffect(() => {
    const root = refs?.sceneRef.current?.getObjectByName("root") || refs?.sceneRef.current;
    if (!cmp.diff || !cmp.result || !root) return undefined;
    const mesh = differenceMesh(differCells(cmp.result), refs.originRef.current);
    root.add(mesh); meshRef.current = mesh; wake();
    const dom = refs.rendererRef.current?.domElement;
    const move = (e) => { const c = cellUnder(refs, mesh, e); setTip(c ? { x: e.offsetX, y: e.offsetY, ...c } : null); };
    dom?.addEventListener("pointermove", move);
    return () => { dom?.removeEventListener("pointermove", move); disposeMesh(mesh); meshRef.current = null; setTip(null); wake(); };
  }, [cmp.diff, cmp.result]);

  const host = refs?.mountRef.current?.parentElement;
  if (!host || !I) return null;
  const pick = (side, value) => setCompare((s) => ({ ...s, [side]: value, ...(s[side === "a" ? "b" : "a"] === value ? { [side === "a" ? "b" : "a"]: s[side] } : {}) }));
  const sel = (side) => (
    <select aria-label={side === "a" ? tr("Interpretation A") : tr("Interpretation B")} value={cmp[side] || ""} onChange={(e) => pick(side, e.target.value)} style={smallSel}>
      {I.list.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
    </select>
  );
  const unit = (u) => (u === NONE ? "—" : u);
  return createPortal(<>
    <div style={{ ...box, right: "calc(50% + 8px)" }}>{/* against the divider: the figure's title and legend sit at the far left */}
      {sel("a")}
      <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-sm)", background: "var(--color-bg)", padding: "2px 6px", borderRadius: 4 }}>
        <input type="checkbox" checked={cmp.diff} disabled={!cmp.result} onChange={(e) => setCompare({ diff: e.target.checked })} />{tr("Difference")}
      </label>
    </div>
    <div style={{ ...box, left: "calc(50% + 8px)" }}>{sel("b")}</div>
    {!cmp.diff && <div aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, left: "50%", width: 1, background: "var(--color-border)", zIndex: 3, pointerEvents: "none" }} />}
    {tip && <div style={{ position: "absolute", left: tip.x + 12, top: tip.y + 12, zIndex: 5, pointerEvents: "none", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4, padding: "2px 6px", fontSize: "var(--font-size-sm)" }}>
      {`${recA?.name}: ${unit(tip.a)}`}<br />{`${recB?.name}: ${unit(tip.b)}`}
    </div>}
  </>, host);
}
