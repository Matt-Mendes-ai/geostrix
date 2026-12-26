// What lies under a section Report's title block, read from the drawn SVG: result boxes and their leaders, traces, hole names, end
// depths and rings, collars; and result boxes on one another. Only what shows counts (names and depths are clipped to the frame).
const attr = (tag, n) => { const m = tag.match(new RegExp(`\\s${n}="([^"]*)"`)); return m ? m[1] : null; };
const num = (tag, n) => Number(attr(tag, n));
const rectOf = (tag) => ({ x: num(tag, "x"), y: num(tag, "y"), w: num(tag, "width"), h: num(tag, "height") });
const meet = (a, b, t = 0.5) => a.x < b.x + b.w - t && b.x < a.x + a.w - t && a.y < b.y + b.h - t && b.y < a.y + a.h - t;
const along = (pts, step = 2) => pts.flatMap((p, i) => { const q = pts[i + 1]; if (!q) return [p]; const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step)); return Array.from({ length: n }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); });
const pointsOf = (tag) => (tag.startsWith("<line") ? [[num(tag, "x1"), num(tag, "y1")], [num(tag, "x2"), num(tag, "y2")]] : (attr(tag, "points") || "").split(" ").filter(Boolean).map((p) => p.split(",").map(Number)));
// -> what lies under the block, and result boxes on each other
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
  return [...out];
};
