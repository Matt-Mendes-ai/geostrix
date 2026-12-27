// TASKS.csv #807 — the Spectral index dialog's "Hyperspectral (EMIT)" tab: a multiband GeoTIFF cut from an EMIT L2A
// reflectance granule (or any hyperspectral cube), its band wavelengths (from the file's GDAL metadata, else an ENVI
// .hdr or a pasted list), a feature, and the continuum-removed depth / wavelength maps as value rasters
// (lib/hyperspectral.js). Only the bands inside the feature's window are decoded.
import React, { useEffect, useRef, useState } from "react";
import { Upload } from "./icons.js";
import { sel } from "../lib/modalStyles.js";
import { buildRasterImport } from "../lib/raster.js";
import { FEATURES, parseWavelengths, featureBands, readCubeInfo, cubePicker /* #4987 */ } from "../lib/hyperspectral.js";
import { featureMapsOffThread } from "../lib/hyperspectralMaps.js"; // TASKS.csv #5638
import { parseSpectrum, resampleSpectrum, matchMap, comparedBands, LEAST_BANDS } from "../lib/spectralMatch.js"; // TASKS.csv #2003, #5929
import { loadUsgsSubset, spectrumText, USGS_CREDIT } from "../lib/usgsSpectra.js"; // TASKS.csv #3514
import { t as tr } from "../lib/i18n.js";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { useStartProjectJob } from "../lib/store.jsx"; // TASKS.csv #3953 — the stable starter only (no re-render on store writes)
import { landed, noJob } from "../lib/projectJobs.js"; // TASKS.csv #3953 — the maps land only in the project they were made for

