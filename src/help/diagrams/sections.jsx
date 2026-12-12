// TASKS.csv #4344 / #4346 / #4446 / #4450 (the manual review, 2026-12-11) — drawn figures for the section pages: one section line in plan with its four numbers, the
// section window's controls, a 3D slice's slab and level, and parallel sections with their width. Like the other Help diagrams (index.jsx): colours are the
// page's CSS variables, sizes its font tokens, labels are tr() keys of a few words, and the SVG sits in a dir="ltr" box so it never mirrors.
import React from "react";
import { t as tr } from "../../lib/i18n.js";

const svgText = (size = "sm") => ({ fontSize: `var(--font-size-${size})`, fill: "var(--color-text)" });
const muted = (size = "xs") => ({ fontSize: `var(--font-size-${size})`, fill: "var(--color-text-muted)" });
const ltr = { direction: "ltr" };
const box = { fill: "var(--color-bg-subtle)", stroke: "var(--color-border)" };
const dotIn = { fill: "var(--color-accent)" };
const dotOut = { fill: "var(--color-text-muted)", opacity: 0.55 };
const rad = (deg) => (deg * Math.PI) / 180;

function Arrow({ x1, y1, x2, y2, color = "var(--color-text-muted)", both = false }) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, s = 5;
  const head = (x, y, sx, sy) => <path d={`M${x} ${y} L${x - sx * s - sy * 3} ${y - sy * s + sx * 3} L${x - sx * s + sy * 3} ${y - sy * s - sx * 3} Z`} style={{ fill: color }} />;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} style={{ stroke: color }} strokeWidth={1.4} />
      {head(x2, y2, ux, uy)}
      {both && head(x1, y1, -ux, -uy)}
    </g>
  );
}
const NorthArrow = ({ x, y }) => (
  <g>
    <Arrow x1={x} y1={y + 26} x2={x} y2={y} color="var(--color-text)" />
    <text x={x} y={y - 4} textAnchor="middle" style={{ ...svgText(), fontWeight: 700 }}>N</text>
  </g>
);

// one section line in plan: its centre, its azimuth from north, its length, and the buffer either side; two holes lie outside the buffer
function SectionLine() {
  const cx = 150, cy = 105, az = 40, half = 84, buf = 28;
  const u = [Math.sin(rad(az)), -Math.cos(rad(az))], v = [Math.cos(rad(az)), Math.sin(rad(az))];
  const at = (t, s) => [cx + t * u[0] + s * v[0], cy + t * u[1] + s * v[1]];
  const holes = [[-70, -12], [-48, 10], [-30, -20], [-8, 16], [8, -8], [30, 20], [50, -16], [68, 8], [-20, 46], [34, -44]];
  const [ax, ay] = at(-half, 0), [bx, by] = at(half, 0);
  const r = 34, arc = `M${cx} ${cy - r} A${r} ${r} 0 0 1 ${cx + r * Math.sin(rad(az))} ${cy - r * Math.cos(rad(az))}`;
  const [lx, ly] = at(half + 8, 0);
  return (
    <div dir="ltr" style={ltr}>
      <svg viewBox="0 0 330 210" width="100%" aria-hidden="true">
        <g transform={`rotate(${az - 90} ${cx} ${cy})`}><rect x={cx - half} y={cy - buf} width={half * 2} height={buf * 2} style={{ fill: "var(--color-accent)", opacity: 0.12 }} /></g>
        {holes.map(([t, s], i) => { const [x, y] = at(t, s); return <circle key={i} cx={x} cy={y} r={3.2} style={Math.abs(s) <= buf ? dotIn : dotOut} />; })}
        <line x1={ax} y1={ay} x2={bx} y2={by} style={{ stroke: "var(--color-text)" }} strokeWidth={1.6} />
        <line x1={cx} y1={cy} x2={cx} y2={cy - r - 10} style={{ stroke: "var(--color-text-muted)" }} strokeDasharray="3 3" />
        <path d={arc} fill="none" style={{ stroke: "var(--color-text)" }} strokeWidth={1.4} />
        <text x={cx + 8} y={cy - r - 8} style={svgText()}>{tr("Azimuth")}</text>
        <g style={{ stroke: "var(--color-text)" }} strokeWidth={1.6}><line x1={cx - 5} y1={cy} x2={cx + 5} y2={cy} /><line x1={cx} y1={cy - 5} x2={cx} y2={cy + 5} /></g>
        <text x={cx - 10} y={cy + 6} textAnchor="end" style={svgText()}>{tr("Centre")}</text>
        <text x={lx} y={ly + 2} style={svgText()}>{tr("Length")}</text>
        <Arrow x1={at(-50, -buf)[0]} y1={at(-50, -buf)[1]} x2={at(-50, buf)[0]} y2={at(-50, buf)[1]} both />
        <text x={at(-50, buf + 4)[0] + 4} y={at(-50, buf + 4)[1] + 12} style={svgText()}>{tr("Buffer")}</text>
        <Arrow x1={at(22, 76)[0]} y1={at(22, 76)[1]} x2={at(22, 40)[0]} y2={at(22, 40)[1]} color="var(--color-info)" />
        <text x={at(22, 76)[0] + 6} y={at(22, 76)[1] + 12} style={svgText()}>{tr("You look this way")}</text>
        <NorthArrow x={296} y={34} />
        <circle cx={22} cy={192} r={3.2} style={dotIn} /><text x={30} y={196} style={muted()}>{tr("Inside the buffer")}</text>
        <circle cx={22} cy={178} r={3.2} style={dotOut} /><text x={30} y={182} style={muted()}>{tr("Outside the buffer")}</text>
      </svg>
    </div>
  );
}

