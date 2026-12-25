// A made-up porphyry copper (side 6's figure, TASKS.csv #5704 / #5701): five steep holes on pads about 110 m apart, a flat enriched blanket round a
// stock, section looking north-east. Nothing here is real.
export function porphyry() {
  const x0 = 448200, y0 = 7351900, az = 135, ux = Math.sin((az * Math.PI) / 180), uy = Math.cos((az * Math.PI) / 180);
  const at = (l, z, md) => ({ x: x0 + ux * l, y: y0 + uy * l, z, md });
  const gz = (l) => 3190 + 38 * Math.sin(l / 150) + 0.03 * l;
  // name, distance along, dip, way, length, mineralized runs [from, to, grade], richer parts
  const H = [["PX-101", 70, 88, 1, 260, [[96, 150, 0.42]], []], ["PX-102", 175, 75, 1, 340, [[78, 212, 0.61]], [[92, 118, 1.14]]], ["PX-103", 300, 90, 1, 400, [[64, 196, 0.74], [262, 318, 0.38]], [[70, 104, 1.32], [140, 152, 0.93]]],
    ["PX-104", 420, 72, -1, 320, [[88, 188, 0.55]], [[104, 122, 0.97]]], ["PX-105", 535, 82, -1, 240, [[118, 146, 0.34]], []]];
  const holes = H.map(([hole_id, l, dip, way, len]) => {
    const a = (dip * Math.PI) / 180, trace = [];
    for (let md = 0; md <= len; md += 10) trace.push(at(l + way * md * Math.cos(a), gz(l) - md * Math.sin(a), md));
    return { hole_id, trace, minOffset: -6, maxOffset: 8 };
  });
  const points = H.flatMap(([hole_id, , , , len, runs, inc]) => {
    const cuts = [...new Set([0, len, ...runs.flatMap((r) => [r[0], r[1]]), ...inc.flatMap((r) => [r[0], r[1]])])].sort((p, q) => p - q);
    return cuts.slice(0, -1).map((from, k) => {
      const to = cuts[k + 1], value = inc.find((q) => from >= q[0] && to <= q[1])?.[2] ?? runs.find((q) => from >= q[0] && to <= q[1])?.[2] ?? 0.06;
      return { hole_id, md: (from + to) / 2, assay: { sym: "Cu", from, to, value, u: "%" } };
    });
  });
  const C = (id, unit, pts, kind = "contact", more = {}) => ({ id, unit, color: "#8c93a6", kind, points: pts.map(([l, z]) => { const p = at(l, z, 0); return { x: p.x, y: p.y, z }; }), ...more });
  const contacts = [C("g", "Colluvium", [0, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600].map((l) => [l, gz(l)])), C("c", "Leached cap", [0, 100, 200, 300, 400, 500, 600].map((l) => [l, gz(l) - 22])),
    C("e", "Enriched zone", [[0, 3128], [120, 3140], [240, 3156], [360, 3150], [480, 3132], [600, 3124]]), C("a", "Andesite", [[0, 3056], [130, 3050], [250, 3034], [370, 3040], [480, 3062], [600, 3070]], "contact", { inferred: true }),
    C("p", "Porphyry", [[262, 3150], [318, 3158], [352, 3090], [368, 2900], [238, 2900], [244, 3070]], "outline")];
  const data = {
    section: { id: "demo", ax: x0, ay: y0, bx: x0 + ux * 600, by: y0 + uy * 600, azimuth: az, corridor: 50 }, title: "Section demo", holes, points,
    bestRule: { sym: "Cu", cutoff: 0.3, includeCutoff: "0.8", dilution: 4, minLength: 0 },
    elevationProfile: Array.from({ length: 31 }, (_, i) => ({ d: i * 20, z: gz(i * 20) })), elevationProfileWide: Array.from({ length: 91 }, (_, i) => ({ d: (i - 30) * 20, z: gz((i - 30) * 20) })),
    project: { epsg: 32719, name: "MADE-UP PORPHYRY" },
  };
  return { data, contacts };
}

// four holes dipping east, 65 m apart, with a steep outline through the middle and one filling the right: the longer they are, the more the placer
// has to search (the heaviest of the made-up figures)
export function fourHoles(dipDeg = 65, lens = [300, 320, 310, 280]) {
  const holes = [], points = [];
  lens.forEach((len, i) => {
    const hole_id = `MU-0${i + 1}`, x = 30 + 65 * i, dip = (dipDeg * Math.PI) / 180;
    holes.push({ hole_id, trace: [0, 0.25, 0.5, 0.75, 1].map((f) => ({ x: x + f * len * Math.cos(dip), y: 0, z: 400 - f * len * Math.sin(dip), md: f * len })) });
    const zones = [[40 + 6 * i, 6], [100 + 4 * i, 8], ...(i === 1 ? [[150, 4]] : [])];
    for (let m = 0; m < len - 2; m += 2) points.push({ hole_id, assay: { sym: "Au", from: m, to: m + 2, value: zones.some(([a, w]) => m >= a && m < a + w) ? 5 + i / 10 : 0.05, u: "ppm" } });
  });
  const ring = (xy) => xy.map(([x, z]) => ({ x, y: 0, z }));
  const contacts = [{ id: "d", unit: "DYKE", kind: "outline", points: ring([[140, 410], [180, 410], [235, 150], [195, 150]]) }, { id: "g", unit: "GRD", kind: "outline", points: ring([[235, 410], [350, 410], [350, 150], [255, 150]]) }];
  return { data: { holes, points, section: { ax: 0, ay: 0, bx: 340, by: 0, azimuth: 90, lengthM: 340 }, bestRule: { sym: "Au", cutoff: 0.5 } }, contacts };
}
