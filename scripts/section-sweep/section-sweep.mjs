// The section Report sweep (TASKS.csv #5793 / #5794 / #5802): every drill pad and every hole with 3+ holes in its corridor, on seven bundled
// samples, every title-block place, call-outs and table, screen and print; counts of what lies under the block, box on box, box on an end depth,
// name on name, a leader over a box, outside the drawing and a cut credit, beside an older version; and totals (TASKS.csv #5806) of the leaders over
// boxes, crossing and over holes, the boxes shown, the drawing's area and the time and places tried to lay out. One process, about 10 minutes.
// From the app folder:
//   git archive v0.2.43 src package.json | tar -x -C <old>;  OLD=<old> node scripts/section-sweep/section-sweep.mjs
// APP: the app folder; OLD: the older one; OUT: where worse.txt goes (the older folder); ONLY: a regex of section ids; SAVED: a section's saved
// props ({ data, contacts }) to draw as well; LIST: a count's name, to print every new drawing that has it;
// NOWROOT: a folder whose src/ is drawn as the new version; SAME=1: the old version is drawn in every title-block place and mode too, so that each
// row has its own "old" beside it (twice as long), and a drawing with fewer boxes counts as worse.
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
import { labelClashes, leaderFaults } from "../../test/helpers/sectionOverlaps.mjs";
if (!process.env.OLD) throw new Error("OLD=<folder of an older version> is needed");
const W = path.resolve(process.env.APP || "."), OLD = path.resolve(process.env.OLD), OUT = path.resolve(process.env.OUT || OLD), req = createRequire(path.join(W, "package.json"));
const RULES = { wa_gold: ["Au_ppm", "Au", 0.5, "5", "g/t"], wa_wallaby: ["Au_ppm", "Au", 0.5, "5", "g/t"], yk_macpass: ["Zn_pct", "Zn", 3, "10", "%"], wa_iron: ["Fe_pct", "Fe", 55, "60", "%"], gsq_cloncurry: ["Cu (ppm)", "Cu", 1000, "5000", "ppm"], wa_uranium: ["U_ppm", "U", 200, "1000", "ppm"], wa_zinc_copper: ["Zn_ppm", "Zn", 1000, "10000", "ppm"] };
const csv = (f) => { const [h, ...rows] = fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean).map((l) => l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)); return rows.map((r) => Object.fromEntries(h.map((k, i) => [k.trim(), r[i]]))); };
const sections = (mod) => {
  const all = [];
  for (const [name, [col, sym, cutoff, inc, u]] of Object.entries(RULES)) {
    const dir = path.join(W, "sample_data", name), collars = csv(path.join(dir, "collars.csv")).map((c) => ({ ...c, x: +c.x, y: +c.y, z: +c.z || 0 }));
    const surveys = Map.groupBy(csv(path.join(dir, "survey.csv")), (r) => r.hole_id), assays = Map.groupBy(csv(path.join(dir, "assays.csv")), (r) => r.hole_id);
    // the samples write down as a negative dip; the app flips it on import, so the sweep does too (without this every hole was drawn going up)
    const stations = [...surveys.values()].flat(), down = stations.filter((r) => +r.dip < 0).length > stations.length / 2 ? -1 : 1;
    const traces = new Map(collars.map((c) => [c.hole_id, mod.desurveyHole(c, (surveys.get(c.hole_id) || []).map((r) => ({ depth: +r.depth, azimuth: +(r.azimuth ?? r.azimuth_true ?? r.azimuth_grid), dip: down * +r.dip })))]));
    const boxOf = new Map(collars.map((c) => { const t = traces.get(c.hole_id); return [c.hole_id, [Math.min(...t.map((p) => p.x)), Math.max(...t.map((p) => p.x)), Math.min(...t.map((p) => p.y)), Math.max(...t.map((p) => p.y))]]; }));
    const seen = new Set();
    const add = (kind, o, pad) => {
      const ends = pad.map((c) => traces.get(c.hole_id)).filter((t) => t.length > 1).map((t) => [t.at(-1).x - o.x, t.at(-1).y - o.y]);
      if (!ends.length) return;
      const sxx = ends.reduce((a, [x]) => a + x * x, 0), syy = ends.reduce((a, [, y]) => a + y * y, 0), sxy = ends.reduce((a, [x, y]) => a + x * y, 0);
      const th = 0.5 * Math.atan2(2 * sxy, sxx - syy); let ux = Math.cos(th), uy = Math.sin(th);
      if (ux < 0) { ux = -ux; uy = -uy; }
      const along = (p) => (p.x - o.x) * ux + (p.y - o.y) * uy, off = (p) => Math.abs((p.x - o.x) * uy - (p.y - o.y) * ux);
      const reach = [0, ...pad.flatMap((c) => traces.get(c.hole_id).map(along))], lo = Math.min(...reach) - 20, hi = Math.max(...reach) + 20;
      const x0 = o.x + Math.min(ux * lo, ux * hi) - 25, x1 = o.x + Math.max(ux * lo, ux * hi) + 25, y0 = o.y + Math.min(uy * lo, uy * hi) - 25, y1 = o.y + Math.max(uy * lo, uy * hi) + 25;
      const inside = collars.filter((c) => { const b = boxOf.get(c.hole_id); if (b[0] > x1 || b[1] < x0 || b[2] > y1 || b[3] < y0) return false; const t = traces.get(c.hole_id); return t.length > 1 && t.filter((p) => off(p) <= 25 && along(p) >= lo && along(p) <= hi).length > t.length / 2; });
      const azimuth = ((Math.atan2(ux, uy) * 180) / Math.PI + 360) % 360, key = `${inside.map((c) => c.hole_id).join()}|${Math.round(azimuth / 5)}`;
      if (!inside.length || seen.has(key)) return; seen.add(key);
      const holes = inside.map((c) => ({ hole_id: c.hole_id, minOffset: -3, maxOffset: 3, trace: traces.get(c.hole_id) }));
      const points = inside.flatMap((c) => (assays.get(c.hole_id) || []).map((a) => ({ hole_id: c.hole_id, md: (+a.from + +a.to) / 2, assay: { sym, from: +a.from, to: +a.to, value: a[col] === "" ? null : +a[col], u } })).filter((p) => Number.isFinite(p.assay.value)));
      all.push({ id: `${kind} ${name} ${o.hole_id}`, name, data: { holes, points, section: { id: "p", ax: o.x + ux * lo, ay: o.y + uy * lo, bx: o.x + ux * hi, by: o.y + uy * hi, azimuth, lengthM: hi - lo, corridor: 25 }, title: name, bestRule: { sym, cutoff, includeCutoff: inc, dilution: 2, minLength: 0 }, project: { epsg: +o.epsg, name: `${name} ${o.hole_id}` }, contacts: [], labels: {} } });
    };
    const pads = [];
    for (const c of collars) { const p = pads.find((q) => Math.hypot(c.x - q[0].x, c.y - q[0].y, c.z - q[0].z) <= 8); if (p) p.push(c); else pads.push([c]); }
    for (const pad of pads.filter((p) => p.length >= 3)) add("pad", pad[0], pad);
    for (const c of collars) add("hole", c, [c]);
  }
  if (process.env.SAVED) { // a section seen on screen, as it was drawn
    const saved = JSON.parse(fs.readFileSync(process.env.SAVED, "utf8"));
    all.push({ id: "live saved section", name: "wa_wallaby", data: saved.data, contacts: saved.contacts });
  }
  return all;
};

