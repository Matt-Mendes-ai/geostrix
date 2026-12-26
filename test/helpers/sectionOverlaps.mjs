// What lies under a section Report's title block, read from the drawn SVG: result boxes and their leaders, traces, hole names, end
// depths and rings, collars; result boxes on one another, a box on an end depth and a hole name on a hole name. Only what shows counts (names and
// depths are clipped to the frame).
const attr = (tag, n) => { const m = tag.match(new RegExp(`\\s${n}="([^"]*)"`)); return m ? m[1] : null; };
const num = (tag, n) => Number(attr(tag, n));
const rectOf = (tag) => ({ x: num(tag, "x"), y: num(tag, "y"), w: num(tag, "width"), h: num(tag, "height") });
const meet = (a, b, t = 0.5) => a.x < b.x + b.w - t && b.x < a.x + a.w - t && a.y < b.y + b.h - t && b.y < a.y + a.h - t;
const along = (pts, step = 2) => pts.flatMap((p, i) => { const q = pts[i + 1]; if (!q) return [p]; const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step)); return Array.from({ length: n }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); });
const pointsOf = (tag) => (tag.startsWith("<line") ? [[num(tag, "x1"), num(tag, "y1")], [num(tag, "x2"), num(tag, "y2")]] : (attr(tag, "points") || "").split(" ").filter(Boolean).map((p) => p.split(",").map(Number)));
// two four-cornered shapes share more than a hair: no side of either separates them
const meetPoly = (a, b, t = 0.8) => [a, b].every((p) => p.every((c, i) => {
  const d = p[(i + 1) % p.length], l = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1, n = [(c[1] - d[1]) / l, (d[0] - c[0]) / l];
  const span = (q) => q.map(([x, y]) => x * n[0] + y * n[1]), m = span(a), k = span(b);
  return Math.min(Math.max(...m), Math.max(...k)) - Math.max(Math.min(...m), Math.min(...k)) > t;
}));
// TASKS.csv #5802 -> { depth: end depths a result box lies on, names: pairs of hole names on each other }. A letter is reckoned at its height above
// the line and its usual width. ids: the hole names, for a drawing that does not mark them.
export const labelClashes = (svg, textScale = 1, ids = null) => {
  const fs_ = (n) => n * textScale * 1.12, at = svg.indexOf('<g data-title-block=""'), draw = at < 0 ? svg : svg.slice(0, at);
  const fr = rectOf("<rect" + svg.match(/<clipPath id="[^"]*"><rect [^>]+>/)[0].split("<rect")[1]);
  const boxes = draw.split('<g data-result-box=""').slice(1).map((g) => rectOf(g.split("</g>")[0].match(/<rect [^>]+>/)[0]));
  const depth = [];
  for (const m of draw.matchAll(/<text ([^>]*text-anchor="middle"[^>]*)>(\d[\d ]* (?:m|ft))</g)) {
    const t = `<text ${m[1]}>`, x = num(t, "x"), y = num(t, "y"), w = m[2].length * fs_(6);
    if (y > fr.y + fs_(30) && boxes.some((b) => meet(b, { x: x - w / 2, y: y - fs_(9), w, h: fs_(9) }))) depth.push(m[2]);
  }
  const names = [];
  for (const m of draw.matchAll(/<text ([^>]*transform="rotate\([^>]*)>([^<]+)</g)) {
    const t = `<text ${m[1]}>`;
    if (ids ? !ids.has(m[2]) : attr(t, "data-hole-name") == null) continue;
    const [a, cx, cy] = attr(t, "transform").slice(7, -1).split(" ").map(Number), x = num(t, "x"), y = num(t, "y"), half = (m[2].length * fs_(7)) / 2, r = (a * Math.PI) / 180;
    const corner = (u, v) => [cx + (x + u - cx) * Math.cos(r) - (y + v - cy) * Math.sin(r), cy + (x + u - cx) * Math.sin(r) + (y + v - cy) * Math.cos(r)];
    names.push({ id: m[2], at: [corner(-half, -fs_(9)), corner(half, -fs_(9)), corner(half, 0), corner(-half, 0)] });
  }
  return { depth, names: names.flatMap((a, i) => names.slice(i + 1).filter((b) => meetPoly(a.at, b.at)).map((b) => `${a.id} on ${b.id}`)) };
};
// TASKS.csv #5806 -> the result boxes' leaders: over ("A over B": A's leader runs across B's box), crossed (pairs of leaders), holes (other lines a
// leader runs across, but where its own interval is), and boxes, how many are shown
const turn = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const cuts = (a, b, c, d) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
export const leaderFaults = (svg) => {
  const at = svg.indexOf('<g data-title-block=""'), draw = at < 0 ? svg : svg.slice(0, at), groups = draw.split('<g data-result-box=""');
  const boxes = groups.slice(1).map((g) => { const own = g.split("</g>")[0]; return { id: own.match(/<text [^>]*>([^<]*)</)[1], ...rectOf(own.match(/<rect [^>]+>/)[0]), lead: pointsOf(own.match(/<(?:line|polyline) [^>]+>/)[0]) }; });
  const inside = (b, [x, y]) => x > b.x + 0.5 && x < b.x + b.w - 0.5 && y > b.y + 0.5 && y < b.y + b.h - 0.5;
  const over = boxes.flatMap((a) => boxes.filter((b) => b !== a && along(a.lead, 1).some((p) => inside(b, p))).map((b) => `${a.id} over ${b.id}`));
  const segs = (pts) => pts.slice(1).map((q, i) => [pts[i], q]);
  const meets = (a, b) => segs(a).some(([p, q]) => segs(b).some(([r, t]) => cuts(p, q, r, t)));
  const crossed = boxes.reduce((n, a, i) => n + boxes.slice(i + 1).filter((b) => meets(a.lead, b.lead)).length, 0);
  const lines = (groups[0].match(/<polyline [^>]*stroke-width="2"[^>]*>/g) || []).map(pointsOf);
  const holes = boxes.reduce((n, a) => { const own = a.lead[a.lead.length - 1]; return n + lines.filter((l) => !l.some((p, i) => i && Math.hypot(p[0] - own[0], p[1] - own[1]) < 30 && Math.abs(turn(l[i - 1], p, own)) >= 0 && fromSeg(own, l[i - 1], p) < 6) && meets(a.lead, l)).length; }, 0);
  return { over, crossed, holes, boxes: boxes.length };
};
const fromSeg = ([x, y], [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - t * dx, y - ay - t * dy); };
// -> what lies under the block, result boxes on each other, and #5802's two
export const overlaps = (svg, textScale) => {
  const out = new Set(), fs_ = (n) => n * textScale * 1.12;
  const at = svg.indexOf('<g data-title-block=""'), draw = svg.slice(0, at), rest = svg.slice(at);
  const block = rectOf(rest.match(/<rect [^>]+>/)[0]);
  const fr = rectOf(svg.match(/<clipPath id="[^"]*"><rect [^>]+>/)[0].split("<rect")[1].replace(/^/, "<rect"));
  const mv = (draw.match(/<g data-drawing="" transform="translate\(([-\d.]+) ([-\d.]+)\)"/) || [0, 0, 0]).slice(1).map(Number);
  const under = (x, y) => x + mv[0] > block.x + 0.5 && x + mv[0] < block.x + block.w - 0.5 && y + mv[1] > block.y + 0.5 && y + mv[1] < block.y + block.h - 0.5;
  const shift = (r) => ({ x: r.x + mv[0], y: r.y + mv[1], w: r.w, h: r.h });
  const inFrame = ([x, y]) => x >= fr.x && x <= fr.x + fr.w && y >= fr.y && y <= fr.y + fr.h;
  const boxes = [], groups = draw.split('<g data-result-box=""');
  for (const g of groups.slice(1)) {
    const own = g.split("</g>")[0];
    boxes.push(shift(rectOf(own.match(/<rect [^>]+>/)[0])));
    const lead = own.match(/<(?:line|polyline) [^>]+>/)[0];
    if (along(pointsOf(lead)).some(([x, y]) => under(x, y))) out.add("leader");
  }
  boxes.forEach((b, i) => { if (meet(b, block)) out.add("box"); boxes.slice(i + 1).forEach((c) => { if (meet(b, c)) out.add("box on box"); }); });
  const traceArea = groups[0];
  for (const tag of traceArea.match(/<polyline [^>]+>/g) || []) { if (attr(tag, "stroke") === "#5c6b73" || attr(tag, "data-ground") != null) continue; if (along(pointsOf(tag)).some((p) => inFrame(p) && under(...p))) { out.add("trace"); break; } }
  for (const m of draw.matchAll(/<text ([^>]*data-hole-name="[^>]*)>([^<]+)</g)) {
    const t = `<text ${m[1]}>`, [a, cx, cy] = attr(t, "transform").slice(7, -1).split(" ").map(Number), x = num(t, "x"), y = num(t, "y"), half = (m[2].length * fs_(8)) / 2, r = (a * Math.PI) / 180;
    for (let u = -half; u <= half; u += 3) for (let v = -fs_(9); v <= 0; v += 3) { const dx = x + u - cx, dy = y + v - cy; const px = cx + dx * Math.cos(r) - dy * Math.sin(r), py = cy + dx * Math.sin(r) + dy * Math.cos(r); if (inFrame([px, py]) && under(px, py)) out.add("hole name"); } // clipped to the frame
  }
  for (const m of draw.matchAll(/<text ([^>]*text-anchor="middle"[^>]*)>(\d[\d ]* (?:m|ft))</g)) {
    const t = `<text ${m[1]}>`, x = num(t, "x"), y = num(t, "y"), w = m[2].length * fs_(6.5);
    const x0 = Math.max(fr.x, x - w / 2), x1 = Math.min(fr.x + fr.w, x + w / 2), y0 = Math.max(fr.y, y - fs_(9)), y1 = Math.min(fr.y + fr.h, y + fs_(2));
    if (y > fr.y + fs_(30) && x1 > x0 && y1 > y0 && meet(shift({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }), block)) out.add("end depth");
  }
  for (const tag of draw.match(/<circle data-eoh="[^>]+>/g) || []) if (inFrame([num(tag, "cx"), num(tag, "cy")]) && under(num(tag, "cx"), num(tag, "cy"))) out.add("end ring");
  for (const m of draw.matchAll(/<path data-collar="" d="M([-\d.]+) ([-\d.]+)l/g)) if (under(+m[1], +m[2])) out.add("collar");
  const H = Number(attr(svg.slice(0, 600), "viewBox").split(" ")[3]);
  if (block.y + block.h > H + 0.5 || block.y < -0.5) out.add("block off figure");
  const clash = labelClashes(svg, textScale);
  if (clash.depth.length) out.add("box on end depth");
  if (clash.names.length) out.add("name on name");
  return [...out];
};
