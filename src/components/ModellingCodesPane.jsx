// TASKS.csv #599 — the Modelling codes pane (3D Modelling tab). The code list (colour, role, pile order),
import { roleIsAssumed, coverTopShare, roleMeaningText } from "../lib/layers.js"; // TASKS.csv #2537; coverTopShare: #3147; roleMeaningText: #3778
import { iconAction, activateOnKey } from "../lib/a11y.js"; // TASKS.csv #687
// optional auto-numbering of alternating flows, and the interval picked in the 3D view: its code can be
// changed, or it can be connected to an interval in another hole (both get the same code; a tie line is
// drawn). The picking itself lives in ViewerModule (the 3D scene); this pane only edits `modellingCodes`.
// Logic is in lib/modellingCodes.js (tested); nothing here decides a contact.
import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { gradeUnitLabel } from "../lib/geochem.js"; // TASKS.csv #2634
import { matchSheets } from "../lib/sheetCorrelation.js"; // TASKS.csv #2625 / #2635
import { ChevronDown, ChevronUp, Crosshair, Waypoints, X, RotateCcw, Layers3, Shapes, Square } from "./icons.js";
import { ListOrdered } from "lucide-react"; // its own chunk, not at startup (vite.config.js)
import { CODE_ROLES, codesInUse, autoNumber, inheritNumberedRoles, effectiveCode, rowKey, codedRuns, codeOverrides, deleteCodes, setLeftOut } from "../lib/modellingCodes.js";
import { pickClick } from "../lib/viewer/customLayerBulk.js"; // TASKS.csv #4023 — Ctrl / Shift + click picks rows, as the Custom layers do (#4007)
import { confirmDestructive } from "../lib/confirmDestructive.js";
import { orderFromHoles } from "../lib/pileTops.js"; // TASKS.csv #2926
import { colorForLithology, LAYER_META } from "../lib/layers.js";
import { findOnTrace } from "../lib/viewer/modelHelpers.js";
import { intervalsInBox } from "../lib/viewer/intervalsInBox.js"; // TASKS.csv #3998 — every drawn member, batches included
import { combineSelection, holesOf, rowsBetween, codeRowsAs, holesWithRepeats, rowsOfCode, replaceCodeWith, uncodeRows, holeCounts } from "../lib/intervalBox.js"; // TASKS.csv #1333, #1337
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { PickBox, Squares, UnitBox } from "./tileParts.jsx"; // TASKS.csv #5779 group 17
import { MoreMenu } from "./toolParts.jsx";
import { RightMark } from "./foldMarks.jsx";
import AdvancedFold from "./AdvancedFold.jsx";
import { amberBox, Chips, Head, menuItem, muted, num, Pair, Tick } from "../modules/viewer/panes/paneParts.jsx";
import { askConfirm } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import StepPane from "./StepPane.jsx"; // TASKS.csv #4070
import MoreFold from "./MoreFold.jsx";
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340
import { useProjectDraft } from "../lib/leaveGuard.js"; // TASKS.csv #5436
import ReachLimit from "../modules/viewer/ReachLimit.jsx";

// "Pick [interval]": what a short word means, for its translators; the brackets are not shown
const sense = (s) => s.replace(/\s*\[[^\]]*\]$/, "");
const foldHead = (label) => <><RightMark /><span>{label}</span></>;

const ROLE_HELP = {
  stratigraphic: "a layer in the pile: its top is a contact where it sits below a younger layer",
  intrusion: "intrudes the pile: what sits directly below it is not given a top there",
  "cross-cutting": "fault / dyke / breccia: kept out of the stratigraphic stack",
  overburden: "casing / overburden: the rock below it is not given a top there",
  ignore: "not modelled; the rock below it is not given a top there",
};

// TASKS.csv #2722 — sheet n's colour in the preview: ten distinct hues in turn, so neighbouring sheets never share one
const SHEET_COLOURS = ["#e6194b", "#3cb44b", "#4363d8", "#f58231", "#911eb4", "#42d4f4", "#f032e6", "#9a6324", "#808000", "#000075"];
export const sheetColour = (n) => SHEET_COLOURS[(Math.max(1, n) - 1) % SHEET_COLOURS.length];

// colorOf(row) -> a colour per row (TASKS.csv #2722: the previewed sheets, each in its own); none = the selection's yellow
function selectionOverlay(rows, traces, colorOf = null) {
  const byHole = new Map(traces.map((t) => [t.hole_id, t])), segs = [], cols = [];
  rows.forEach((r) => {
    const t = byHole.get(r.hole_id);
    if (!t) return;
    const from = Number(r.from), to = Number(r.to);
    let a = findOnTrace(t.pts, from);
    const col = colorOf ? new THREE.Color(colorOf(r)) : null;
    for (let i = 1; a && i <= 4; i++) { const b = findOnTrace(t.pts, from + ((to - from) * i) / 4); if (b) { segs.push([a, b]); cols.push(col); a = b; } }
  });
  const geo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: colorOf ? "#ffffff" : "#ffd400", transparent: true, opacity: colorOf ? 0.85 : 0.55, depthWrite: false, depthTest: false }), segs.length);
  const radius = (LAYER_META.litho?.radius || 2.2) * 1.8, up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), m = new THREE.Matrix4();
  segs.forEach(([a, b], i) => {
    d.set(b.x - a.x, b.y - a.y, b.z - a.z);
    const len = d.length();
    q.setFromUnitVectors(up, len > 1e-6 ? d.divideScalar(len) : up);
    mesh.setMatrixAt(i, m.compose(p.set(a.x, a.y, a.z), q, s.set(radius, Math.max(len, 1e-3), radius)));
    if (cols[i]) mesh.setColorAt(i, cols[i]);
  });
  mesh.renderOrder = 9;
  mesh.frustumCulled = false;
  // zoomed out a tube is thinner than a pixel, and a voxel model can hide it: a line keeps a selection in sight at any scale
  const lineGeo = new THREE.BufferGeometry().setFromPoints(segs.flatMap(([a, b]) => [new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(b.x, b.y, b.z)]));
  if (colorOf) lineGeo.setAttribute("color", new THREE.Float32BufferAttribute(cols.flatMap((c) => [c.r, c.g, c.b, c.r, c.g, c.b]), 3));
  const line = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: colorOf ? "#ffffff" : "#ffd400", vertexColors: !!colorOf, depthTest: false, transparent: true }));
  line.renderOrder = 10;
  line.frustumCulled = false;
  const group = new THREE.Group();
  group.name = "modellingCodesBoxSelection";
  group.add(mesh, line);
  return group;
}

