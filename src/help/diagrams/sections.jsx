// TASKS.csv #4344 / #4346 / #4446 / #4450 (the manual review, 2026-12-11) — drawn figures for the section pages: one section line in plan with its four numbers, the section window's controls, a 3D slice's slab
// and level, and parallel sections with their width. TASKS.csv #5206 (the figure standard, docs/figure-standard.md): drawn from the shared figure tokens (figureStyle.js: roles with light and dark values,
// 1 / 1.5 / 2.5 px lines, 14 px labels, tabular numerals); the chosen range (the buffer, the slab) is an amber band WITH its own boundary line; a hole that is in is a filled dot and one that is out an open
// dot, each named in the key; the section line is the one heavy line. Labels are tr() keys of a few words, and the SVG sits in a dir="ltr" box so it never mirrors.
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { FIG, line, band, panel, label, note, rad, WEIGHT } from "./figureStyle.js";
import { FigFrame, Arrow, NorthArrow, Dot, Badge } from "./figureParts.jsx";

// one section line in plan: its centre, its azimuth from north, its length, and the buffer either side; holes outside the buffer are open dots. Numbered badges on the drawing, the words in the key under it
function SectionLine() {
  const cx = 150, cy = 118, az = 40, half = 80, buf = 28;
  const u = [Math.sin(rad(az)), -Math.cos(rad(az))], v = [Math.cos(rad(az)), Math.sin(rad(az))];
  const at = (t, s) => [cx + t * u[0] + s * v[0], cy + t * u[1] + s * v[1]];
  const holes = [[-64, -14], [-46, 12], [-36, -24], [-40, 44], [28, 20], [44, -12], [62, 8], [36, -50], [14, 56]];
  const [ax, ay] = at(-half, 0), [bx, by] = at(half, 0);
  const r = 26, arc = `M${cx} ${cy - r} A${r} ${r} 0 0 1 ${cx + r * Math.sin(rad(az))} ${cy - r * Math.cos(rad(az))}`;
  const [l1, l2] = [at(-half, -buf - 18), at(half, -buf - 18)], lm = at(0, -buf - 18), [b1, b2] = [at(-half - 18, -buf), at(-half - 18, buf)], [w1, w2] = [at(40, buf + 52), at(40, buf + 20)];
  return (
    <FigFrame viewBox="0 0 340 236" keyItems={[[1, tr("Section line")], [2, tr("Azimuth")], [3, tr("Centre")], [4, tr("Length")], [5, tr("Buffer")], [6, tr("You look this way")], ["in", tr("Inside the buffer")], ["out", tr("Outside the buffer")]]}>
      <g transform={`rotate(${az - 90} ${cx} ${cy})`}><rect x={cx - half} y={cy - buf} width={half * 2} height={buf * 2} style={band} /></g>
      {holes.map(([t, s], i) => { const [x, y] = at(t, s); return <Dot key={i} x={x} y={y} inside={Math.abs(s) <= buf} />; })}
      <line x1={ax} y1={ay} x2={bx} y2={by} style={line.focus} />
      <Badge x={bx + 12} y={by - 8} n={1} />
      <line x1={cx} y1={cy} x2={cx} y2={cy - r - 10} style={line.axis} />
      <path d={arc} fill="none" style={line.boundary} />
      <Badge x={cx - 14} y={cy - r - 14} n={2} />
      <g style={line.focus}><line x1={cx - 5} y1={cy} x2={cx + 5} y2={cy} /><line x1={cx} y1={cy - 5} x2={cx} y2={cy + 5} /></g>
      <Badge x={cx - 6} y={cy + 20} n={3} />
      <Arrow x1={l1[0]} y1={l1[1]} x2={l2[0]} y2={l2[1]} color={FIG.ink} both />
      <Badge x={lm[0] - 12} y={lm[1] - 12} n={4} />
      <Arrow x1={b1[0]} y1={b1[1]} x2={b2[0]} y2={b2[1]} color={FIG.ink} both />
      <Badge x={b2[0] - 8} y={b2[1] + 16} n={5} />
      <Arrow x1={w1[0]} y1={w1[1]} x2={w2[0]} y2={w2[1]} color={FIG.ink} />
      <Badge x={w1[0] + 14} y={w1[1] + 2} n={6} />
      <NorthArrow x={312} y={34} />
    </FigFrame>
  );
}

// parallel sections: the azimuth they run along, the width between them, each one's buffer half the width so the bands meet
function FenceLines() {
  const az = 20, cx = 150, cy = 132, W = 38, n = 5, H = 78;
  const u = [Math.sin(rad(az)), -Math.cos(rad(az))], v = [Math.cos(rad(az)), Math.sin(rad(az))];
  const at = (t, s) => [cx + t * u[0] + s * v[0], cy + t * u[1] + s * v[1]];
  const offs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * W);
  const holes = [[-52, -68], [-14, -54], [32, -38], [-56, -24], [-8, -12], [46, -4], [-36, 12], [16, 14], [58, 24], [-12, 42], [26, 48], [-54, 54], [68, 42]];
  const P = at(H, 0), r = 26, arc = `M${P[0]} ${P[1] - r} A${r} ${r} 0 0 1 ${P[0] + r * Math.sin(rad(az))} ${P[1] - r * Math.cos(rad(az))}`;
  const [x1, y1] = at(-H - 16, offs[1]), [x2, y2] = at(-H - 16, offs[2]);
  return (
    <FigFrame viewBox="0 0 340 250" keyItems={[[1, tr("Azimuth")], [2, tr("Width")], ["band", tr("Each section's buffer is half the width: no gaps")]]}>
      <g transform={`rotate(${az} ${cx} ${cy})`}>
        {offs.map((s, i) => <rect key={i} x={cx + s - W / 2} y={cy - H} width={W} height={H * 2} style={{ ...band, fillOpacity: i % 2 ? 0.55 : 1 }} />)}
        {offs.map((s, i) => <line key={`l${i}`} x1={cx + s} y1={cy - H} x2={cx + s} y2={cy + H} style={line.focus} />)}
      </g>
      {holes.map(([t, s], i) => { const [x, y] = at(t, s); return <Dot key={i} x={x} y={y} />; })}
      <line x1={P[0]} y1={P[1]} x2={P[0]} y2={P[1] - r - 10} style={line.axis} />
      <path d={arc} fill="none" style={line.boundary} />
      <Badge x={P[0] - 14} y={P[1] - r - 14} n={1} />
      <Arrow x1={x1} y1={y1} x2={x2} y2={y2} color={FIG.ink} both />
      <Badge x={(x1 + x2) / 2 - 4} y={(y1 + y2) / 2 + 20} n={2} />
      <NorthArrow x={312} y={34} />
    </FigFrame>
  );
}

