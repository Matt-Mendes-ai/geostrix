// TASKS.csv #3309 (Galore Creek review: with both IP clouds loaded, 543,820 points, every zoom, Fit, Method pick, keystroke in a survey's
// units box, import or removal froze the window 3-8 s) — the survey points drawn per survey, written straight into compact batches
// (assayBatcher, as #3055 did for assays: no stand-in object, no tooltip string per point), and a survey rebuilt only when what it draws
// changed: its rows (the same row objects, sampled), its colour model, the symbol style, the size floor (#2849) or the scene origin.
// A units or label edit changes no drawing: the tooltip is made when it is read, from the survey as it is then (tipOf). Each survey's
// 2-98 % range (a sort of its values) is kept while its rows are unchanged.
// The batches sit directly in the layer's group (picking reads its direct children), each tagged userData.geophysSurvey = its key.
import * as THREE from "three";
import { addCompactBatch } from "./layerBatches.js";
import { colorFrom } from "./pickStandIn.js";
import { surveyKey, robustRange, surveyColourModel, tIn } from "../geophysSurveys.js";
import { t as tr } from "../i18n.js"; // TASKS.csv #5865
import { makeVoxelColorResolverRGB } from "../layers.js"; // TASKS.csv #4249 — the colour model compiled once per survey (colorForVoxelValue sorted the stops and parsed their hex strings for every one of 188,200 points)

// a point's userData: its row, and its tooltip made when read (one small object per point, no closure; as lazyTip's TipData, #1500)
class SurveyPointTip {
  constructor(row, tipOf) { this.row = row; this._tipOf = tipOf; this._tip = null; }
  get tip() { return this._tip ?? (this._tip = this._tipOf(this.row)); }
  set tip(v) { this._tip = v; }
}

// the rows of one survey, identified by their count and a sample of the row objects themselves (a filter or another survey's import keeps them)
export function rowsSignature(rows) {
  const n = rows.length;
  if (!n) return "0";
  const step = Math.max(1, Math.floor(n / 64));
  const ids = [];
  for (let i = 0; i < n; i += step) ids.push(rowId(rows[i]));
  ids.push(rowId(rows[n - 1]));
  return `${n}|${ids.join(",")}`;
}
const ROW_IDS = new WeakMap();
let nextRowId = 1;
const rowId = (r) => { let id = ROW_IDS.get(r); if (!id) ROW_IDS.set(r, (id = nextRowId++)); return id; };

// a symbol's radius before the style's size (ViewerModule's #2849 rule): the floor matters only above the base 1.4 m
export const symbolRadius = (t, minR) => Math.max(1.4 + 2.8 * t, minR * (1 + t));
// TASKS.csv #3401 (#3309 / #3360's follow-up) — a wheel step over two IP clouds (543,820 points) blocked 0.2-0.5 s: the zoom's new size floor
// rewrote every point's matrix and uploaded them all again (35 MB), after a pass over every row. The floor is now applied by the shader:
// each point's matrix holds its base radius (1.4 + 2.8 t) x size, an attribute its floor ratio (1 + t) / (1.4 + 2.8 t), and the batch a
// uniform minR, so the drawn radius is base x max(1, minR x ratio) = symbolRadius(t, minR) x size. A zoom sets the uniform (resizeSurveyPts).
// compact.floor = { ratio, u }: the pick (layerBatches.js instanceSphere) sizes each sphere the same way.
const floorRatio = (t) => (1 + t) / (1.4 + 2.8 * t);
function floorMaterial(material, u) {
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uMinR = u;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aFloor;\nuniform float uMinR;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed *= max(1.0, uMinR * aFloor);");
  };
  material.customProgramCacheKey = () => "geophysFloor";
}
// the zoom's size floor for every survey drawn in the group, without a rebuild. -> false when a survey has no floor (then build as before)
export function resizeSurveyPts(group, minR) {
  const cache = group?.userData.geophysCache;
  if (!cache) return false;
  for (const entry of cache.values()) if (!entry.batches.every((b) => b.userData.compact?.floor && b.parent === group)) return false;
  for (const entry of cache.values()) { const mr = minR * surveyFloorScale(entry.n); for (const b of entry.batches) b.userData.compact.floor.u.value = mr; entry.sizeKey = sizeKey(mr); }
  return true;
}
// TASKS.csv #2006 (Osborne magnetics: 24,927 readings drawn as 5 px spheres hid the 50 m grid at Fit) — a big survey's screen floor is a part of the usual one, so its
// readings stay separate marks and the grid, terrain or imagery under it shows; a small survey keeps the full floor (#2849)
export const BIG_SURVEY_N = 5000, BIG_SURVEY_FLOOR = 0.4;
export const surveyFloorScale = (n) => (n > BIG_SURVEY_N ? BIG_SURVEY_FLOOR : 1);
const sizeKey = (minR) => (minR > 1.4 ? minR.toFixed(3) : "base");