// TASKS.csv #2054 (review #2013, Woodjam) — focus "correlate": the hole-to-hole tools only (pick / connect, auto-number, sheet correlation), for the
// Correlation pane, which held only a Fence launcher; the codes list and closed bodies stay in Modelling codes
export default function ModellingCodesPane({ focus = null, inArea = null, litho, modellingCodes, setModellingCodes, groupOf, defaultRole, pickMode, setPickMode, selected, setSelected, connectFrom, setConnectFrom, askPrompt, unitBody, setUnitBody, view, onBuildBody, assayElements = [] /* #2634 */, positionAt = null /* #2625 */ }) {
  const mc = modellingCodes || { codes: [], assign: {}, ties: [] };
  const codes = useMemo(() => codesInUse(litho, mc, groupOf, defaultRole), [litho, mc, groupOf, defaultRole]);
  // TASKS.csv #3148 — the coded runs depend on the per-interval overrides only (not on the codes' order, roles or colours), so a reorder
  // ('Use the order from the holes', the arrows) no longer re-derives them from 150,000 rows; the counts and the order from the holes share them
  const assignOnly = mc.assign;
  const runsAll = useMemo(() => codedRuns(litho, { assign: assignOnly }, groupOf), [litho, assignOnly, groupOf]);
  const counts = useMemo(() => {
    const m = new Map();
    runsAll.forEach((run) => m.set(run.code, (m.get(run.code) || 0) + 1));
    return m;
  }, [runsAll]);
  // TASKS.csv #3767 — a lithology group is ONE unit here: offered in place of its member codes (MZNA, MZNS were ticked and answered 'fewer than two runs could be placed':
  // the runs carry the group's name), and a row belongs to a ticked unit by its code or its group
  const loggedCodes = useMemo(() => [...new Set((litho || []).map((r) => { const v = String(r.value ?? "").trim(); return v && groupOf ? groupOf(r.value) || v : v; }).filter(Boolean))].sort(), [litho, groupOf]);
  const pickedRow = (r) => numberCodes.includes(String(r.value)) || (!!groupOf && numberCodes.includes(groupOf(r.value)));
  const [numberCodes, setNumberCodes] = useState([]);
  const overrides = Object.keys(mc.assign || {}).length;

  // TASKS.csv #1333 — drag a box in the 3D view: every drawn interval it touches is selected, at any depth, so a unit hidden
  // in the legend is left out. Held here, not in the project: the codes they are given are what is saved.
  const [boxOn, setBoxOn] = useState(false);
  const [boxRows, setBoxRows] = useState([]);
  const [fillBetween, setFillBetween] = useState(false);
  const [boxResult, setBoxResult] = useState(null);
  const [boxConflict, setBoxConflict] = useState(null); // #1337 — the chosen code already holds other intervals: replace or add
  const [bodyCode, setBodyCode] = useState(""); // TASKS.csv #1340
  const [numberMsg, setNumberMsg] = useState(""); // TASKS.csv #2533
  // TASKS.csv #2625 / #2635 — sheets correlated between holes along an attitude (fitted to the runs, or typed); gap blank = the median run
  const [sheetAtt, setSheetAtt] = useState({ mode: "fitted", dip: "", dipDir: "", gap: "" });
  const dipMissing = sheetAtt.mode === "typed" && !(sheetAtt.dip !== "" && sheetAtt.dipDir !== ""); // TASKS.csv #5570 — a greyed button's title says why
  const [sheetMsg, setSheetMsg] = useState("");
  // TASKS.csv #2537 — a role no rule gave (no name, notes or group rule) and the geologist has not set
  const assumedRole = (name) => !(mc?.codes || []).some((x) => x.name === name && x.role) && !(groupOf && groupOf(name)) && roleIsAssumed(name);
  // TASKS.csv #3147 — overburden suggested from the code's name and its place at the top of the holes: say so, while the geologist has not set it
  const coverWhy = (c) => {
    if (c.role !== "overburden" || (mc?.codes || []).some((x) => x.name === c.name && x.role) || (groupOf && groupOf(c.name))) return null;
    const s = coverTopShare(c.name);
    return s == null ? null : tr("Suggested as overburden: its name reads as cover, and it lies at the top of {pct}% of the holes that log it. Check it before modelling.", { pct: Math.round(s * 100) });
  };
  // TASKS.csv #3778 — a role the code's meaning in the project's code dictionary gave ('overburden', 'lamprophyre'), while the geologist has not set it
  const meaningWhy = (c) => {
    if ((mc?.codes || []).some((x) => x.name === c.name && x.role) || (groupOf && groupOf(c.name))) return null;
    const m = roleMeaningText(c.name);
    return m ? tr("Suggested as {role} from its meaning in the code dictionary: \"{meaning}\". Check it before modelling.", { role: c.role, meaning: m }) : null;
  };
  const between = useMemo(() => (boxRows.length ? rowsBetween(litho, boxRows) : []), [litho, boxRows]);
  const boxRowsRef = useRef(boxRows);
  boxRowsRef.current = boxRows;
  useEffect(() => {
    const dom = view?.renderer.current?.domElement;
    if (!boxOn || !dom) return undefined;
    const prevCursor = dom.style.cursor;
    dom.style.cursor = "crosshair";
    view.dragHook.current = (e, mx, my) => {
      const mode = e.shiftKey ? "add" : e.ctrlKey ? "remove" : "replace";
      const band = document.createElement("div");
      band.style.cssText = "position:fixed;border:1px dashed #ffd400;background:rgba(255,212,0,0.12);pointer-events:none;z-index:50";
      document.body.appendChild(band);
      const rect = dom.getBoundingClientRect();
      const boxOf = (ev) => { const x = ev.clientX - rect.left, y = ev.clientY - rect.top; return { x0: Math.min(mx, x), x1: Math.max(mx, x), y0: Math.min(my, y), y1: Math.max(my, y) }; };
      const onMove = (ev) => { const b = boxOf(ev); band.style.left = `${rect.left + b.x0}px`; band.style.top = `${rect.top + b.y0}px`; band.style.width = `${b.x1 - b.x0}px`; band.style.height = `${b.y1 - b.y0}px`; };
      const onUp = (ev) => {
        dom.removeEventListener("pointermove", onMove);
        dom.removeEventListener("pointerup", onUp);
        dom.removeEventListener("pointercancel", onUp);
        try { dom.releasePointerCapture(e.pointerId); } catch { /* already released */ }
        band.remove();
        const b = boxOf(ev);
        if (ev.type === "pointercancel" || (b.x1 - b.x0 < 4 && b.y1 - b.y0 < 4)) return;
        setBoxRows(combineSelection(boxRowsRef.current, intervalsInBox(view, b, rect), mode));
        setBoxResult(null);
        setBoxConflict(null);
      };
      dom.setPointerCapture(e.pointerId);
      dom.addEventListener("pointermove", onMove);
      dom.addEventListener("pointerup", onUp);
      dom.addEventListener("pointercancel", onUp);
      return true;
    };
    // Escape stops the box and keeps the selection: it reaches this first, or the 3D view's Escape would close the pane with it
    const onKey = (e) => {
      if (e.key !== "Escape" || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "") || document.querySelector("[role=dialog], [aria-modal=true]")) return;
      e.stopImmediatePropagation();
      setBoxOn(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => { view.dragHook.current = null; dom.style.cursor = prevCursor; window.removeEventListener("keydown", onKey, true); };
  }, [boxOn, view]);
  // the selected intervals, highlighted along their traces: one draw call however many there are
  useEffect(() => {
    const scene = view?.scene.current;
    if (!scene || !boxRows.length) return undefined;
    const overlay = selectionOverlay(boxRows, view.traces.current);
    scene.add(overlay);
    view.activity.current = Date.now();
    return () => { scene.remove(overlay); overlay.children.forEach((o) => { o.geometry.dispose(); o.material.dispose(); o.dispose?.(); }); view.activity.current = Date.now(); };
  }, [boxRows, view]);
  const boxSelection = () => (fillBetween ? [...boxRows, ...between] : boxRows);
  const codeBoxRows = (code, replace = false) => {
    const rows = boxSelection(), apply = (m) => (replace ? replaceCodeWith(m, rows, code) : codeRowsAs(m, rows, code));
    const next = apply(mc), all = rowsOfCode(litho, next, code, groupOf);
    setModellingCodes((p) => apply(p || mc));
    setBoxResult({ code, n: rows.length, holes: holesOf(rows), repeats: holesWithRepeats(litho, next, code, groupOf), total: all.length, totalHoles: holesOf(all) });
    setBoxRows([]);
    setBoxConflict(null);
  };
  // #1337 — coding into a code that holds other intervals is a choice, not a silent merge
  const chooseBoxCode = (code) => {
    const keys = new Set(boxSelection().map(rowKey)), others = rowsOfCode(litho, mc, code, groupOf).filter((r) => !keys.has(rowKey(r)));
    if (others.length) setBoxConflict({ code, others: others.length, holes: holesOf(others) });
    else codeBoxRows(code);
  };
  const uncodeBoxRows = () => {
    const rows = boxSelection();
    setModellingCodes((p) => uncodeRows(p || mc, rows));
    setBoxResult({ cleared: true, n: rows.length, holes: holesOf(rows) });
    setBoxRows([]);
    setBoxConflict(null);
  };
  const showCode = (code) => { setBoxRows(rowsOfCode(litho, mc, code, groupOf)); setBoxResult(null); setBoxConflict(null); };
  const boxBreakdown = useMemo(() => {
    const m = new Map();
    boxRows.forEach((r) => m.set(r.value, (m.get(r.value) || 0) + 1));
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([v, n]) => `${v} ${n}`).join(" · ");
  }, [boxRows]);

  const setCode = (name, patch) => setModellingCodes((p) => {
    const list = [...(p?.codes || [])];
    const i = list.findIndex((c) => c.name === name);
    if (i < 0) list.push({ name, ...patch }); else list[i] = { ...list[i], ...patch };
    return { ...(p || mc), codes: list };
  });
  // TASKS.csv #2926 (review #2876, WA iron) — 34 codes listed alphabetically under 'youngest at the top': the order the holes give, one click
  // away (the codes they do not place keep theirs, after the placed ones). Computed when asked: a pass over the whole log.
  const [holesNote, setHolesNote] = useState(null);
  const applyHolesOrder = () => {
    const names = codes.map((c) => c.name);
    const runs = runsAll.map((r) => ({ hole_id: r.hole_id, from: r.from, value: r.code })); // #3148
    const r = orderFromHoles(runs, names);
    if (!r.placed) { setHolesNote(tr("The holes do not place any of these codes against another (too few holes log two of them).")); return; }
    setModellingCodes((p) => {
      const list = [...(p?.codes || [])];
      r.order.forEach((n, k) => { const at = list.findIndex((c) => c.name === n); if (at < 0) list.push({ name: n, order: k + 1 }); else list[at] = { ...list[at], order: k + 1 }; });
      return { ...(p || mc), codes: list };
    });
    setHolesNote(r.conflicts.length ? tr("Put in the order the holes give, youngest first ({n} pair(s) were the other way up).", { n: r.conflicts.length }) + " " + tr("Down the hole is the order the drill met the units, not their age, when holes cross steep units at an angle: check it.") /* TASKS.csv #3778 */ : tr("Already in the order the holes give."));
  };
  const moveCode = (name, dir) => { // pile order: place every listed code, then swap two neighbours
    const names = codes.map((c) => c.name);
    const i = names.indexOf(name), j = i + dir;
    if (i < 0 || j < 0 || j >= names.length) return;
    [names[i], names[j]] = [names[j], names[i]];
    setModellingCodes((p) => {
      const list = [...(p?.codes || [])];
      names.forEach((n, k) => { const at = list.findIndex((c) => c.name === n); if (at < 0) list.push({ name: n, order: k + 1 }); else list[at] = { ...list[at], order: k + 1 }; });
      return { ...(p || mc), codes: list };
    });
  };
  const assignSelected = (code) => {
    if (!selected) return;
    const run = codedRuns(litho.filter((r) => r.hole_id === selected.hole_id), mc, groupOf).find((x) => x.rows.some((r) => rowKey(r) === rowKey(selected)));
    setModellingCodes((p) => {
      const assign = { ...(p?.assign || {}) };
      (run ? run.rows : [selected]).forEach((r) => { if (code == null) delete assign[rowKey(r)]; else assign[rowKey(r)] = code; });
      const list = p?.codes || [];
      return { ...(p || mc), assign, codes: code == null || list.some((c) => c.name === code) ? list : [...list, { name: code }] };
    });
  };
  // TASKS.csv #4023 — delete codes: an x per row, Ctrl / Shift + click picks rows, 'Delete all'. Only the intervals re-coded to a code can go (the log's own codes stay,
  // the imported data never change); they go back to their logged code or group. The codes are a saved field with Undo, so Ctrl+Z brings them back in one step.
  const overrideCount = useMemo(() => codeOverrides(mc), [mc]);
  const [pickedCodes, setPickedCodes] = useState(() => new Set());
  useProjectDraft(null, () => setPickedCodes(new Set())); // TASKS.csv #5436
  const codeAnchor = useRef(null);
  const pickedNames = codes.map((c) => c.name).filter((n) => pickedCodes.has(n));
  const clickCodeRow = (e, name) => {
    if (e.target.closest?.("input, select, .mc-acts")) return;
    const r = pickClick({ picked: pickedCodes, anchor: codeAnchor.current, order: codes.map((c) => c.name) }, name, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
    if (r) { codeAnchor.current = r.anchor; setPickedCodes(r.picked); } else setOpenCode((o) => (o === name ? null : name)); // #5779: a plain click opens what a row can do
  };
  const deleteCodesNamed = async (names) => {
    const todo = names.filter((n) => overrideCount.has(n));
    if (!todo.length) return;
    const n = todo.reduce((sum, c) => sum + overrideCount.get(c), 0);
    const q = todo.length === 1 ? tr('Delete the code "{name}"? Its {n} interval(s) go back to their logged code.', { name: todo[0], n }) : tr("Delete the {codes} codes? Their {n} interval(s) go back to their logged codes.", { codes: todo.length, n });
    if (!(await confirmDestructive(q, { undoable: true }))) return;
    setModellingCodes((p) => deleteCodes(p || mc, todo, { logged: new Set(loggedCodes) }).mc);
    setPickedCodes(new Set()); codeAnchor.current = null;
    if (todo.includes(bodyCode)) setBodyCode("");
  };
  // TASKS.csv #4026 — 'Leave out of the model', a logged code too: the tools read the log as if the code were not there (the log, legend and data table keep it). One Undo step.
  const leftOutList = codes.filter((c) => c.leftOut).map((c) => c.name);
  const leaveOut = (names, on) => setModellingCodes((p) => setLeftOut(p || mc, names, on));
  // TASKS.csv #2722 — the matched sheets drawn in 3D before the codes are written; a change of codes or attitude drops the preview
  const [sheetPreview, setSheetPreview] = useState(null);
  useEffect(() => { setSheetPreview(null); }, [numberCodes, sheetAtt, litho]);
  useEffect(() => {
    const scene = view?.scene.current;
    if (!scene || !sheetPreview?.length) return undefined;
    const overlay = selectionOverlay(sheetPreview, view.traces.current, (q) => sheetColour(q.sheet));
    overlay.name = "modellingCodesSheetPreview";
    scene.add(overlay);
    view.activity.current = Date.now();
    return () => { scene.remove(overlay); overlay.children.forEach((o) => { o.geometry.dispose(); o.material.dispose(); o.dispose?.(); }); view.activity.current = Date.now(); };
  }, [sheetPreview, view]);
  const selCode = selected ? effectiveCode(selected, mc, groupOf) : null;

  // TASKS.csv #2625 / #2635 — the sheets matched along the attitude; #2722 — computed apart from the button so the matched sheets can be
  // drawn in 3D before any code is written. -> { rows, assign, msgs, preview: [{ hole_id, from, to, sheet, code }] }
  const computeSheets = () => {
    const rows = inArea ? litho.filter((r) => inArea(r.hole_id)) : litho; // the Model area, as Auto-number (#2533)
    const { assign, matched, preview, results } = matchSheets({ runs: codedRuns(rows, { ...mc, assign: {} }, groupOf), bases: numberCodes, positionAt, sheetAtt, assign: mc.assign || {}, rowKey }); // #5088
    const msgs = results.map((s) => {
      const said = s.kind === "few" ? tr("{code}: fewer than two runs could be placed in 3D.", { code: s.code })
        : s.kind === "noPlane" ? tr("{code}: the runs do not define a plane (too few, or along one line of holes): type an attitude.", { code: s.code })
        : tr("{code}: {runs} run(s) in {h} hole(s) matched into {s} sheet(s) along {dip}° → {dd}° ({how}), {g} m gap.", { code: s.code, runs: s.runs, h: s.holes, s: s.sheets, dip: Math.round(s.att.dip), dd: Math.round(s.att.dipDirection), how: s.fitted ? tr("fitted to the runs") : tr("typed"), g: +s.gap.toFixed(1) })
          + (s.twice ? " " + tr("{n} time(s) a hole cuts one sheet twice: lower the gap, or the sheets are not parallel here.", { n: s.twice }) : "");
      return said + (s.unplaced ? " " + tr("Unchanged: {n}.", { n: s.unplaced }) : "") + (s.past ? " " + tr("Past end: {n}.", { n: s.past }) : "");
    });
    return { rows, assign, matched, msgs, preview };
  };
  // TASKS.csv #5779 group 17 (Matt, 2026-12-27: "build all five as drawn") — one column in place of four numbered steps: the list, then four jobs as square buttons, one open at a time under
  // them. While a job is open the list is one line. Correlation > Intervals (focus "correlate", #2054) has the same jobs without the list and without Body.
  const correlate = focus === "correlate", hasBody = !!(onBuildBody && unitBody) && !correlate;
  const [job, setJob] = useState(pickMode || selected ? "pick" : null); // pick | box | number | body
  const [openCode, setOpenCode] = useState(null), [allCodes, setAllCodes] = useState(false);
  const boxHolds = boxRows.length > 0 || !!boxResult;
  // Pick and Box are lit while the 3D view listens to them. Stopped (their button, Escape) with something in their card, the card stays until its ×; with nothing in it, it closes.
  const openJob = (k) => {
    const listens = k === "pick" ? pickMode : k === "box" ? boxOn : true, start = job !== k || !listens;
    setPickMode(start && k === "pick"); setConnectFrom(null); setBoxOn(start && k === "box");
    if (start) setJob(k); else if (k === "number" || k === "body") setJob(null);
  };
  useEffect(() => { if ((job === "pick" && !pickMode && !selected) || (job === "box" && !boxOn && !boxHolds)) setJob(null); }, [job, pickMode, selected, boxOn, boxHolds]);
  const askNew = (first, then) => askPrompt("New modelling code:", first, (n) => { if (n && n.trim()) then(n.trim()); });

  const pickCard = job === "pick" && (!selected ? <div style={muted}>{tr("Click an interval on a hole.")}</div> : <>
    <div className="mc-top"><span><b><bdi>{selected.hole_id}</bdi></b> {num(`${Number(selected.from).toFixed(1)}–${Number(selected.to).toFixed(1)} m`)}</span>
      <X size={14} style={{ cursor: "pointer" }} {...iconAction(() => { setSelected(null); setConnectFrom(null); }, tr("Clear selection"))} /></div>
    <div style={muted}>{tr("Logged as")}{" "}<b><bdi>{selected.value}</bdi></b></div>
    <PickBox label={tr("Modelling code") + (mc.assign?.[rowKey(selected)] ? tr(" (set by you)") : "")} name={tr("Modelling code of the selected interval")} title={selCode} value={selCode} onChange={(v) => (v === "__new" ? askNew(`${selected.value}1`, assignSelected) : assignSelected(v))}
      options={[...codes.map((c) => [c.name, c.name]), ["__new", tr("New code…")]]} />
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      <button type="button" className="gs-btn gs-btn--sm mc-btn" aria-pressed={!!connectFrom} title={tr("Connect to an interval in another hole")} onClick={() => { setBoxOn(false); setConnectFrom(connectFrom ? null : selected); setPickMode(true); }}><Waypoints size={13} />{sense(tr("Connect [interval]"))}</button>
      <button type="button" className="gs-btn gs-btn--sm" title={tr("Back to the logged code (or its group)")} onClick={() => assignSelected(null)}><RotateCcw size={13} />{tr("As logged")}</button>
    </div>
    {connectFrom && <div role="status" style={muted}>{tr("Click the matching interval in another hole (gets {selCode})…", { selCode })}</div>}
  </>);

  const boxCard = job === "box" && (<>
    {!boxHolds && <div style={muted}>{tr("Drag a box in the 3D view.")}</div>}
    {boxRows.length > 0 && <>
      <div className="mc-top"><div className="tl-two"><div><span>{tr("Intervals")}</span><b>{num(boxRows.length.toLocaleString())}</b></div><div><span>{tr("Holes")}</span><b>{num(holesOf(boxRows).toLocaleString())}</b></div></div>
        <X size={14} style={{ cursor: "pointer" }} {...iconAction(() => setBoxRows([]), tr("Clear selection"))} /></div>
      {boxBreakdown.includes(" · ") && <div style={muted}><bdi>{boxBreakdown}</bdi></div>}
      <PickBox label={tr("Give them a code")} name={tr("Modelling code of the selected intervals")} value="" onChange={(v) => { if (v === "__new") askNew(String(boxRows[0].value), chooseBoxCode); else if (v === "__logged") uncodeBoxRows(); else if (v) chooseBoxCode(v); }}
        options={[["", tr("Choose a code…")], ["__new", tr("New code…")], ["__logged", tr("Back to the logged code (or its group)")], ...codes.map((c) => [c.name, c.name])]} />
      {boxConflict && <div role="status" style={amberBox}>{tr("{code} already holds {others} other interval(s) in {holes} hole(s).", boxConflict)}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 5 }}>
          <button type="button" onClick={() => codeBoxRows(boxConflict.code, true)} className="gs-btn gs-btn--sm">{tr("Replace them")}</button>
          <button type="button" onClick={() => codeBoxRows(boxConflict.code)} className="gs-btn gs-btn--sm">{tr("Add to them")}</button>
        </div></div>}
      {between.length > 0 && <Tick checked={fillBetween} onChange={setFillBetween} title={tr("Also include the {n} interval(s) between them in each hole", { n: between.length })}>{tr("With the {n} between them", { n: between.length.toLocaleString() })}</Tick>}
      {/* #1337 — a box selects through the whole depth of the view: every hole is named, and can be left out */}
      <MoreFold className="tl-more" summary={foldHead(tr("Holes ({n})", { n: holesOf(boxRows) }))} data-more-holes=""><div className="mc-holes">
        {holeCounts(boxRows).map(([h, n]) => <span key={h} className="ge-stat"><bdi>{h}</bdi> ({n})<X size={10} style={{ cursor: "pointer" }} {...iconAction(() => { setBoxRows((p) => p.filter((r) => r.hole_id !== h)); setBoxConflict(null); }, tr("Leave hole {h} out of the selection", { h }))} /></span>)}
      </div></MoreFold>
    </>}
    {boxResult && <div role="status" style={{ ...muted, color: "var(--color-text)" }}>
      <b>{boxResult.cleared ? tr("{n} interval(s) in {holes} hole(s) are back to their logged code.", boxResult) : tr("{n} interval(s) in {holes} hole(s) are now {code}.", boxResult)}</b>
      {!boxResult.cleared && boxResult.total > boxResult.n && <div style={muted}>{tr("{code} now holds {total} interval(s) in {totalHoles} hole(s) in all.", boxResult)}</div>}
      {!boxResult.cleared && boxResult.repeats > 0 && <div style={muted}>{tr("{repeats} hole(s) have {code} in more than one run: a closed body treats them as one unit, an implicit surface uses the top of every run.", boxResult)}</div>}
    </div>}
    {boxResult && !boxResult.cleared && onBuildBody && <button type="button" className="gs-btn gs-btn--sm" style={{ alignSelf: "flex-start" }} title={correlate ? metresBlock() || undefined : undefined} disabled={correlate && !!metresBlock()}
      onClick={() => { if (correlate) { onBuildBody(boxResult.code); return; } setBodyCode(boxResult.code); openJob("body"); }}><Layers3 size={13} />{tr("Build a closed body from {code}", boxResult)}</button>}
  </>);

  // TASKS.csv #4102 — past twelve codes the ones with the most runs stay in view, a ticked one always; the rest behind "n more"
  const chipsShown = allCodes || loggedCodes.length <= 13 ? loggedCodes : (() => { const top = new Set([...loggedCodes].sort((a, b) => (counts.get(b) || 0) - (counts.get(a) || 0)).slice(0, 12)); return loggedCodes.filter((c) => top.has(c) || numberCodes.includes(c)); })();
  const attLabel = tr("Attitude of the sheets"), typed = (k) => (sheetAtt[k] === "" || sheetAtt[k] == null ? null : sheetAtt[k]), type = (k) => (n) => setSheetAtt((a) => ({ ...a, [k]: n == null ? "" : String(n) }));
  const sheetTitle = metresBlock() || (!numberCodes.length ? tr("Choose a code first.") : dipMissing ? tr("A dip needs both the dip (0–90°) and the dip direction (0–360°).") : undefined);
  const sheetOff = !!metresBlock() || !numberCodes.length || dipMissing;
  const numberCard = job === "number" && (<>
    <Head>{tr("Codes to number")}</Head>
    <div role="group" aria-label={tr("Codes to number")} style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
      {chipsShown.map((c) => <button key={c} type="button" data-btn-own="" className="gs-chip" aria-pressed={numberCodes.includes(c)} onClick={() => setNumberCodes((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]))}><bdi>{c}</bdi></button>)}
      {chipsShown.length < loggedCodes.length && <button type="button" data-btn-own="" className="gs-chip" style={{ color: "var(--color-link)" }} onClick={() => setAllCodes(true)}>{tr("{n} more", { n: loggedCodes.length - chipsShown.length })}</button>}
    </div>
    {numberCodes.length > 0 && <div style={muted}>{tr("Top down in every hole: {a}, {b}…", { a: `${numberCodes[0]}1`, b: `${numberCodes[0]}2` })}</div>}
    {positionAt && <MoreFold className="tl-more" summary={foldHead(tr("Match sheets between holes"))} data-more-sheets="">{/* TASKS.csv #2625 / #2635 — a sheet swarm: the runs matched between holes along an attitude, not counted per hole; #4102 — behind a fold */}
      <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
        <div style={muted}>{tr("For parallel sheets (pegmatites, dykes, stacked reefs): runs of the codes ticked above are matched between holes along an attitude and numbered from the top (P → P1, P2…) for the Vein tool. Connect sheets that split or cross by hand.")}</div>
        <PickBox label={attLabel} value={sheetAtt.mode} onChange={(v) => setSheetAtt((a) => ({ ...a, mode: v }))} options={[["fitted", tr("Attitude fitted to the runs")], ["typed", tr("Attitude I type")]]} />
        {sheetAtt.mode === "typed" && <Pair wrap>
          <UnitBox label={tr("Dip")} aria-label={tr("Dip of the sheets")} min={0} max={90} value={typed("dip")} onChange={type("dip")} />
          <UnitBox label={tr("Dip direction")} aria-label={tr("Dip direction of the sheets")} min={0} max={360} value={typed("dipDir")} onChange={type("dipDir")} />
        </Pair>}
        <UnitBox label={tr("Gap (m)")} aria-label={tr("Gap between sheets (m)")} title={tr("The largest distance across the sheets between two runs of one sheet. Blank = the median logged run of the code.")} min={0} placeholder={tr("auto")} value={typed("gap")} onChange={type("gap")} />
        <button type="button" title={sheetTitle} disabled={sheetOff} onClick={async () => {
          const { rows, assign, matched, msgs } = computeSheets(); // #2722 — the same matching the preview shows
          if (!matched.size) { setSheetMsg(msgs.join(" ")); return; } // #5088 — nothing matched: nothing written
          const touched = rows.filter((r) => matched.has(rowKey(r)) && mc.assign?.[rowKey(r)]).length;
          if (touched && !await askConfirm(tr("{touched} of these intervals already have a code you set. Auto-numbering replaces them. Continue?", { touched }))) return;
          setModellingCodes((p) => { const base = p || mc; return { ...base, assign, codes: inheritNumberedRoles(base, assign, numberCodes) }; });
          setSheetMsg(msgs.join(" ")); setSheetPreview(null);
        }} className="gs-btn gs-btn--block" style={{ marginBottom: 0 }}>{tr("Correlate {v} into sheets", { v: numberCodes.join(", ") || "…" })}</button>
        {view && <button type="button" className="gs-btn gs-btn--sm mc-btn" aria-pressed={!!sheetPreview} title={sheetTitle} disabled={sheetOff} onClick={() => {
          if (sheetPreview) { setSheetPreview(null); return; }
          const r = computeSheets();
          setSheetPreview(r.preview); setSheetMsg(r.msgs.join(" "));
        }}>{sheetPreview ? tr("Previewing the sheets in 3D (click to stop)") : tr("Preview the sheets in 3D")}</button>}{/* #2722 */}
        {sheetPreview && sheetPreview.length > 0 && <div style={{ ...muted, display: "flex", flexWrap: "wrap", gap: 6 }}>{[...new Map(sheetPreview.map((q) => [`${q.code}${q.sheet}`, q])).values()].map((q) => <span key={`${q.code}${q.sheet}`} style={{ display: "inline-flex", alignItems: "center", gap: 3 }}><span style={{ width: 9, height: 9, borderRadius: 2, background: sheetColour(q.sheet) }} />{`${q.code}${q.sheet}`}</span>)}</div>}
        {sheetMsg && <div role="status" style={muted}>{sheetMsg}</div>}
      </div>
    </MoreFold>}
  </>);
  const runNumbering = async () => {
    // TASKS.csv #2533 (review #2486) — Auto-number re-coded 3,870 intervals in all 2,248 holes, not the 30 checked ones, and said nothing:
    // it follows the Model area (the holes checked, when it says so) and says what it did
    const rows = inArea ? litho.filter((r) => inArea(r.hole_id)) : litho;
    const keys = new Set(rows.filter(pickedRow).map(rowKey));
    const go = () => setModellingCodes((p) => { const base = p || mc; const assign = autoNumber(rows, numberCodes, { ...base, assign: Object.fromEntries(Object.entries(p?.assign || {}).filter(([k]) => !keys.has(k))) }, groupOf); return { ...base, assign, codes: inheritNumberedRoles(base, assign, numberCodes) /* #2532 — P1 ... take P's role */ }; });
    const touched = rows.filter((r) => pickedRow(r) && mc.assign?.[rowKey(r)]).length;
    if (touched && !await askConfirm(tr("{touched} of these intervals already have a code you set. Auto-numbering replaces them. Continue?", { touched }))) return;
    go();
    setNumberMsg(tr("Numbered {n} interval(s) of {codes} in {h} hole(s){area}.", { n: keys.size.toLocaleString(), codes: numberCodes.join(", "), h: new Set(rows.filter((r) => keys.has(rowKey(r))).map((r) => r.hole_id)).size.toLocaleString(), area: inArea ? tr(" (the holes checked: Model area)") : "" })); // #2533
  };

  // TASKS.csv #1340 — a rock unit's body is built here, with its own settings. #1339 — the threshold, not the search, joins bodies.
  const bodyCard = job === "body" && hasBody && (<>
    <Pair wrap>
      <PickBox label={tr("Code")} name={tr("Modelling code of the closed body")} value={bodyCode} onChange={setBodyCode} options={[["", tr("Choose a code…")], ...codes.filter((c) => !c.leftOut).map((c) => [c.name, c.name])]} />
      <PickBox label={tr("Inside at")} name={tr("Threshold of the closed body")} title={tr("How much nearby-sample weight must be in the unit for a point to count as inside. 0.5 stops about halfway to the next interval; lower values join bodies and grow the volume past the logs.")}
        value={String(unitBody.iso)} onChange={(v) => setUnitBody((b) => ({ ...b, iso: Number(v) }))} options={[0.5, 0.4, 0.35, 0.3, 0.25, 0.2, 0.15, 0.1].map((v) => [String(v), String(v)])} />
    </Pair>
    {leftOutList.length > 0 && <div style={muted}>{tr("Left out of the model: {codes}.", { codes: leftOutList.join(", ") })}</div>}
    <ReachLimit on={unitBody.reachLimit} set={(on) => setUnitBody((b) => ({ ...b, reachLimit: on }))} />{/* #5590 */}
  </>);
  const bodyFine = job === "body" && hasBody && (
    <AdvancedFold summary={tr("Fine-tune…")} note={tr("search, cell, blank log")} data-fine-tune="mcodes"><div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
      <Pair wrap>
        <UnitBox label={tr("Search (m)")} min={0} step={50} value={unitBody.search || null} placeholder={tr("auto")} onChange={(n) => setUnitBody((b) => ({ ...b, search: n ?? 0 }))} />
        <UnitBox label={tr("Cell size (m)")} min={0} step={5} value={unitBody.cell || null} placeholder={tr("auto")} onChange={(n) => setUnitBody((b) => ({ ...b, cell: n ?? 0 }))} />
      </Pair>
      <Tick checked={!!unitBody.largest} onChange={(on) => setUnitBody((b) => ({ ...b, largest: on }))}>{tr("Keep only the largest body")}</Tick>
      <Tick checked={!!unitBody.unloggedOutside} onChange={(on) => setUnitBody((b) => ({ ...b, unloggedOutside: on }))} title={tr("Drilled metres with no rock code (and unlogged holes) count as outside the unit, not unknown: for grade-control holes logged only where the unit is")}>{tr("Treat unlogged metres as outside")}</Tick>{/* #2531 */}
      {assayElements.length > 0 && ( /* TASKS.csv #2634 — where the log is blank, an assay cut-off decides (no default cut-off: the user types it) */
        <Pair wrap>
          <PickBox label={tr("Blank log read from an assay")} name={tr("Element that decides where the log is blank")} title={tr("Where the log is blank, an assay at or above the cut-off is inside the unit, below it outside; unassayed blank metres follow the box above. Leave the element empty to use the log only.")}
            value={unitBody.assaySymbol || ""} onChange={(v) => setUnitBody((b) => ({ ...b, assaySymbol: v }))} options={[["", tr("none")], ...assayElements.map((el) => [el.symbol, el.symbol])]} />
          {unitBody.assaySymbol && <UnitBox label={tr("at or above ({unit})", { unit: gradeUnitLabel(unitBody.assaySymbol, (assayElements.find((el) => el.symbol === unitBody.assaySymbol) || {}).unit) })} aria-label={tr("Cut-off where the log is blank")}
            min={0} value={unitBody.assayCutoff === "" || unitBody.assayCutoff == null ? null : unitBody.assayCutoff} placeholder={tr("cut-off")} onChange={(n) => setUnitBody((b) => ({ ...b, assayCutoff: n == null ? "" : n }))} />}
        </Pair>
      )}
    </div></AdvancedFold>
  );

  const resetAll = overrides > 0 && <button type="button" className="gs-btn gs-btn--sm" onClick={menuItem(async () => { if (await askConfirm(tr("Reset all {overrides} interval code(s) to their logged codes and remove the connections? (Undo can bring them back.)", { overrides }))) setModellingCodes((p) => ({ ...(p || mc), assign: {}, ties: [] })); })}>{tr("Reset all interval codes")}</button>;
  const jobs = (<>
    <Squares items={[
      { id: "pick", Icon: Crosshair, label: sense(tr("Pick [interval]")), title: pickMode ? tr("Picking: click an interval on a hole (click again to stop)") : tr("Pick an interval"), on: job === "pick" && pickMode, onClick: () => openJob("pick") },
      { id: "box", Icon: Square, label: sense(tr("Box [drag]")), title: tr("Select intervals with a box. Shift adds, Ctrl removes."), on: job === "box" && boxOn, onClick: () => openJob("box") },
      { id: "number", Icon: ListOrdered, label: tr("Number"), title: tr("Number alternating flows"), on: job === "number", onClick: () => openJob("number") },
      hasBody && { id: "body", Icon: Shapes, label: tr("Body"), title: tr("Build a closed body"), on: job === "body", onClick: () => openJob("body") },
    ]} />
    {!job && <div style={{ display: "flex", alignItems: "center", gap: 6 }}><div style={{ flex: 1 }}><Chips items={[[tr("Re-coded"), overrides.toLocaleString(), tr("Intervals with a code you set")], [tr("Connections"), (mc.ties || []).length.toLocaleString()]]} /></div>
      {correlate && resetAll && <MoreMenu title={tr("More")} down fit>{resetAll}</MoreMenu>}</div>}
    {pickCard}{boxCard}{numberCard}{bodyCard}
  </>);
  const numberAction = { label: tr("Number {code}", { code: numberCodes.join(", ") || "…" }), onClick: runNumbering, disabled: !numberCodes.length, title: numberCodes.length ? undefined : tr("Choose a code first."), icon: <ListOrdered size={14} /> };
  const numbered = job === "number" && numberMsg && <div role="status" style={{ ...muted, marginTop: 8 }}>{numberMsg}</div>; // #2533
  if (correlate) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={muted}>{tr("Hole-to-hole correlation: connect intervals of one unit, number alternating flows, or match sheet swarms. Codes, roles and closed bodies are in Modelling codes.")}</div>{/* TASKS.csv #2054 */}
      {jobs}
      {job === "number" && <button type="button" className="gs-btn gs-btn--primary gs-btn--block" disabled={numberAction.disabled} title={numberAction.title} onClick={numberAction.onClick} style={{ justifyContent: "center", marginBottom: 0 }}>{numberAction.icon}{numberAction.label}</button>}
      {numbered}
    </div>
  );

  // TASKS.csv #4102 — the roles are read from the code names, notes and groups, and almost every code is a layer of the pile ('stratigraphic', which is also what a name nothing recognizes is
  // assumed to be). The codes to look at stay in view: a role other than that, a code left out, a code made by re-coding, a picked one, the open one; the layers wait in 'Stratigraphic, assumed (n)'.
  // Up to six codes everything stays in view. A row's name opens the rest of what it can do (#5779).
  const needsLook = (c) => c.role !== "stratigraphic" || !!c.leftOut || overrideCount.has(c.name) || pickedCodes.has(c.name);
  const codeRow = (c, i) => { const n = counts.get(c.name) || 0, on = openCode === c.name; return (
    <div key={c.name} className="mc-row" data-on={on || undefined} data-picked={pickedCodes.has(c.name) || undefined} onClick={(e) => clickCodeRow(e, c.name)}>
      <div className="mc-line">
        <input type="color" value={c.color || colorForLithology(c.name)} onChange={(e) => setCode(c.name, { color: e.target.value })} title={tr("Colour of {name}", { name: c.name })} aria-label={tr("Colour of {name}", { name: c.name })} />
        <button type="button" data-btn-own="" className="mc-name" aria-expanded={on} title={`${c.name}: ${tr("{v} interval run(s)", { v: n })}`} ><bdi style={c.leftOut ? { textDecoration: "line-through", color: "var(--color-text-muted)" } : undefined}>{c.name}</bdi> <small>{num(n.toLocaleString())}</small></button>
        <select value={c.role} onChange={(e) => setCode(c.name, { role: e.target.value })} title={assumedRole(c.name) ? tr("Not recognized: assumed stratigraphic. Check it before modelling.") : coverWhy(c) || meaningWhy(c) || tr(ROLE_HELP[c.role])} aria-label={tr("Role of {name}", { name: c.name })} data-assumed={assumedRole(c.name) || undefined}>{/* #2537 — an assumed role looks assumed */}
          {CODE_ROLES.map((r) => <option key={r} value={r}>{tr(r)}</option>)}
        </select>
      </div>
      {on && <div className="mc-acts">
        <button type="button" onClick={() => showCode(c.name)} title={tr("Show the intervals of {name}", { name: c.name })} className="gs-btn gs-btn--sm">{tr("Show")}</button>
        <button type="button" onClick={() => leaveOut([c.name], !c.leftOut)} title={c.leftOut ? tr("Put back in the model") : tr("Leave out of the model")} className="gs-btn gs-btn--sm">{c.leftOut ? tr("Put back") : tr("Leave out")}</button>
        {overrideCount.has(c.name) && <button type="button" onClick={() => deleteCodesNamed([c.name])} title={tr("Delete the code {name}", { name: c.name })} className="gs-btn gs-btn--sm" style={{ color: "var(--color-danger-icon)" }}>{tr("Delete")}</button>}
        <span style={{ flex: 1 }} />
        <button type="button" onClick={() => moveCode(c.name, -1)} disabled={i === 0} title={tr("Move {name} up (younger)", { name: c.name })} aria-label={tr("Move {name} up (younger)", { name: c.name })} className="gs-btn gs-btn--icon gs-btn--sm"><ChevronUp size={14} /></button>
        <button type="button" onClick={() => moveCode(c.name, 1)} disabled={i === codes.length - 1} title={tr("Move {name} down (older)", { name: c.name })} aria-label={tr("Move {name} down (older)", { name: c.name })} className="gs-btn gs-btn--icon gs-btn--sm"><ChevronDown size={14} /></button>
      </div>}
    </div>
  ); };
  const indexed = codes.map((c, i) => [c, i]);
  const lookNow = codes.length <= 6 ? indexed : indexed.filter(([c]) => needsLook(c));
  const others = codes.length <= 6 ? [] : indexed.filter(([c]) => !needsLook(c));
  const act = (label, onClick, colour = "var(--color-text-secondary)") => <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={onClick} style={{ cursor: "pointer", color: colour }}>{label}</span>;
  const list = (<>
    <Head end={(codes.length > 1 || resetAll) && <MoreMenu title={tr("More")} down fit data-codes-more="">
      {codes.length > 1 && <button type="button" onClick={menuItem(applyHolesOrder)} title={tr("In each hole the unit that starts higher is younger, counted pair by pair over the holes that log both (the Strat. stack's check).")} className="gs-btn gs-btn--sm">{tr("Use the order from the holes")}</button>}
      {overrideCount.size > 0 && <button type="button" onClick={menuItem(() => deleteCodesNamed([...overrideCount.keys()]))} title={tr("Delete every code made by re-coding intervals")} className="gs-btn gs-btn--sm">{tr("Delete all")}</button>}
      {resetAll}
    </MoreMenu>}><span style={{ flex: 1 }}>{tr("Codes, youngest first")}</span></Head>{/* #2926 */}
    {pickedNames.length > 0 && (
      <div className="mc-picked">
        <span style={{ flex: 1, color: "var(--color-text)" }}>{tr("{n} picked", { n: pickedNames.length })}</span>
        {pickedNames.some((n) => !leftOutList.includes(n)) && act(tr("Leave out"), () => leaveOut(pickedNames, true))}
        {pickedNames.some((n) => leftOutList.includes(n)) && act(tr("Put back"), () => leaveOut(pickedNames, false))}
        {pickedNames.some((n) => overrideCount.has(n)) && act(tr("Delete"), () => deleteCodesNamed(pickedNames), "var(--color-danger-icon)")}
        {act(tr("Clear"), () => { setPickedCodes(new Set()); codeAnchor.current = null; }, "var(--color-link)")}
      </div>
    )}
    {lookNow.length > 0 && <div className="mc-list">{lookNow.map(([c, i]) => codeRow(c, i))}</div>}
    {holesNote && <div role="status" style={muted}>{holesNote}</div>}
    {others.length > 0 && <MoreFold className="tl-more" summary={foldHead(tr("Stratigraphic, assumed ({n})", { n: others.length }))} data-more-codes=""><div className="mc-list">{others.map(([c, i]) => codeRow(c, i))}</div></MoreFold>}
  </>);
  return (
    <div>
      <StepPane id="mcodes" label={tr("Modelling codes")} column
        steps={[
          { key: "codes", label: tr("Codes"), named: true, body: job ? <MoreFold className="tl-more" summary={foldHead(tr("Codes ({n})", { n: codes.length }))} data-more-list=""><div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{list}</div></MoreFold> : list },
          { key: "jobs", label: tr("Re-code"), named: true, body: jobs },
        ]}
        needsMetres={job === "body"} fineTune={bodyFine || null}
        action={job === "number" ? numberAction : job === "body" && hasBody ? { label: bodyCode ? tr("Build {code}", { code: bodyCode }) : tr("Build a closed body"), onClick: () => onBuildBody(bodyCode), disabled: !bodyCode, icon: <Shapes size={14} /> } : null} />
      {numbered}
    </div>
  );
}