// 3D slice: in plan a slab across the holes (its azimuth, its thickness, its place along the slider); and a level cut through the holes seen from the side
function SlabPlan() {
  const cx = 150, cy = 112, az = 45, T = 28;
  const u = [Math.sin(rad(az)), -Math.cos(rad(az))], v = [Math.cos(rad(az)), Math.sin(rad(az))];
  const at = (t, s) => [cx + t * u[0] + s * v[0], cy + t * u[1] + s * v[1]];
  const holes = [[-58, -44], [-40, 4], [-52, 28], [-24, -38], [24, 20], [34, -6], [30, 44], [48, -32], [60, 12], [-30, 52], [8, 60]];
  const [bx, by] = at(0, 66), [px, py] = at(0, 0);
  const r = 28, arc = `M${cx} ${cy - r} A${r} ${r} 0 0 1 ${cx + r * Math.sin(rad(az))} ${cy - r * Math.cos(rad(az))}`;
  const [t1, t2] = [at(-84, -T / 2 - 12), at(-84, T / 2 - 12)];
  return (
    <FigFrame viewBox="0 0 430 226" keyItems={[[1, tr("Az")], [2, tr("Thickness")], [3, tr("Position")], [4, tr("Level plan")], ["band", tr("Plan: the slab kept")], [line.inferred, tr("Side view: a level")]]}>
      <g transform={`rotate(${az - 90} ${cx} ${cy})`}><rect x={cx - 80} y={cy - T / 2} width={160} height={T} style={band} /></g>
      {holes.map(([t, s], i) => { const [x, y] = at(t, s); return <Dot key={i} x={x} y={y} inside={Math.abs(s) <= T / 2} />; })}
      <line x1={cx} y1={cy} x2={cx} y2={cy - r - 12} style={line.axis} />
      <path d={arc} fill="none" style={line.boundary} />
      <Badge x={cx - 14} y={cy - r - 14} n={1} />
      <Arrow x1={t1[0]} y1={t1[1]} x2={t2[0]} y2={t2[1]} color={FIG.ink} both />
      <Badge x={t1[0] - 8} y={t1[1] - 10} n={2} />
      <Arrow x1={px} y1={py} x2={bx} y2={by} color={FIG.ink} />
      <Badge x={bx + 12} y={by + 6} n={3} />
      <rect x={262} y={18} width={160} height={190} rx={3} style={panel} />
      {[282, 312, 342, 372, 402].map((x, i) => <line key={x} x1={x} y1={26} x2={x + (i % 2 ? 4 : -3)} y2={200} style={line.include} />)}
      <rect x={262} y={104} width={160} height={24} style={band} />
      <line x1={262} y1={116} x2={422} y2={116} style={line.inferred} />
      <Badge x={246} y={116} n={4} />
    </FigFrame>
  );
}

// the section window: its three controls over a section; a hole outside the buffer is drawn dashed (and the key says so)
function SectionWindow() {
  const chip = (x, w, text) => <g><rect x={x} y={10} width={w} height={26} rx={4} style={panel} /><text x={x + w / 2} y={28} textAnchor="middle" style={label()}>{text}</text></g>;
  return (
    <FigFrame viewBox="0 0 320 236">
      <rect x={2} y={2} width={316} height={232} rx={5} style={{ ...panel, fill: "none" }} />
      {chip(10, 76, tr("Buffer ±"))}{chip(92, 40, tr("VE"))}{chip(166, 144, tr("Snapshot to Layout"))}
      <path d="M10 82 L36 78 L70 84 L112 76 L154 82 L196 74 L238 80 L310 76" fill="none" style={line.context} />
      <text x={12} y={68} style={note()}>{tr("Ground")}</text>
      {[[46, 10], [98, 5], [150, 0], [202, -5]].map(([x, d], i) => (
        <g key={i}><line x1={x} y1={82} x2={x + d} y2={186} style={line.include} />
          <rect x={x + d * 0.4 - 3} y={110} width={6} height={22} style={{ fill: FIG.ink }} /></g>
      ))}
      <line x1={268} y1={82} x2={272} y2={182} style={{ ...line.context, strokeWidth: WEIGHT.focus, strokeDasharray: "5 4" }} />
      <text x={310} y={206} textAnchor="end" style={note()}>{tr("Outside the buffer: dashed")}</text>
      <text x={12} y={226} style={note()}>{tr("Section")}</text>
    </FigFrame>
  );
}

export const SECTION_DIAGRAMS = { sectionLine: SectionLine, fenceLines: FenceLines, slabPlan: SlabPlan, sectionWindow: SectionWindow };