const bundle = async (root, name) => { const out = path.join(W, "node_modules", ".cache", `sweep-${name}.mjs`); await req("esbuild").build({ stdin: { contents: `import React from "react"; import { renderToStaticMarkup } from "react-dom/server"; import X from "./src/components/SectionReport.jsx"; export const draw = (data, more) => renderToStaticMarkup(React.createElement(X, { data, svgRef: null, contacts: [], labels: {}, textScale: 1, ...more })); import * as R from "./src/lib/sectionReport.js"; export const stats = R["layout" + "Stats"] || { tried: 0 };`, resolveDir: root, loader: "js" }, bundle: true, format: "esm", platform: "node", outfile: out, nodePaths: [path.join(W, "node_modules")], loader: { ".js": "jsx" }, define: { "import.meta.env.DEV": "false" }, external: ["react", "react-dom", "react-dom/server"], logLevel: "error" }); return import(pathToFileURL(out).href); };
const now = await bundle(process.env.NOWROOT || W, "now"), old = await bundle(OLD, "v0243");
await req("esbuild").build({ stdin: { contents: `export { desurveyHole } from "./src/lib/desurvey.js"; export { SAMPLE_CREDITS } from "./src/lib/sampleCreditLines.js";`, resolveDir: W, loader: "js" }, bundle: true, format: "esm", platform: "node", outfile: path.join(W, "node_modules", ".cache", "sweep-mods.mjs"), logLevel: "error" });
const mods = await import(pathToFileURL(path.join(W, "node_modules/.cache/sweep-mods.mjs")).href);
const all = sections(mods).filter((s) => s.id.startsWith("pad") || s.id.startsWith("live") || s.data.holes.length >= 3);

