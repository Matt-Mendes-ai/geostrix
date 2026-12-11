// TASKS.csv #1995 — a legend swatch with an FGDC lithology pattern over its colour (Layout's legend rows for a section's or a strip log's
// lithology, which draw the pattern). The tile loads once per code (lithoPatterns' cache); until it has, the plain colour shows.
// TASKS.csv #4320 — a "u…" code is a user's pattern: its recipe comes from the project's legend (registered here, as Layout may be the
// first place a reopened project draws it).
import React, { useEffect, useState } from "react";
import { loadPatternTiles, patternSwatchUrl, patternKey, registerLegendPatterns } from "../lib/lithoPatterns.js";
import { useStore } from "../lib/store.jsx";

export default function PatternSwatch({ code, color, size = 14, style = null }) {
  const [url, setUrl] = useState(null);
  const legendLitho = useStore()?.viewerUiState?.legendOverride?.litho;
  useEffect(() => {
    let live = true;
    const k = patternKey(code);
    registerLegendPatterns(legendLitho);
    loadPatternTiles([k]).then((t) => { if (live) setUrl(patternSwatchUrl(t[k], k, color, size)); });
    return () => { live = false; };
  }, [code, color, size, legendLitho]);
  return <span style={{ ...style, background: url ? `${color} url("${url}") center / ${size}px ${size}px` : color }} />;
}
