// TASKS.csv #5246 — "Export…" for one map layer: a select of the five formats, writing with the viewer's own exporters (loaded on the first use).
import { t as tr } from "../lib/i18n.js";

import { EXPORT_FORMATS } from "../lib/exportFormats.js";

export async function exportLayer({ layer, project, setNotices }, format) {
  const [{ exportMapLayer }, { vectorExporters }] = await Promise.all([import("../modules/viewer/mapLayerExport.js"), import("../modules/viewer/vectorExport.js")]);
  await exportMapLayer(layer, format, vectorExporters({ project, setNotices, buildVectorFeatures: null }));
}
export default function LayerExportSelect({ layer, project, setNotices, style }) {
  const run = (format) => exportLayer({ layer, project, setNotices }, format);
  return (
    <select value="" aria-label={tr("Export…")} onChange={(e) => { const v = e.target.value; e.target.value = ""; if (v) run(v); }}
      style={{ background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4, fontSize: "var(--font-size-sm)", color: "var(--color-text)", padding: "2px 4px", ...style }}>
      <option value="">{tr("Export…")}</option>
      {EXPORT_FORMATS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
    </select>
  );
}