const attr = (tag, n) => { const m = tag.match(new RegExp(`\\s${n}="([^"]*)"`)); return m ? m[1] : null; };
const num = (tag, n) => Number(attr(tag, n));
const rectOf = (tag) => ({ x: num(tag, "x"), y: num(tag, "y"), w: num(tag, "width"), h: num(tag, "height") });
const meet = (a, b, t = 0.5) => a.x < b.x + b.w - t && b.x < a.x + a.w - t && a.y < b.y + b.h - t && b.y < a.y + a.h - t;
const along = (pts) => pts.flatMap((p, i) => { const q = pts[i + 1]; if (!q) return [p]; const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2)); return Array.from({ length: n }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); });
const pointsOf = (tag) => (tag.startsWith("<line") ? [[num(tag, "x1"), num(tag, "y1")], [num(tag, "x2"), num(tag, "y2")]] : (attr(tag, "points") || "").split(" ").filter(Boolean).map((p) => p.split(",").map(Number)));
const plain = (s) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s/g, "");
const CATS = ["block/box", "block/leader", "block/name or depth", "block/intercept", "box/box", "leader/box", "box/end depth", "name/name", "outside drawing", "credit missing or cut"];
const counts = (svg, k, ids, credit) => {
  const out = new Set(), fs_ = (n) => n * k * 1.12;
  const at = svg.indexOf('<g data-title-block=""'), draw = svg.slice(0, at), rest = svg.slice(at);
  const block = rectOf(rest.match(/<rect [^>]+>/)[0]);
  const [, , VW, VH] = svg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
  const fr = rectOf("<rect" + svg.match(/<clipPath id="[^"]*"><rect [^>]+>/)[0].split("<rect")[1]);
  const mv = (draw.match(/<g data-drawing="" transform="translate\(([-\d.]+) ([-\d.]+)\)"/) || [0, 0, 0]).slice(1).map(Number);
  const inFrame = (x, y) => x >= fr.x && x <= fr.x + fr.w && y >= fr.y && y <= fr.y + fr.h;
  const under = (x, y) => x + mv[0] > block.x + 0.5 && x + mv[0] < block.x + block.w - 0.5 && y + mv[1] > block.y + 0.5 && y + mv[1] < block.y + block.h - 0.5;
  const shift = (r) => ({ x: r.x + mv[0], y: r.y + mv[1], w: r.w, h: r.h });
  const outside = (r) => r.x < -0.5 || r.y < -0.5 || r.x + r.w > VW + 0.5 || r.y + r.h > VH + 0.5;
  if (outside(block)) out.add("outside drawing");
  const boxes = [];
  for (const g of draw.split('<g data-result-box=""').slice(1)) {
    const own = g.split("</g>")[0], box = shift(rectOf(own.match(/<rect [^>]+>/)[0])), lead = along(pointsOf(own.match(/<(?:line|polyline) [^>]+>/)[0]));
    boxes.push(box);
    if (lead.some(([x, y]) => under(x, y))) out.add("block/leader");
    if (outside(box) || lead.some(([x, y]) => outside({ x: x + mv[0], y: y + mv[1], w: 0, h: 0 }))) out.add("outside drawing");
  }
  boxes.forEach((b, i) => { if (meet(b, block)) out.add("block/box"); if (boxes.slice(i + 1).some((c) => meet(b, c))) out.add("box/box"); });
  for (const g of draw.split('data-intercept=""').slice(1)) {
    const own = g.split(/<g data-result-box|<circle|<path|<text|<rect/)[0];
    if ((own.match(/<polyline [^>]+>/g) || []).some((tag) => along(pointsOf(tag)).some(([x, y]) => inFrame(x, y) && under(x, y)))) out.add("block/intercept");
  }
  const clipped = (r) => { const x0 = Math.max(fr.x, r.x), x1 = Math.min(fr.x + fr.w, r.x + r.w), y0 = Math.max(fr.y, r.y), y1 = Math.min(fr.y + fr.h, r.y + r.h); return x1 > x0 && y1 > y0 && meet(shift({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }), block); };
  for (const m of draw.matchAll(/<text ([^>]*transform="rotate\([^>]*)>([^<]+)</g)) {
    if (!ids.has(m[2])) continue;
    const t = `<text ${m[1]}>`, [a, cx, cy] = attr(t, "transform").slice(7, -1).split(" ").map(Number), x = num(t, "x"), y = num(t, "y"), half = (m[2].length * fs_(8)) / 2, r = (a * Math.PI) / 180;
    for (let u = -half; u <= half; u += 3) for (let v = -fs_(9); v <= 0; v += 3) { const dx = x + u - cx, dy = y + v - cy, px = cx + dx * Math.cos(r) - dy * Math.sin(r), py = cy + dx * Math.sin(r) + dy * Math.cos(r); if (inFrame(px, py) && under(px, py)) out.add("block/name or depth"); }
  }
  for (const m of draw.matchAll(/<text ([^>]*text-anchor="middle"[^>]*)>(\d[\d ]* (?:m|ft))</g)) {
    const t = `<text ${m[1]}>`, x = num(t, "x"), y = num(t, "y"), w = m[2].length * fs_(6.5);
    if (y > fr.y + fs_(30) && clipped({ x: x - w / 2, y: y - fs_(9), w, h: fs_(11) })) out.add("block/name or depth");
  }
  const clash = labelClashes(svg, k, ids);
  if (clash.depth.length) out.add("box/end depth");
  if (clash.names.length) out.add("name/name");
  if (leaderFaults(svg).over.length) out.add("leader/box");
  if (credit) {
    const lines = [...rest.matchAll(/<text ([^>]*)>([^<]*)</g)].map((m) => ({ tag: `<text ${m[1]}>`, s: plain(m[2]) }));
    let want = plain(credit); const used = [];
    for (const l of lines) if (l.s && want.startsWith(l.s) && l.s.length > 8) { want = want.slice(l.s.length); used.push(l); } else if (used.length && l.s && want.startsWith(l.s)) { want = want.slice(l.s.length); used.push(l); }
    if (want || used.some((l) => { const x = num(l.tag, "x"), y = num(l.tag, "y"); return !(x >= block.x - 0.5 && x <= block.x + block.w && y > block.y && y <= block.y + block.h); })) out.add("credit missing or cut");
  }
  return out;
};

const SIZES = [["screen", {}], ["print", { printing: true, textScale: 1.629 }]], MODES = [["callouts", {}], ["table", { results: "table" }]];
const table = {}, totals = {}, worse = [], failed = [];
const SUMS = ["over boxes", "crossing", "over holes", "boxes", "area (Mpx)", "ms", "places tried"];
// a drawing, its counts, and the sums of its row
const measured = (mod, key, data, more, k, ids, credit) => {
  const t = performance.now(), before = mod.stats.tried, svg = mod.draw(data, more), ms = performance.now() - t;
  const set = counts(svg, k, ids, credit), f = leaderFaults(svg), [, , w, h] = svg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
  const row = (totals[key] ||= Object.fromEntries(SUMS.map((c) => [c, 0])));
  [f.over.length, f.crossed, f.holes, f.boxes, (w * h) / 1e6, ms, mod.stats.tried - before].forEach((v, i) => { row[SUMS[i]] += v; });
  tally(key, set);
  set.boxes = f.boxes;
  return set;
};
const tally = (key, set) => { const row = (table[key] ||= { drawings: 0, ...Object.fromEntries(CATS.map((c) => [c, 0])) }); row.drawings++; for (const c of set) row[c]++; };
const oldBy = new Map();
const show = (title) => { console.log(`\n== ${title}`); console.log(["", "drawings", ...CATS].join(" | ")); for (const [k, r] of Object.entries(table)) console.log([k, r.drawings, ...CATS.map((c) => r[c])].join(" | ")); console.log(["totals", ...SUMS].join(" | ")); for (const [k, r] of Object.entries(totals)) console.log([k, ...SUMS.map((c) => Math.round(r[c] * 10) / 10)].join(" | ")); console.log("worse than the old version:", worse.length); };
const t0 = Date.now();
if (process.env.ONLY) all.splice(0, all.length, ...all.filter((s) => new RegExp(process.env.ONLY).test(s.id)));
for (const places of [["section"], ["below", "above", "left", "right"]]) {
  for (const s of all) {
    const credit = mods.SAMPLE_CREDITS[s.name] || "", ids = new Set(s.data.holes.map((h) => h.hole_id)), data = { ...s.data, project: { ...s.data.project, dataCredit: credit } };
    for (const [size, sz] of SIZES) {
      const base = { ...sz, contacts: s.contacts || [] };
      try {
        const key = `${s.id}|${size}`;
        if (!process.env.SAME && !oldBy.has(key)) oldBy.set(key, measured(old, `old ${size}`, data, base, sz.textScale || 1, ids, credit));
        for (const place of places) for (const [mode, md] of MODES) {
          const more = { ...base, labels: { block: place, offsets: {}, ...md } };
          if (process.env.SAME) oldBy.set(key, measured(old, `old ${place} ${size} ${mode}`, data, more, sz.textScale || 1, ids, credit));
          const set = measured(now, `new ${place} ${size} ${mode}`, data, more, sz.textScale || 1, ids, credit);
          if (process.env.LIST && set.has(process.env.LIST)) console.log("has", process.env.LIST, `${s.id} | ${place} ${size} ${mode}`);
          const extra = [...set].filter((c) => !oldBy.get(key).has(c));
          if (process.env.SAME && set.boxes < oldBy.get(key).boxes) extra.push(`fewer boxes (${oldBy.get(key).boxes} -> ${set.boxes})`); // only where old and new were drawn alike
          if (extra.length) worse.push(`${s.id} | ${place} ${size} ${mode}: ${extra.join(", ")}`);
        }
      } catch (e) { failed.push(`${s.id} ${size}: ${e.message}`); }
    }
  }
  show(`${places.join(", ")} (${Math.round((Date.now() - t0) / 1000)} s)`);
  fs.writeFileSync(path.join(OUT, "worse.txt"), worse.join("\n"));
}
console.log("sections", all.length, "failed", failed.length, failed.slice(0, 3));