// bare / onPrimary: TASKS.csv #4073 — inside the Spectral index StepDialog the tab draws no footer of its own: its run is handed up as the dialog's one primary
export default function HyperspectralTab({ epsg, tie = null, defaultElevation, sourceEpsg, onImport, onClose, bare = false, onPrimary = null }) { // tie: TASKS.csv #2648
  const startProjectJob = useStartProjectJob(); // TASKS.csv #3953
  const beginJob = () => (startProjectJob ? startProjectJob({ label: tr("Hyperspectral (EMIT)") }) : noJob(tr("Hyperspectral (EMIT)"))); // TASKS.csv #3953
  const fileInput = useRef(null), hdrInput = useRef(null);
  const [file, setFile] = useState(null); // { file, bands, width, height, empty }
  const [wl, setWl] = useState(null); // nm per band, or null
  const [wlSource, setWlSource] = useState("");
  const [wlText, setWlText] = useState("");
  const [editWl, setEditWl] = useState(false); // TASKS.csv #4993 — a list found in the file can still be replaced by hand
  const [feature, setFeature] = useState("aloh2200");
  const [mode, setMode] = useState("feature"); // TASKS.csv #2003 - "feature" (continuum removal) | "match" (a reference spectrum, or anomalies)
  const [kind, setKind] = useState("sam"); // sam | mf | rx
  const [refText, setRefText] = useState("");
  const [usgs, setUsgs] = useState(null), [refName, setRefName] = useState(""); // #3514 — the USGS library subset (loaded when the picker opens), and which mineral is in the box
  const [products, setProducts] = useState({ depth: true, wavelength: true });
  const [minDepth, setMinDepth] = useState("0.02");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const small = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 }, label = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4 };

  // TASKS.csv #4987 — the file and its wavelengths are set together, from the read of the file picked last (an older read is dropped)
  const pickerRef = useRef(null);
  pickerRef.current ??= cubePicker({
    read: readCubeInfo,
    onDone: (f, { bands, width, height, wl: w, wlError, empty }) => {
      if (bands < 10) { setError(tr("\"{name}\" has {bands} bands: a hyperspectral cube has dozens to hundreds. For multispectral files use the other tabs.", { name: f.name, bands })); setFile(null); return; }
      setFile({ file: f, bands, width, height, empty });
      if (wlError) setError(wlError); // #5469
      if (w) { setWl(w); setWlSource(tr("from the file's band metadata")); }
    },
    onError: (e) => { setError(tr("Not a readable GeoTIFF ({message}).", { message: e.message })); setFile(null); },
  });
  const picker = pickerRef.current;
  const pickFile = (f) => { setError(null); setWl(null); setWlSource(""); setFile(null); setEditWl(false); return picker.pick(f); };
  const applyList = (text, source) => {
    if (!file) return;
    let w;
    try { w = parseWavelengths(text); } catch (e) { setError(e.message); return; } // #5469
    if (w.length !== file.bands) { setError(tr("{n} wavelengths found, but the file has {bands} bands.", { n: w.length, bands: file.bands })); return; }
    setError(null); setWl(w); setWlSource(source); setEditWl(false);
  };

  const f = FEATURES[feature];
  const win = wl ? featureBands(wl, feature) : [];
  const ref = mode === "match" && kind !== "rx" ? parseSpectrum(refText) : null;
  const refAt = ref && wl ? resampleSpectrum(ref, wl) : null;
  const covers = refAt ? comparedBands(refAt.value, file?.empty) : null; // #5929 — of the bands with data
  const matchOk = kind === "rx" || (!!covers && covers.share >= 0.8);
  const canRun = !!file && !!wl && !busy && (mode === "match" ? matchOk && wl.length >= 10 : win.length >= 5 && (products.depth || products.wavelength));
  const tooFew = (share) => tr("The spectrum covers only {pct} % of the bands with data (at least 80 % is needed).", { pct: Math.floor(share * 100) }); // #5929
  const runMatch = async () => { // TASKS.csv #2003 - the spectral angle, matched filter or RX map of the whole cube (the bands the reference covers)
    setBusy(true); setError(null);
    const job = beginJob(); // TASKS.csv #3953
    try {
      const use = []; for (let i = 0; i < wl.length; i++) if (kind === "rx" || Number.isFinite(refAt.value[i])) use.push(i);
      const refv = kind === "rx" ? null : use.map((i) => refAt.value[i]);
      let stats = null;
      const what = { sam: "spectral angle (degrees)", mf: "matched filter score", rx: "RX anomaly" }[kind];
      const { raster, msg } = await buildRasterImport(file.file, {
        epsg, tie, defaultElevation, sourceEpsg, samples: use, name: `${what} - ${file.file.name}`,
        bandFn: (bands, isNoData) => { const r = matchMap(bands, kind, refv, { isNoData }); stats = r; return r.map; },
      });
      // #5929 — by every pixel, not the sample the button went by
      const left = new Set([...(file.empty || []).filter((i) => !use.includes(i)), ...(stats?.empty || []).map((k) => use[k])]);
      const { used, share } = comparedBands(kind === "rx" ? wl : refAt.value, left);
      if (used.length < LEAST_BANDS) throw new Error(tr("Only {n} bands with data.", { n: used.length }));
      if (share < 0.8) throw new Error(tooFew(share));
      if (!stats?.scored) throw new Error(tr("Nothing scored: too few valid pixels, or zero spectra.")); // #4996 — not an all-blank map
      const note = " " + tr("{what}: {n} bands, {valid} valid pixels. {how}", { what: tr(what), n: used.length, valid: (stats?.scored ?? 0).toLocaleString(), how: kind === "sam" ? tr("Small angle: shaped like the reference, at any brightness.") : kind === "mf" ? tr("0 background, 1 reference.") : tr("High: unlike the background. An anomaly, not a mineral.") }) + (stats?.refScale && stats.refScale !== 1 ? " " + tr("Reference × {k} to the cube's units.", { k: stats.refScale.toLocaleString() }) : "") /* #4989 */ + (left.size ? " " + tr("Bands without data left out: {n}.", { n: left.size }) : "") /* #5929 */;
      if (!(await landed(job))) return; // TASKS.csv #3953 — into the project it started in (the finally clears the busy state)
      onImport([{ ...raster, spectralIndex: { hyperspectral: true, match: kind, bands: used.length, ...(left.size ? { bandsLeftOut: left.size } : {}), ...(refName && kind !== "rx" ? { reference: refName } : {}) } }], msg + note + (refName && kind !== "rx" ? " " + tr("Reference: {name}. {credit}", { name: refName, credit: USGS_CREDIT }) : ""));
    } catch (e) { setError(e.message); } finally { setBusy(false); job.end(); } // job: TASKS.csv #3953
  };
  const run = async () => {
    if (mode === "match") return runMatch();
    setBusy(true); setError(null);
    const job = beginJob(); // TASKS.csv #3953
    try {
      const wlSel = win.map((i) => wl[i]);
      const md = Math.max(0, Number(minDepth) || 0);
      const made = [];
      // TASKS.csv #5638 — one read and one pass make both maps, off the UI thread; closing the tab stops it
      const build = async (kind, floor, parsed) => {
        const what = kind === "depth" ? "depth" : "wavelength of the minimum (nm)";
        const { raster, msg } = await buildRasterImport(file.file, { parsed, epsg, tie, defaultElevation, sourceEpsg, name: `${f.label.split(" (")[0]} ${what} — ${file.file.name}` });
        return { raster: { ...raster, spectralIndex: { hyperspectral: true, feature, product: kind, bands: win.length, window: [Math.round(wlSel[0]), Math.round(wlSel[wlSel.length - 1])], minDepth: floor } }, msg };
      };
      const maps = (kinds, floor, signal) => featureMapsOffThread(file.file, { samples: win, wl: wlSel, minDepth: floor, kinds }, { signal });
      const kinds = ["depth", "wavelength"].filter((k) => products[k]);
      stop.current = new AbortController();
      const { parsed, stats, noise } = await maps(kinds, md, stop.current.signal);
      for (let i = 0; i < kinds.length; i++) made.push(await build(kinds[i], md, parsed[i]));
      const note = tr(" Continuum removed over {lo}-{hi} nm ({n} bands): depth = 1 - the lowest value; no wavelength under {min} ({none} of {valid} pixels). {what} Vegetation, water, shadow and mixed minerals shape it.", { lo: Math.round(wlSel[0]), hi: Math.round(wlSel[wlSel.length - 1]), n: win.length, min: md, none: (stats?.noFeature || 0).toLocaleString(), valid: (stats?.valid || 0).toLocaleString(), what: tr(f.what) });
      if (!(await landed(job))) return; // TASKS.csv #3953 — into the project it started in (the finally clears the busy state)
      // TASKS.csv #5470 — noise above the floor is said, with the wavelength map again at that depth one click away
      const reach = noise ? Math.ceil(noise.depth * 100 - 1e-9) / 100 : 0;
      onImport(made.map((m) => m.raster), made.map((m) => m.msg).join(" ") + note, reach > md ? { d: reach, at: made.length - 1, make: async () => (await build("wavelength", reach, (await maps(["wavelength"], reach)).parsed[0])).raster } : noise && noise.depth == null ? { unknown: true } : null);
    } catch (e) { setError(e.message); } finally { setBusy(false); job.end(); } // job: TASKS.csv #3953
  };

  const stop = useRef(null);
  useEffect(() => () => stop.current?.abort(), []); // #5638 — closing the tab stops the work
  const runRef = useRef(null); runRef.current = run;
  const primaryLabel = busy ? tr("Computing…") : mode === "match" ? tr("Make the map") : tr("Make the feature maps");
  useEffect(() => { onPrimary?.({ label: primaryLabel, onClick: () => runRef.current(), disabled: !canRun }); }, [primaryLabel, canRun]); // onPrimary: the parent's state setter
  return (
    <>
      <div>
        <div style={label}>{tr("Hyperspectral GeoTIFF")}</div>
        <button className="gs-btn" onClick={() => fileInput.current.click()}><Upload size={14} /> {file ? tr("Choose another file…") : tr("Choose a file…")}</button>
        <input ref={fileInput} type="file" accept=".tif,.tiff" style={{ display: "none" }} onChange={(e) => { const x = e.target.files?.[0]; if (x) pickFile(x); e.target.value = ""; }} />
        {file && <div style={{ ...small, marginTop: 6 }}>{tr("{name}: {bands} bands, {width} × {height} px.", { name: file.file.name, bands: file.bands, width: file.width.toLocaleString(), height: file.height.toLocaleString() })}</div>}
        <div style={{ ...small, marginTop: 6 }}>{tr("NASA EMIT L2A surface reflectance (free with an Earthdata login), cut to your area as a multiband GeoTIFF.")}</div>
      </div>
      {file && (
        <div>
          <div style={label}>{tr("Band wavelengths")}</div>
          {wl && <div style={small}>{tr("{n} wavelengths, {lo}-{hi} nm, {source}.", { n: wl.length, lo: Math.round(Math.min(...wl)), hi: Math.round(Math.max(...wl)), source: wlSource })} {!editWl && <button className="gs-btn gs-btn--sm" onClick={() => setEditWl(true)}>{tr("Change")}</button>}</div>}
          {wl && !editWl ? null : (
            <>
              {!wl && <div style={small}>{tr("The file does not say its band wavelengths. Load its ENVI header (.hdr) or paste the list (nm or µm).")}</div>}
              <div style={{ display: "flex", gap: 8, marginTop: 6, alignItems: "flex-start" }}>
                <button className="gs-btn gs-btn--sm" onClick={() => hdrInput.current.click()}>{tr("Load .hdr…")}</button>
                <input ref={hdrInput} type="file" accept=".hdr,.txt,.csv" style={{ display: "none" }} onChange={async (e) => { const x = e.target.files?.[0]; e.target.value = ""; if (!x) return; const ok = picker.guard(); const text = await x.text(); if (ok()) applyList(text, tr("from {name}", { name: x.name })); /* #4987 — for the file still picked */ }} />
                <textarea value={wlText} onChange={(e) => setWlText(e.target.value)} rows={2} style={{ ...sel, flex: 1, fontFamily: "monospace" }} aria-label={tr("Band wavelengths")} placeholder="381.0, 388.4, 395.8, …" />
                <button className="gs-btn gs-btn--sm" onClick={() => applyList(wlText, tr("pasted"))} disabled={!wlText.trim()}>{tr("Use")}</button>
              </div>
            </>
          )}
        </div>
      )}
      <div>
        <div style={label}>{tr("Feature")}</div>
        <select value={mode} onChange={(e) => setMode(e.target.value)} style={{ ...sel, marginBottom: 6, marginInlineEnd: 10 }} aria-label={tr("What to map")}>{/* TASKS.csv #2003 */}
          <option value="feature">{tr("An absorption feature (continuum removal)")}</option>
          <option value="match">{tr("A reference spectrum, or anomalies in the cube")}</option>
        </select>
        {mode === "match" && <>
          <select value={kind} onChange={(e) => setKind(e.target.value)} style={sel} aria-label={tr("Spectral matching method")}>
            <option value="sam">{tr("Spectral angle mapper: the angle to a reference spectrum")}</option>
            <option value="mf">{tr("Matched filter: a reference spectrum against the scene's background")}</option>
            <option value="rx">{tr("RX anomaly: pixels unlike the scene's background (no reference)")}</option>
          </select>
          {kind !== "rx" && <>
            <select value="" onFocus={() => { if (!usgs) loadUsgsSubset().then(setUsgs).catch(() => setUsgs(false)); }} onChange={(e) => { const sp = usgs?.spectra.find((x) => x.name === e.target.value); if (sp) { setRefText(spectrumText(usgs, sp)); setRefName(`USGS splib07 ${sp.name} (${sp.record})`); } }} style={{ ...sel, marginTop: 6 }} aria-label={tr("Mineral from the USGS spectral library")}>{/* TASKS.csv #3514 */}
              <option value="">{usgs === false ? tr("The USGS library could not be loaded") : tr("Or pick a mineral from the USGS spectral library…")}</option>
              {(usgs?.spectra || []).map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
            </select>
            {refName && <div style={{ ...small, marginTop: 2 }}>{refName} · {tr("USGS Spectral Library Version 7, public domain (Kokaly et al., 2017).")}</div>}
            <textarea value={refText} onChange={(e) => { setRefText(e.target.value); setRefName(""); }} rows={4} style={{ ...sel, width: "100%", fontFamily: "monospace", marginTop: 6 }} aria-label={tr("Reference spectrum")} placeholder={"wavelength, reflectance\n2.20, 0.31\n2.25, 0.28"} />
            <div style={{ ...small, marginTop: 4 }}>{tr("Paste wavelength and reflectance lines (µm or nm), as a USGS, ASTER or ECOSTRESS library gives them; they are fitted to the file's bands.")}</div>
            {refText.trim() && !ref && <div style={{ ...small, color: "var(--color-danger-fg)" }}>{tr("Fewer than three wavelength and reflectance pairs found.")}</div>}
            {ref && wl && <div style={{ ...small, color: covers.share >= 0.8 ? undefined : "var(--color-danger-fg)" }}>{covers.share >= 0.8 ? tr("{n} pairs, {lo}-{hi} nm, covering {pct} % of the bands with data.", { n: ref.wl.length, lo: Math.round(ref.wl[0]), hi: Math.round(ref.wl[ref.wl.length - 1]), pct: Math.round(covers.share * 100) }) : tooFew(covers.share)}</div>}
          </>}
        </>}
        {mode === "feature" && <><select value={feature} onChange={(e) => setFeature(e.target.value)} style={sel} aria-label={tr("Absorption feature")}>
          {Object.entries(FEATURES).map(([k, x]) => <option key={k} value={k}>{tr(x.label)}</option>)}
        </select>
        <div style={{ ...small, marginTop: 6 }}>{tr(f.what)}</div>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 8, ...small }}>
          <label style={{ display: "flex", alignItems: "center", gap: 5 }}><input type="checkbox" checked={products.depth} onChange={(e) => setProducts((p) => ({ ...p, depth: e.target.checked }))} />{tr("Depth map")}</label>
          <label style={{ display: "flex", alignItems: "center", gap: 5 }}><input type="checkbox" checked={products.wavelength} onChange={(e) => setProducts((p) => ({ ...p, wavelength: e.target.checked }))} />{tr("Wavelength map")}</label>
          <label style={{ display: "flex", alignItems: "center", gap: 5 }} title={tr("Below this depth there is no real feature: the wavelength is left blank there.")}>{tr("Minimum depth")}<NumberInput min="0" step="0.01" allowEmpty value={minDepth === "" || minDepth == null ? null : minDepth} onChange={(n) => setMinDepth(n == null ? "" : String(n))} style={{ ...sel, width: 64 }} aria-label={tr("Minimum depth")} /></label>
        </div>
        {wl && win.length < 5 && <div style={{ ...small, marginTop: 4, color: "var(--color-danger-fg)" }}>{tr("Only {n} band(s) between {lo} and {hi} nm in this file: this feature cannot be mapped from it.", { n: win.length, lo: f.lo, hi: f.hi })}</div>}
        </>}
      </div>
      {error && <div role="alert" style={{ ...small, color: "var(--color-danger-fg)" }}>{error}</div>}
      {!bare && <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button className="gs-btn" onClick={onClose}>{tr("Cancel")}</button>
        <button className="gs-btn gs-btn--primary" onClick={run} disabled={!canRun}>{busy ? tr("Computing…") : mode === "match" ? tr("Make the map") : tr("Make the feature maps")}</button>
      </div>}
    </>
  );
}
