// TASKS.csv #5714 — made-up sections to count result boxes on (five steep holes, twelve holes, very deep, very long), and what a drawn figure
// shows: the boxes, what each one covers, and the results listed in the title block. Nothing here is real.
import { porphyry } from "./porphyry5701.mjs";
import { densify } from "../../src/lib/sectionReport.js";

// holes along an east-west line: [distance, dip, length, [[from, to, grade], ...]]
function section(rows, lengthM) {
  const holes = [], points = [];
  rows.forEach(([x, dip, len, runs], i) => {
    const hole_id = `MU-${101 + i}`, a = (dip * Math.PI) / 180;
    holes.push({ hole_id, trace: Array.from({ length: 11 }, (_, k) => ({ x: x + (k / 10) * len * Math.cos(a), y: 0, z: 1000 - (k / 10) * len * Math.sin(a), md: (k / 10) * len })) });
    const cuts = [...new Set([0, len, ...runs.flatMap((r) => [r[0], r[1]])])].sort((p, q) => p - q);
    cuts.slice(0, -1).forEach((from, k) => {
      const to = cuts[k + 1];
      points.push({ hole_id, md: (from + to) / 2, assay: { sym: "Au", from, to, value: runs.find((r) => from >= r[0] && to <= r[1])?.[2] ?? 0.02, u: "ppm" } });
    });
  });
  return { data: { holes, points, section: { ax: 0, ay: 0, bx: lengthM, by: 0, azimuth: 90, lengthM }, bestRule: { sym: "Au", cutoff: 0.5 } }, contacts: [] };
}

export const FIGURES = {
  five: porphyry,
  twelve: () => section(Array.from({ length: 12 }, (_, i) => [40 + 75 * i, 68 + ((i * 7) % 20), 220 + ((i * 53) % 130), [[40 + ((i * 31) % 90), 52 + ((i * 31) % 90), 1.2 + ((i * 3) % 7)]]]), 960),
  deep: () => section([[40, 86, 1500, [[210, 244, 3.1], [980, 1012, 6.4]]], [110, 88, 1420, [[520, 548, 2.2]]], [180, 87, 1600, [[760, 806, 8.8], [1310, 1336, 1.9]]], [250, 85, 1380, [[1100, 1124, 4.5]]]], 300),
  long: () => section(Array.from({ length: 8 }, (_, i) => [120 + 380 * i, 60, 160 + 10 * (i % 3), [[50 + 4 * i, 66 + 4 * i, 2 + i / 2]]]), 3000),
};

const attr = (tag, name) => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
const within = (b, [x, y]) => x > b.x + 0.5 && x < b.x + b.w - 0.5 && y > b.y + 0.5 && y < b.y + b.h - 0.5;
// the points of a text's glyph box, turned as the text is
function textPoints(tag, text) {
  const size = +attr(tag, "font-size"), x = +attr(tag, "x"), y = +attr(tag, "y"), turn = attr(tag, "transform")?.match(/rotate\(([-\d.]+) ([-\d.]+) ([-\d.]+)\)/);
  const half = (text.length * size * 0.56) / 2, a = turn ? (+turn[1] * Math.PI) / 180 : 0, cx = turn ? +turn[2] : 0, cy = turn ? +turn[3] : 0;
  const out = [];
  for (let u = -half; u <= half; u += 3) for (let v = -0.7 * size; v <= 0.05 * size; v += 3) {
    const px = x + u, py = y + v;
    out.push(turn ? [cx + (px - cx) * Math.cos(a) - (py - cy) * Math.sin(a), cy + (px - cx) * Math.sin(a) + (py - cy) * Math.cos(a)] : [px, py]);
  }
  return out;
}

export function measure(svg) {
  const view = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/), W = +view[1], H = +view[2];
  const move = svg.match(/<g data-drawing=""(?: transform="translate\(([-\d.]+) ([-\d.]+)\)")?/), dx = +(move?.[1] || 0), dy = +(move?.[2] || 0);
  const boxes = [...svg.matchAll(/<g data-result-box="".*?(<rect [^>]*>).*?<text [^>]*>([^<]*)<\/text>(.*?)<\/g>/g)]
    .map((m) => ({ x: +attr(m[1], "x"), y: +attr(m[1], "y"), w: +attr(m[1], "width"), h: +attr(m[1], "height"), id: m[2], lines: [...m[3].matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map((t) => t[1]) }));
  const lines = (width) => [...svg.matchAll(new RegExp(`<polyline points="([^"]+)"[^>]*stroke-width="${width}"`, "g"))].map((m) => m[1].split(" ").map((p) => p.split(",").map(Number)));
  const holes = lines("2").flatMap((l) => densify(l, 3)), bars = [...lines("7"), ...lines("12")].flatMap((l) => densify(l, 3));
  const texts = [...svg.matchAll(/(<text [^>]*>)([^<]*)<\/text>/g)];
  const ids = new Set(boxes.map((b) => b.id));
  const names = texts.filter((t) => /^(PX|MU)-\d+$/.test(t[2]) && attr(t[1], "font-weight") === "700" && attr(t[1], "transform")).map((t) => textPoints(t[1], t[2]));
  const depths = texts.filter((t) => /^[\d ]+ (m|ft)$/.test(t[2]) && attr(t[1], "text-anchor") === "middle").map((t) => textPoints(t[1], t[2]));
  const block = svg.slice(svg.indexOf("<g data-title-block"));
  const over = (pts) => boxes.filter((b) => pts.some((p) => within(b, p))).map((b) => b.id);
  return {
    boxes, ids, view: `${W}x${H}`,
    overHole: over(holes), overName: boxes.filter((b) => names.some((n) => n.some((p) => within(b, p)))).map((b) => b.id), overDepth: boxes.filter((b) => depths.some((n) => n.some((p) => within(b, p)))).map((b) => b.id), overBar: over(bars),
    overBox: boxes.reduce((n, a, i) => n + boxes.slice(i + 1).filter((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).length, 0),
    outside: boxes.filter((b) => b.x + dx < 0 || b.y + dy < 0 || b.x + dx + b.w > W || b.y + dy + b.h > H).length,
    listed: [...block.matchAll(/>((?:PX|MU)-\d+: [^<]*)<\/text>/g)].length,
    more: +(block.match(/\+(\d+) more/)?.[1] || 0),
  };
}