// group: the geophys_pts layer group; rows: the points to draw (finite z, passing the filters); opts: { stops, colorMode, min, max };
// surveys: geophysSurveys (the legends); style: resolveLayerStyle(...); proto: the symbol geometry; minR: the size floor (m); origin;
// tipOf(row): the tooltip, read on hover. -> { rebuilt: [keys], kept: [keys], removed: [keys], resized: [keys] }
// A change of the size floor alone (the zoom settling, #2849) rescales a survey's batch in place from its points' kept colour positions.
export function syncGeophysPts(group, rows, { opts = {}, surveys = null, style, proto, minR = 0, origin, tipOf }) {
  const cache = group.userData.geophysCache || (group.userData.geophysCache = new Map());
  const byKey = new Map();
  for (const r of rows) { const k = surveyKey(r); let a = byKey.get(k); if (!a) byKey.set(k, (a = [])); a.push(r); }
  const single = byKey.size <= 1;
  const styleSig = `${proto?.uuid}|${style.color || ""}|${style.opacity}|${style.size}|${style.shape}`;
  const originSig = `${origin.x},${origin.y},${origin.z}`;
  const out = { rebuilt: [], kept: [], removed: [], resized: [] };
  for (const [k, entry] of cache) if (!byKey.has(k)) { dropBatches(group, entry); cache.delete(k); out.removed.push(k); }
  for (const [k, list] of byKey) {
    const rowsSig = rowsSignature(list);
    const prev = cache.get(k);
    const rr = prev && prev.rowsSig === rowsSig ? prev.rr : robustRange(list.map((r) => r.value));
    const model = surveyColourModel(rr, surveys?.[k]?.legend || null, opts, single);
    const mr = minR * surveyFloorScale(list.length); // #2006
    const dataSig = [rowsSig, JSON.stringify(model), styleSig, originSig].join("#"), sk = sizeKey(mr);
    if (prev && prev.dataSig === dataSig && prev.batches.every((b) => b.parent === group)) {
      for (const b of prev.batches) if (b.userData.compact?.floor) b.userData.compact.floor.u.value = mr; // #3401 — the uniform, always current
      if (prev.sizeKey === sk) { out.kept.push(k); continue; }
      if (prev.batches.every((b) => b.userData.compact?.floor)) { prev.sizeKey = sk; out.resized.push(k); continue; }
    }
    if (prev) dropBatches(group, prev);
    const built = buildSurvey(group, k, list, model, { style, proto, minR: mr, origin, tipOf });
    cache.set(k, { n: list.length, dataSig, sizeKey: sk, rowsSig, rr, batches: built.batches, ts: built.ts });
    out.rebuilt.push(k);
  }
  // TASKS.csv #3325 — a survey hidden from its card (geophysSurveys[key].hidden): its batch kept and not drawn, so showing it again costs nothing.
  // A hidden compact batch is not picked (eachPickTarget, #3144), changes the pick signature (batchTag's 'h') and is left out of Fit
  // (visibleSceneBox skips what is not visible). `single` still counts every survey, so hiding one never recolours another.
  for (const [k, entry] of cache) { const show = !surveys?.[k]?.hidden; for (const b of entry.batches) b.visible = show; }
  return out;
}

