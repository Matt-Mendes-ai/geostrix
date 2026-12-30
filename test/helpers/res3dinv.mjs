// a made-up Res3DInv .inv: its blocks, then a resistivity (and IP) model per iteration
export function makeInv({ xs, ys, depths, value, iterations = 2, ip = true, model = true }) {
  const L = ["Synthetic 3D IP survey", String(xs.length), String(ys.length), "Nonuniform grid", "X-location of grid-lines", xs.join(" "), "Y-location of grid-lines", ys.join(" "), "11", "0",
    "Type of data (0=apparent resistivity,1=resistance)", "0", "2"];
  if (ip) L.push("IP present", "Chargeability", "mV/V", "0.500 1.100");
  L.push(`3 ${xs[0]} ${ys[0]} ${xs[1]} ${ys[1]} ${xs[2]} ${ys[1]} 120.5 4.2`, `3 ${xs[0]} ${ys[0]} ${xs[2]} ${ys[1]} ${xs[3] ?? xs[2]} ${ys[1]} 98.1 3.9`);
  if (!model) return L.join("\r\n") + "\r\n";
  const nbx = xs.length - 1, nby = ys.length - 1;
  L.push(String(depths.length - 1), depths.map((d) => d.toFixed(4)).join(" "), "Coordinates of blocks");
  for (let k = 0; k < depths.length - 1; k++) {
    L.push(`Layer ${k + 1}`, `${nbx}  ${nby}`);
    let b = 1;
    for (let j = 0; j < nby; j++) for (let i = 0; i < nbx; i++) {
      L.push(`Block ${b++}`);
      for (const z of [depths[k], depths[k + 1]]) for (const [x, y] of [[xs[i], ys[j]], [xs[i], ys[j + 1]], [xs[i + 1], ys[j + 1]], [xs[i + 1], ys[j]]]) L.push(`${x.toFixed(4)}  ${y.toFixed(4)}  ${z.toFixed(4)}`);
    }
  }
  for (let it = 1; it <= iterations; it++) {
    for (const kind of ip ? ["res", "ip"] : ["res"]) {
      L.push(kind === "res" ? "MODEL" : "IP MODEL");
      for (let k = 0; k < depths.length - 1; k++) {
        L.push(`LAYER ${k + 1}`);
        for (let j = 0; j < nby; j++) L.push(Array.from({ length: nbx }, (_, i) => value(kind, i, j, k, it).toFixed(3)).join("     "));
      }
    }
    L.push("CALCULATED APPARENT RESISTIVITY", "120.0", "98.0");
  }
  L.push("Iteration 1 - Time taken in seconds 1.00, Abs. error 5.0", "RES3DINV ver. 2.16.79");
  return L.join("\r\n") + "\r\n";
}