// parallel sections: the azimuth they run along, the width between them, each one's buffer half the width so the bands meet
function FenceLines() {
  const az = 20, cx = 165, cy = 100, W = 48, n = 5;
  const u = [Math.sin(rad(az)), -Math.cos(rad(az))], v = [Math.cos(rad(az)), Math.sin(rad(az))];
  const at = (t, s) => [cx + t * u[0] + s * v[0], cy + t * u[1] + s * v[1]];
  const offs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * W);
  const holes = [[-60, -80], [-20, -70], [40, -52], [-70, -30], [-10, -22], [60, -6], [-45, 14], [20, 20], [76, 30], [-20, 56], [30, 62], [-70, 70], [96, 50]];
  const [x1, y1] = at(-70, offs[1] + W / 2), [x2, y2] = at(-70, offs[2] + W / 2);
  const r = 40, arc = `M${cx} ${cy - r} A${r} ${r} 0 0 1 ${cx + r * Math.sin(rad(az))} ${cy - r * Math.cos(rad(az))}`;
  return (
    <div dir="ltr" style={ltr}>
      <svg viewBox="0 0 340 210" width="100%" aria-hidden="true">
        <g transform={`rotate(${az} ${cx} ${cy})`}>
          {offs.map((s, i) => <rect key={i} x={cx + s - W / 2 + 0} y={cy - 84} width={W} height={168} style={{ fill: "var(--color-accent)", opacity: i % 2 ? 0.1 : 0.2 }} />)}
          {offs.map((s, i) => <line key={`l${i}`} x1={cx + s} y1={cy - 84} x2={cx + s} y2={cy + 84} style={{ stroke: "var(--color-text)" }} strokeWidth={1.4} />)}
        </g>
        {holes.map(([t, s], i) => { const [x, y] = at(t, s); return <circle key={i} cx={x} cy={y} r={3} style={dotIn} />; })}
        <line x1={cx} y1={cy} x2={cx} y2={cy - r - 12} style={{ stroke: "var(--color-text-muted)" }} strokeDasharray="3 3" />
        <path d={arc} fill="none" style={{ stroke: "var(--color-text)" }} strokeWidth={1.4} />
        <text x={cx + 6} y={cy - r - 16} style={svgText()}>{tr("Azimuth")}</text>
        <Arrow x1={x1} y1={y1} x2={x2} y2={y2} both />
        <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 8} textAnchor="middle" style={svgText()}>{tr("Width")}</text>
        <text x={12} y={204} style={muted()}>{tr("Each section's buffer is half the width: no gaps")}</text>
        <NorthArrow x={310} y={34} />
      </svg>
    </div>
  );
}

