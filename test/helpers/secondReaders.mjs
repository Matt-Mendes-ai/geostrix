// TASKS.csv #6029 — second readers of the two project exports, for the tests only: written from the format descriptions (the OMF v1 layout; Mira Geoscience's geoh5 pages), sharing no code
// with lib/omf.js or lib/geoh5.js, so a mistake the writer and our own reader both make is seen. They are not another program: h5wasm is HDF5's own C library, node:zlib is zlib.
import zlib from "node:zlib";

// OMF v1 -> { name: { type, geometry: { vertices, segments, triangles }, data: { name: { location, values } } } }; mapped data as its legend's text, NaN as null
export function readOmf(bytes) {
  const b = Buffer.from(bytes);
  if (b.readUInt32BE(0) !== 0x84838281 || b.toString("latin1", 4, 14) !== "OMF-v0.9.0") throw new Error("not an OMF v1 file");
  const hex = b.toString("hex", 36, 52), root = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
  const all = JSON.parse(b.toString("utf8", Number(b.readBigUInt64LE(52))));
  const array = (id) => {
    const o = all[id];
    if (o.__class__ === "StringArray") return o.array;
    const { start, length, dtype } = o.array, raw = zlib.inflateSync(b.subarray(start, start + length)), out = [];
    for (let i = 0; i < raw.length; i += 8) out.push(dtype === "<f8" ? raw.readDoubleLE(i) : Number(raw.readBigInt64LE(i)));
    return out;
  };
  const out = {};
  for (const id of all[root].elements) {
    const e = all[id], g = all[e.geometry], data = {};
    for (const d of (e.data || []).map((k) => all[k])) {
      const v = array(d.array), text = d.__class__ === "MappedData" ? array(all[d.legends[0]].values) : null;
      if (d.name in data) throw new Error(`two fields named ${d.name}`);
      data[d.name] = { location: d.location, text: !!text, values: v.map((x) => (Number.isNaN(x) ? null : text ? text[x] : x)) };
    }
    out[e.name] = { type: e.__class__, vertices: g.vertices && array(g.vertices), segments: g.segments && array(g.segments), data };
  }
  return out;
}

// geoh5 -> { name: { type, vertices, cells, data: { name: { location, values } } } }: by the links of the tree (Root > Groups > Objects > Data), each entry's own Type; no-data as null
export async function readGeoh5(bytes) {
  const m = await import("h5wasm"), h5 = m.default || m, { FS } = await h5.ready, path = `/second_${Date.now()}_${Math.random()}.h5`;
  FS.writeFile(path, bytes);
  const f = new h5.File(path, "r"), out = {};
  const at = (n, k) => n.attrs[k]?.value, flat = (v) => (v == null ? null : Array.from(v).flat().map(Number));
  const walk = (group) => {
    const objects = group.get("Objects"), groups = group.get("Groups");
    for (const k of objects.keys()) {
      const o = objects.get(k), data = {}, ds = o.get("Data");
      for (const j of ds.keys()) {
        const d = ds.get(j), t = d.get("Type"), prim = at(t, "Primitive type"), raw = Array.from(d.get("Data").value);
        if (at(t, "Name") !== at(d, "Name")) throw new Error("an entry and its type differ in name");
        if (at(d, "Name") in data) throw new Error(`two fields named ${at(d, "Name")}`);
        const none = { Text: (v) => v === "", Float: (v) => Math.abs(v - 1.175494351e-38) < 1e-44, Integer: (v) => v === -2147483648 }[prim];
        data[at(d, "Name")] = { location: at(d, "Association"), text: prim === "Text", values: raw.map((v) => (none(v) ? null : v)) };
      }
      const keys = o.keys(), n = at(o, "Name");
      (out[n] ||= []).push({ type: at(o.get("Type"), "Name"), vertices: keys.includes("Vertices") ? flat(o.get("Vertices").value) : null, cells: keys.includes("Cells") ? flat(o.get("Cells").value) : null, data });
    }
    for (const k of groups.keys()) walk(groups.get(k));
  };
  walk(f.get("GEOSCIENCE/Root"));
  f.close(); FS.unlink(path);
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length === 1 ? v[0] : v]));
}