function dropBatches(group, entry) {
  for (const b of entry.batches) {
    group.remove(b);
    if (b.isInstancedMesh) { b.material?.dispose?.(); b.dispose?.(); if (b.userData.ownGeometry) b.geometry.dispose(); } // #3401: its own copy (the floor attribute); the shared symbol geometry stays
  }
}

// #3401 — every survey as one compact batch, a few points too (they were stand-ins under BATCH_MIN: a zoom rebuilt them), so a zoom resizes all of them
function buildSurvey(group, key, list, model, opts) {
  const { inst, ts } = buildSurveyBatch(group, key, list, model, opts);
  return { batches: [inst], ts };
}

// one survey = one symbol and one material: its matrices (a uniform scale and a translation, as Matrix4.compose writes them), colours and
// userData written straight into the compact batch's arrays (measured on 543,820 points: the generic batcher's two closures and an object a
// point, and a THREE.Color parsed for each new colour string, were most of the build)
function buildSurveyBatch(group, key, list, model, { style, proto, minR, origin, tipOf }) {
  const { x: ox, y: oy, z: oz } = origin, n = list.length, size = style.size;
  const base = new Float32Array(n * 16), col = new Float32Array(n * 3), rows = new Array(n), rgb = new Map(), ts = new Float32Array(n), ratio = new Float32Array(n);
  const resolve = style.color ? null : makeVoxelColorResolverRGB(model), hx = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  for (let i = 0; i < n; i++) {
    const row = list[i], v = row.value;
    let c, ck;
    if (resolve) { const q = row.rgb >= 0 ? [row.rgb >> 16, (row.rgb >> 8) & 255, row.rgb & 255] : resolve(v); ck = (Math.round(q[0]) << 16) | (Math.round(q[1]) << 8) | Math.round(q[2]); c = rgb.get(ck); if (!c) { const k = colorFrom(`#${hx(q[0])}${hx(q[1])}${hx(q[2])}`, true); rgb.set(ck, (c = [k.r, k.g, k.b])); } } // #4249: a number key, no strings per point; rgb: TASKS.csv #5298, a scan's own colour (0xRRGGBB)
    else { ck = style.color; c = rgb.get(ck); if (!c) { const k = colorFrom(ck, true); rgb.set(ck, (c = [k.r, k.g, k.b])); } }
    const t = (ts[i] = tIn(model, v)), s = (1.4 + 2.8 * t) * size, o = i * 16; // #3401: the base radius; the floor in the shader
    ratio[i] = floorRatio(t);
    base[o] = s; base[o + 5] = s; base[o + 10] = s; base[o + 15] = 1;
    base[o + 12] = row.x - ox; base[o + 13] = row.z - oz; base[o + 14] = -(row.y - oy);
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    rows[i] = new SurveyPointTip(row, tipOf);
  }
  const geo = proto.clone(); // #3401 — its own copy for the per-point floor attribute (a few hundred vertices)
  geo.setAttribute("aFloor", new THREE.InstancedBufferAttribute(ratio, 1));
  const inst = addCompactBatch(group, geo, { transparent: style.opacity < 1, opacity: style.opacity, side: style.shape === "disc" ? THREE.DoubleSide : THREE.FrontSide }, base, rows, col);
  const u = { value: minR };
  floorMaterial(inst.material, u);
  inst.userData.compact.floor = { ratio, u };
  inst.userData.geophysSurvey = key;
  inst.userData.ownGeometry = true;
  return { inst, ts };
}

// a point's tooltip, made when it is read (the survey's units as they are then)
export function geophysTipText(row, surveys) {
  const units = surveys?.[row._src]?.units;
  return `${row._src || "Geophysics point"}${row.line != null ? ` · line ${row.line}` : ""}${row.fid != null ? ` · fid ${row.fid}` : ""}\n${surveys?.[row._src]?.positionsOnly ? "no measured value (positions only)" : `${row.label || "value"}: ${row.value}${units ? ` ${units}` : ""}`}\n${row.x.toFixed(0)}E ${row.y.toFixed(0)}N ${row.z.toFixed(0)}Z${surveys?.[row._src]?.depthOf === "signal" ? `\n${tr("At the depth it senses: half of its signal comes from above, in uniform ground.")}` : ""}`; // #5865
}
