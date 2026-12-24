// TASKS.csv #5543 (Matt, 2026-12-23) — Grade estimation's 'Heights from': the search measures up and down from sea level (the default), the ground, or a
// surface of the project. The blocks, volumes, tonnes and exports stay in real coordinates. lib/estimationHeights.js has the rules.
import React, { useMemo } from "react";
import { t as tr } from "../lib/i18n.js";
import { surfaceOptionLabels } from "../lib/viewer/surfaceLabels.js";
import { gridShape } from "../lib/blockReach.js";
import { heightsOfSurface, heightsOfGround, heightSurfaces, heightsRefusal, placeOnHeights, columnHeights, blocksWithoutHeight, STEEP_DEG } from "../lib/estimationHeights.js";
import { heightsPrint } from "../lib/heightsPrint.js";

// from: "" (sea level) | "ground" | "surface:<id>"; samples: every sample of the element, for the count before the run
export function useEstimationHeights({ from, surfaces, terrain, groundAt, groundSource, samples }) {
  const list = useMemo(() => heightSurfaces(surfaces), [surfaces]);
  const labels = useMemo(() => surfaceOptionLabels(list), [list]);
  const ground = groundAt && groundSource === "terrain" ? tr("Ground") : null; // a loaded terrain only: between the collars it was no better than sea level (docs/ideas/estimation-heights-proof-3.md)
  const surface = from.startsWith("surface:") ? list.find((s) => `surface:${s.id}` === from) : null;
  const name = from === "ground" ? ground : surface ? labels.get(surface.id) ?? surface.name : null;
  const at = useMemo(() => (from === "ground" && ground ? heightsOfGround(groundAt) : surface ? heightsOfSurface(surface.vertices, surface.indices) : null), [from, ground, groundAt, surface]);
  const before = useMemo(() => (at && samples?.length ? placeOnHeights(samples, at) : null), [at, samples]);
  const gone = !!from && !at;
  return {
    on: !!from, gone, name, before,
    options: [["", tr("Sea level")], ground ? ["ground", ground] : ["ground", tr("Ground (load a terrain)"), true], ...list.map((s) => [`surface:${s.id}`, labels.get(s.id) ?? s.name]), ...(gone && from !== "ground" ? [[from, tr("(removed)")]] : [])],
    print: from ? heightsPrint(from, { surfaces, terrain }) : null,
    // a run's samples and block columns on their heights -> { points, opts, member, record } or { error }; opts: what the engine takes
    place(points, bounds, cellSize) {
      const placed = placeOnHeights(points, at), columns = columnHeights(bounds, gridShape(bounds, cellSize), at), why = heightsRefusal(placed, columns), out = placed.none + placed.many;
      if (why) return { error: why === "samples" ? tr("Over half the samples have no height there.") : tr("Over half of \"{name}\" is steeper than {d}°.", { name, d: STEEP_DEG }) };
      const withOne = columns.level.length - columns.none - columns.many;
      return {
        points: placed.points, opts: { heights: { level: columns.level } }, member: (pts) => placeOnHeights(pts, at),
        // what the model keeps (params.heightsFrom), once the run's own limits are known. all: every sample; keep: those limits
        async record(all, o, keep) {
          const { lost, reached } = await blocksWithoutHeight(all, { ...o, bounds, cellSize, level: columns.level }, keep, () => new Promise((r) => setTimeout(r, 0)));
          return { from, name, print: this.print, samples: all.length, samplesLeftOut: out, ...(placed.many ? { samplesUnderAFold: placed.many } : {}), blocksWithoutHeight: lost, blocksInReach: reached, ...(columns.steep ? { steeperThan45: +(columns.steep / withOne).toFixed(3) } : {}) };
        },
        print: heightsPrint(from, { surfaces, terrain }),
      };
    },
    // the Search step's preview: one level's samples and columns, no refusal
    preview: (points, bounds, cellSize) => ({ points: placeOnHeights(points, at).points, opts: { heights: { level: columnHeights(bounds, gridShape(bounds, cellSize), at).level } } }),
  };
}

export function HeightsFromRow({ h, from, onChange, labelStyle, inputStyle }) {
  const out = h.before ? h.before.none + h.before.many : 0;
  return (
    <div data-heights-from="" style={{ marginBottom: 6, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 }}>
      <label style={labelStyle} title={tr("Keep Sea level for level or thick bodies.")}>{tr("Heights from")}
        <select value={from} onChange={(e) => onChange(e.target.value)} style={inputStyle}>{h.options.map(([v, t, off]) => <option key={v} value={v} disabled={!!off}>{t}</option>)}</select>
      </label>
      {h.on && !h.gone && <div>{from === "ground" ? tr("Only for a thin body that follows the ground.") : tr("For a thin body that bends.")}</div>}
      {h.gone && <div style={{ color: "var(--color-warn-text)" }}>{tr("That surface is gone. Choose again.")}</div>}
      {out > 0 && <div style={{ color: "var(--color-warn-text)" }} title={[...h.before.holes].slice(0, 20).join(", ")}>{tr("No height for {k} of {n} samples: left out.", { k: out.toLocaleString(), n: (out + h.before.points.length).toLocaleString() })}</div>}
    </div>
  );
}
