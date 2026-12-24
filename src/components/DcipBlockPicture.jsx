// TASKS.csv #5601 — a 3D DC / IP result had no picture of its model in the pane: a plan and an east-west section through the block
// where the model is most anomalous (lowest resistivity, highest chargeability) among the cells the data see, in the model's colours.
import React from "react";
import { colorForVoxelValue } from "../lib/layers.js";
import { t as tr } from "../lib/i18n.js";

const W = 240;

// h, v: the two axes drawn (v up); at, key: the slice
function Slice({ model, h, v, at, key_, label }) {
  const cells = model.cells.filter((c) => Math.abs(c[key_] - at) < c[`d${key_}`] / 2 + 1e-6);
  if (!cells.length) return null;
  let h0 = Infinity, h1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const c of cells) {
    h0 = Math.min(h0, c[h] - c[`d${h}`] / 2); h1 = Math.max(h1, c[h] + c[`d${h}`] / 2);
    v0 = Math.min(v0, c[v] - c[`d${v}`] / 2); v1 = Math.max(v1, c[v] + c[`d${v}`] / 2);
  }
  const s = W / (h1 - h0), H = (v1 - v0) * s;
  return (
    <figure style={{ margin: "6px 0 0" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", maxHeight: 260 }} role="img" aria-label={label} dir="ltr">
        {cells.map((c, i) => <rect key={i} x={(c[h] - c[`d${h}`] / 2 - h0) * s} y={(v1 - c[v] - c[`d${v}`] / 2) * s} width={c[`d${h}`] * s + 0.3} height={c[`d${v}`] * s + 0.3} fill={colorForVoxelValue(model, c.value)} />)}
      </svg>
      <figcaption style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{label}</figcaption>
    </figure>
  );
}

// a 3D run's models (lib/dcip3d.js voxel3dModels) -> the picture's props for its resistivity, or null
export function pictureOf(made) {
  const of = made.filter((m) => m.field === "resistivity"), pick = (kind) => of.find((m) => m.kind === kind)?.model;
  const model = pick("extrapolated") || pick("observed");
  return model ? { model, seen: pick("observed") || model, low: true } : null;
}

// model: the block drawn; seen: the cells the data see (the Observed model when made), whose extreme places the slices
export default function BlockPicture({ model, seen = model, low = false }) {
  if (!model?.cells?.length) return null;
  let best = null;
  for (const c of (seen?.cells?.length ? seen : model).cells) if (!best || (low ? c.value < best.value : c.value > best.value)) best = c;
  return (
    <div>
      <Slice model={model} h="x" v="y" key_="z" at={best.z} label={tr("Plan at elevation {z} m", { z: Math.round(best.z).toLocaleString() })} />
      <Slice model={model} h="x" v="z" key_="y" at={best.y} label={tr("West–east section, northing {y}", { y: Math.round(best.y).toLocaleString() })} />
    </div>
  );
}
