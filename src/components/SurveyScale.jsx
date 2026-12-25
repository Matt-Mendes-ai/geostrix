import React from "react";

// the grid's own colour stops as one bar, with its ends and unit
export default function SurveyScale({ raster }) {
  const stops = raster.colourStops;
  if (!stops || stops.length < 2) return null;
  const lo = stops[0].value, hi = stops[stops.length - 1].value;
  return (
    <div style={{ margin: "2px 0 12px" }} dir="ltr">
      <div style={{ height: 12, borderRadius: 4, background: `linear-gradient(90deg, ${stops.map((s) => `${s.color} ${((s.value - lo) / (hi - lo || 1)) * 100}%`).join(", ")})` }} />
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}><span>{+lo.toPrecision(3)}</span><span>{raster.units || ""}</span><span>{+hi.toPrecision(3)}</span></div>
    </div>
  );
}

