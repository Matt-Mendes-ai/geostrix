// TASKS.csv #5949 — the geoML add-on's own card (style A): install it, or update an older one. One card for both; moved out of PredictivePanel.jsx.
// TASKS.csv #688 — what you get, what it costs and what the licence means, then ONE confirm step: the button used to start a 553 MB download on the click (wrong on a metered camp connection)
// TASKS.csv #4046 — an older add-on keeps running after GeoStrix updates; the update is offered, never forced
import { t as tr } from "../../lib/i18n.js";
import { addonInstall, addonCancelInstall } from "../../lib/geomlAddon.js";
import { Chips, amberBox, muted } from "./panes/paneParts.jsx";

const fmtMB = (b) => (b ? `${Math.round(b / 1e6).toLocaleString()} MB` : "—");
const line = { display: "flex", gap: 8, alignItems: "center" };

export default function GeomlAddonCard({ st, inst, setInst, cpu, confirm, setConfirm, modelableHoles, busy, refresh }) {
  const update = !!st.installed, size = st.downloadBytes ? ` ${fmtMB(st.downloadBytes)}` : "", noAvx = !update && cpu?.avx === false;
  const download = async () => {
    setConfirm(false); setInst({ phase: "download", got: 0, total: st.downloadBytes || 0 });
    const r = await addonInstall();
    if (!r.ok) setInst(r.cancelled ? { said: tr("Cancelled.") } : { error: r.error });
    refresh();
  };
  const share = inst?.phase === "download" && inst.total ? Math.min(1, inst.got / inst.total) : null;
  return (
    <div className="tl-card" data-geoml-addon={update ? "update" : "install"}>
      {update ? <div style={{ fontSize: "var(--font-size-base)" }}>{tr("Add-on {v} still works; {v2} is available.", { v: st.version, v2: st.latestVersion })}</div> : (<>
        <div style={{ fontWeight: 600 }}>{tr("Install the add-on")}</div>
        {modelableHoles === 0 && <div role="note" style={amberBox}>{tr("Load drillholes first: geoML needs a hole with a collar and a lithology log or assays.")}</div>}{/* #1845 */}
        <div style={{ ...muted, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("rock-unit and grade models with their uncertainty.").replace(/^./, (c) => c.toUpperCase())}</div>
        <Chips items={[st.downloadBytes && [tr("Download"), fmtMB(st.downloadBytes), "GitHub"], st.installedBytes && [tr("Disk"), fmtMB(st.installedBytes)], [tr("Free memory"), "2 GB"], [tr("Processor"), "AVX", tr("Most since 2012"), noAvx]]} />
        <div style={muted}><b>{tr("Licence:")}</b>{" "}{tr("free to use; GPL-3.0 only matters if you redistribute it (")}<a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noreferrer">{tr("licence text")}</a>{tr("). GeoStrix itself stays MIT. Remove it here at any time.")}</div>
        {noAvx && <div role="alert" style={amberBox}>{tr("This processor lacks AVX, which the add-on needs. GeoStrix's own tools work without it.")}</div>}
      </>)}
      {confirm && !inst?.phase ? (<>
        <div style={{ fontSize: "var(--font-size-base)" }}>{noAvx ? tr("Download anyway?") : tr("Download{v} now?", { v: size })}</div>
        <div style={line}>
          <button type="button" className="gs-btn gs-btn--primary" style={{ flex: 1, justifyContent: "center" }} onClick={download}>{tr("Download{v}", { v: size })}</button>
          <button type="button" className="gs-btn" onClick={() => setConfirm(false)}>{tr("Not now")}</button>
        </div>
      </>) : inst?.phase ? (<>
        {share != null && <div className="tl-figures"><div className="tl-bar" aria-hidden="true"><i style={{ width: `${Math.round(100 * share)}%` }} /></div></div>}
        <div style={{ ...line, fontSize: "var(--font-size-sm)" }}>
          <span role="status" style={{ flex: 1 }}>{inst.phase === "unpack" ? tr("Unpacking…") : tr("Downloading {v} of {v2}", { v: fmtMB(inst.got), v2: fmtMB(inst.total) })}</span>
          {inst.phase === "download" && <button type="button" className="gs-btn gs-btn--sm" onClick={() => addonCancelInstall()}>{tr("Cancel")}</button>}
        </div>
      </>) : update ? <button type="button" className="gs-btn gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }} disabled={busy} onClick={() => setConfirm(true)}>{tr("Update to {v}…", { v: st.latestVersion })}</button>
        : <button type="button" className={`gs-btn gs-btn--block${modelableHoles > 0 ? " gs-btn--primary" : ""}`} /* gs-primary-alt: the Install step, before its confirmation (#688); #1845: not the primary action with nothing to model */ style={{ marginBottom: 0, justifyContent: "center" }} disabled={!st.url} onClick={() => setConfirm(true)}>{tr("Install geoML…")}</button>}
      {!update && !st.url && !st.browser && <div style={muted}>{tr("The add-on isn't available here yet.")}</div>}
      {!update && st.browser && <div style={muted}>{tr("Browser preview: run the add-on by hand (addons/geoml/README.md).")}</div>}
      {(inst?.error || inst?.said) && <div role="status" style={{ ...muted, ...(inst.error ? { color: "var(--color-danger-fg)" } : null) }}>{inst.error || inst.said}</div>}
    </div>
  );
}