// 3D slice: in plan a slab across the holes (its azimuth, its thickness, its place along the slider); and a level cut through the holes seen from the side
function SlabPlan() {
  const cx = 135, cy = 100, az = 45, T = 26;
  const u = [Math.sin(rad(az)), -Math.cos(rad(az))], v = [Math.cos(rad(az)), Math.sin(rad(az))];
  const at = (t, s) => [cx + t * u[0] + s * v[0], cy + t * u[1] + s * v[1]];
  const holes = [[-60, -46], [-44, -6], [-52, 30], [-20, -36], [-12, 4], [0, -18], [14, 20], [28, -4], [30, 40], [44, -30], [58, 8], [-30, 52], [8, 58]];
  const [bx, by] = at(0, 62), [px, py] = at(0, 0);
  const r = 34, arc = `M${cx} ${cy - r} A${r} ${r} 0 0 1 ${cx + r * Math.sin(rad(az))} ${cy - r * Math.cos(rad(az))}`;
  return (
    <div dir="ltr" style={ltr}>
      <svg viewBox="0 0 400 200" width="100%" aria-hidden="true">
        <g transform={`rotate(${az - 90} ${cx} ${cy})`}><rect x={cx - 80} y={cy - T / 2} width={160} height={T} style={{ fill: "var(--color-accent)", opacity: 0.18 }} /></g>
        {holes.map(([t, s], i) => { const [x, y] = at(t, s); return <circle key={i} cx={x} cy={y} r={3.2} style={Math.abs(s) <= T / 2 ? dotIn : dotOut} />; })}
        <line x1={cx} y1={cy} x2={cx} y2={cy - r - 12} style={{ stroke: "var(--color-text-muted)" }} strokeDasharray="3 3" />
        <path d={arc} fill="none" style={{ stroke: "var(--color-text)" }} strokeWidth={1.4} />
        <text x={cx + 6} y={cy - r - 16} style={svgText()}>{tr("Az")}</text>
        <Arrow x1={at(-80, -T / 2)[0] - 8} y1={at(-80, -T / 2)[1] - 8} x2={at(-80, T / 2)[0] - 8} y2={at(-80, T / 2)[1] - 8} both />
        <text x={at(-80, 0)[0] - 14} y={at(-80, 0)[1] - 6} textAnchor="end" style={svgText()}>{tr("Thickness")}</text>
        <Arrow x1={px} y1={py} x2={bx} y2={by} color="var(--color-info)" />
        <text x={bx + 6} y={by + 4} style={svgText()}>{tr("Position")}</text>
        <text x={10} y={190} style={muted()}>{tr("Plan: the slab kept")}</text>
        <rect x={236} y={22} width={150} height={150} rx={3} style={box} />
        {[256, 286, 316, 346, 372].map((x, i) => <line key={x} x1={x} y1={30} x2={x + (i % 2 ? 4 : -3)} y2={164} style={{ stroke: "var(--color-accent)" }} strokeWidth={2} />)}
        <rect x={236} y={86} width={150} height={20} style={{ fill: "var(--color-accent)", opacity: 0.2 }} />
        <line x1={236} y1={96} x2={386} y2={96} style={{ stroke: "var(--color-text)" }} strokeWidth={1.4} strokeDasharray="5 3" />
        <text x={242} y={84} style={svgText()}>{tr("Level plan")}</text>
        <text x={236} y={190} style={muted()}>{tr("Side view: a level")}</text>
      </svg>
    </div>
  );
}

// the section window: its three controls over a section; a hole outside the buffer is drawn dashed
function SectionWindow() {
  const chip = (x, w, label) => <g><rect x={x} y={10} width={w} height={22} rx={4} style={box} /><text x={x + w / 2} y={25} textAnchor="middle" style={svgText()}>{label}</text></g>;
  return (
    <div dir="ltr" style={ltr}>
      <svg viewBox="0 0 360 220" width="100%" aria-hidden="true">
        <rect x={2} y={2} width={356} height={216} rx={5} style={{ fill: "none", stroke: "var(--color-border)" }} />
        {chip(12, 70, tr("Buffer ±"))}{chip(90, 40, tr("VE"))}{chip(212, 136, tr("Snapshot to Layout"))}
        <path d="M12 74 L40 70 L80 76 L130 68 L180 74 L230 66 L280 72 L348 68" fill="none" style={{ stroke: "var(--color-text-muted)" }} strokeWidth={1.4} />
        <text x={14} y={64} style={muted()}>{tr("Ground")}</text>
        {[[56, 12], [112, 6], [170, 0], [228, -6]].map(([x, d], i) => (
          <g key={i}><line x1={x} y1={74} x2={x + d} y2={180} style={{ stroke: "var(--color-accent)" }} strokeWidth={2.4} />
            <rect x={x + d * 0.4 - 3} y={104} width={6} height={22} style={{ fill: "var(--color-accent-dark)" }} /></g>
        ))}
        <line x1={296} y1={74} x2={300} y2={176} style={{ stroke: "var(--color-text-muted)" }} strokeWidth={2} strokeDasharray="5 4" opacity={0.7} />
                <text x={348} y={200} textAnchor="end" style={muted()}>{tr("Outside the buffer: dashed")}</text>
        <text x={14} y={212} style={muted()}>{tr("Section")}</text>
      </svg>
    </div>
  );
}

export const SECTION_DIAGRAMS = { sectionLine: SectionLine, fenceLines: FenceLines, slabPlan: SlabPlan, sectionWindow: SectionWindow };
