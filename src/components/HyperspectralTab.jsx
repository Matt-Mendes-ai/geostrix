// TASKS.csv #807 — the Spectral index dialog's "Hyperspectral (EMIT)" tab: a multiband GeoTIFF cut from an EMIT L2A
// reflectance granule (or any hyperspectral cube), its band wavelengths (from the file's GDAL metadata, else an ENVI
// .hdr or a pasted list), a feature, and the continuum-removed depth / wavelength maps as value rasters
// (lib/hyperspectral.js). Only the bands inside the feature's window are decoded.
// TASKS.csv #5927 (approved as drawn, 2026-12-27) — a picture of the file, the spectrum of the pixel clicked on it, and that spectrum as the reference.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Upload } from "./icons.js";
import { Field, Segmented, MoreMenu } from "./toolParts.jsx";
import CubePicture from "./CubePicture.jsx";
import CubeSpectrum from "./CubeSpectrum.jsx";
import { cubeClient, spectraMean, viewBands } from "../lib/cubeView.js";
import { cubePlace, cubeOutlines, pixelXY } from "../lib/cubeOutlines.js";
import { canRemove } from "../lib/cubeGraph.js";
import { sel } from "../lib/modalStyles.js";
import { buildRasterImport } from "../lib/raster.js";
import { FEATURES, parseWavelengths, featureBands, cubePicker /* #4987 */ } from "../lib/hyperspectral.js";
import { featureMapsOffThread } from "../lib/hyperspectralMaps.js"; // TASKS.csv #5638
import { parseSpectrum, resampleSpectrum, matchMap, comparedBands, LEAST_BANDS } from "../lib/spectralMatch.js"; // TASKS.csv #2003, #5929
import { loadUsgsSubset, spectrumText, USGS_CREDIT } from "../lib/usgsSpectra.js"; // TASKS.csv #3514
import { t as tr } from "../lib/i18n.js";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { useStartProjectJob } from "../lib/store.jsx"; // TASKS.csv #3953 — the stable starter only (no re-render on store writes)
import { landed, noJob } from "../lib/projectJobs.js"; // TASKS.csv #3953 — the maps land only in the project they were made for

export const emitNote = () => tr("NASA EMIT L2A surface reflectance (free with an Earthdata login), cut to your area as a multiband GeoTIFF.");

// bare / onPrimary: TASKS.csv #4073 — inside the Spectral index StepDialog the tab draws no footer of its own: its run is handed up as the dialog's one primary
export default function HyperspectralTab({ epsg, tie = null, defaultElevation, sourceEpsg, onImport, onClose, bare = false, onPrimary = null, modes = null, mapLayers = [] }) { // tie: TASKS.csv #2648; modes: the window's own switch, on the file's line; mapLayers: #5927
  const startProjectJob = useStartProjectJob(); // TASKS.csv #3953
  const beginJob = () => (startProjectJob ? startProjectJob({ label: tr("Hyperspectral (EMIT)") }) : noJob(tr("Hyperspectral (EMIT)"))); // TASKS.csv #3953
  const fileInput = useRef(null), hdrInput = useRef(null);
  const [file, setFile] = useState(null); // { file, bands, width, height, bbox, epsg, empty (null until read), client: its reader }
  const [wl, setWl] = useState(null); // nm per band, or null
  const [wlSource, setWlSource] = useState("");
  const [wlText, setWlText] = useState("");
  const [editWl, setEditWl] = useState(false); // TASKS.csv #4993 — a list found in the file can still be replaced by hand
  const [feature, setFeature] = useState("aloh2200");
  const [mode, setMode] = useState("match"); // TASKS.csv #2003 - "feature" (continuum removal) | "match" (a reference spectrum, or anomalies)
  const [kind, setKind] = useState("sam"); // sam | mf | rx
  const [refKind, setRefKind] = useState("pixel"); // #5927: pixel | usgs | paste
  const [refText, setRefText] = useState(""); // the pasted one
  const [usgs, setUsgs] = useState(null), [mineral, setMineral] = useState(""); // #3514 — the USGS library subset (loaded when the picker opens), and the mineral chosen
  const [pixelRef, setPixelRef] = useState(null); // { col, row, k, value: the mean per band, n: its pixels, name }
  const [at, setAt] = useState(null), [k, setK] = useState(3), [spec, setSpec] = useState(null); // the pixel chosen; what was read there: { col, row, k, asked, spectra }
  const [pictures, setPictures] = useState(null), [view, setView] = useState("natural"), [outlinesOn, setOutlinesOn] = useState(true), [removed, setRemoved] = useState(false);
  const usgsRef = useMemo(() => { const x = usgs && usgs.spectra.find((y) => y.name === mineral); return x ? { x, ...parseSpectrum(spectrumText(usgs, x)) } : null; }, [usgs, mineral]);
  const refName = kind === "rx" ? "" : refKind === "usgs" && usgsRef ? `USGS splib07 ${usgsRef.x.name} (${usgsRef.x.record})` : refKind === "pixel" && pixelRef ? pixelRef.name : "";
  const [products, setProducts] = useState({ depth: true, wavelength: true });
  const [minDepth, setMinDepth] = useState("0.02");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const small = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 };

  // TASKS.csv #4987 — the file and its wavelengths are set together, from the read of the file picked last (an older read is dropped)
  const pickerRef = useRef(null), clientRef = useRef(null);
  useEffect(() => () => clientRef.current?.close(), []);
  pickerRef.current ??= cubePicker({
    read: (f) => { const client = (clientRef.current = cubeClient(f)); return client.open().then((info) => ({ ...info, client })); },
    onDone: (f, { bands, width, height, wl: w, wlError, bbox, epsg: fileEpsg, client }) => {
      if (bands < 10) { setError(tr("\"{name}\" has {bands} bands: a hyperspectral cube has dozens to hundreds. For multispectral files use the other tabs.", { name: f.name, bands })); setFile(null); return; }
      setFile({ file: f, bands, width, height, bbox, epsg: fileEpsg, empty: null, client });
      client.empty().catch(() => []).then((empty) => setFile((o) => (o?.client === client ? { ...o, empty } : o)));
      if (wlError) setError(wlError); // #5469
      if (w) { setWl(w); setWlSource(tr("from the file's band metadata")); }
    },
    onError: (e) => { setError(tr("Not a readable GeoTIFF ({message}).", { message: e.message })); setFile(null); },
  });
  const picker = pickerRef.current;
  const forget = () => { setAt(null); setSpec(null); setPixelRef(null); setPictures(null); };
  const pickFile = (f) => { clientRef.current?.close(); forget(); setError(null); setWl(null); setWlSource(""); setFile(null); setEditWl(false); return picker.pick(f); };
  const applyList = (text, source) => {
    if (!file) return;
    let w;
    try { w = parseWavelengths(text); } catch (e) { setError(e.message); return; } // #5469
    if (w.length !== file.bands) { setError(tr("{n} wavelengths found, but the file has {bands} bands.", { n: w.length, bands: file.bands })); return; }
    setError(null); setWl(w); setWlSource(source); setEditWl(false);
  };

  // #5927 — the picture, once the empty bands and the wavelengths are known; a pixel read at a time, the latest asked for next
  useEffect(() => {
    if (!wl || !file?.empty) return undefined;
    let live = true;
    setPictures(null);
    file.client.pictures(wl, file.empty).then((p) => { if (live) { setPictures(p); setView((v) => (p[v] ? v : Object.keys(p).find((x) => p[x]) || v)); } }, (e) => live && setError(e.message));
    return () => { live = false; };
  }, [file?.client, file?.empty, wl]);
  const line = useRef({ busy: false, next: null });
  const readPixel = async (col, row, size = k) => {
    const l = line.current, { client, empty } = file;
    setAt({ col, row });
    l.next = { client, empty: empty || [], col, row, k: size };
    if (l.busy) return;
    l.busy = true;
    try { while (l.next) { const a = l.next; l.next = null; const got = await a.client.pixels(a.col, a.row, a.k, a.empty); if (a.client === clientRef.current && !l.next) setSpec({ col: a.col, row: a.row, k: a.k, ...got }); } }
    catch (e) { setError(e.message); } finally { l.busy = false; }
  };
  const changeSize = (n) => { setK(n); if (at) readPixel(at.col, at.row, n); };
  const place = useMemo(() => (file ? cubePlace({ fileEpsg: sourceEpsg || file.epsg, epsg, tie }) : null), [file, sourceEpsg, epsg, tie]);
  const outlines = useMemo(() => (file ? cubeOutlines(mapLayers, file, place) : []), [file, place, mapLayers]);
  const placeText = (col, row) => {
    if (!file?.bbox) return `${col + 1}, ${row + 1} px`;
    const p = pixelXY(file, col, row), [x, y] = place?.toProject(...p) || p, deg = Math.abs(x) <= 360 && Math.abs(y) <= 90;
    return deg ? `${x.toFixed(5)}, ${y.toFixed(5)}` : `${Math.round(x).toLocaleString()} E, ${Math.round(y).toLocaleString()} N`;
  };
  const here = useMemo(() => (spec?.spectra.length ? spectraMean(spec.spectra) : null), [spec]);
  const reading = !!at && !(spec && spec.col === at.col && spec.row === at.row && spec.k === k);
  const isRef = !!pixelRef && !!at && refKind === "pixel" && pixelRef.col === at.col && pixelRef.row === at.row && pixelRef.k === k;
  const useAsReference = () => { setPixelRef({ col: spec.col, row: spec.row, k: spec.k, value: here.mean, n: spec.spectra.length, name: `${placeText(spec.col, spec.row)} (${spec.spectra.length} px)` }); setRefKind("pixel"); };

  const f = FEATURES[feature];
  const win = wl ? featureBands(wl, feature) : [];
  const ref = mode !== "match" || kind === "rx" ? null : refKind === "usgs" ? usgsRef : refKind === "paste" ? parseSpectrum(refText) : null;
  const refAt = useMemo(() => (mode === "match" && kind !== "rx" && refKind === "pixel" ? pixelRef && { value: pixelRef.value } : ref && wl ? resampleSpectrum(ref, wl) : null), [mode, kind, refKind, pixelRef, usgsRef, refText, wl]);
  const library = useMemo(() => (mode === "match" && kind !== "rx" && refKind === "usgs" && usgsRef && wl ? resampleSpectrum(usgsRef, wl).value : null), [mode, kind, refKind, usgsRef, wl]);
  const covers = refAt ? comparedBands(refAt.value, file?.empty) : null; // #5929 — of the bands with data
  const matchOk = kind === "rx" || (!!covers && covers.share >= 0.8);
  const canRun = !!file && !!wl && !!file.empty && !busy && (mode === "match" ? matchOk && wl.length >= 10 : win.length >= 5 && (products.depth || products.wavelength));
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
      onImport([{ ...raster, spectralIndex: { hyperspectral: true, match: kind, bands: used.length, ...(left.size ? { bandsLeftOut: left.size } : {}), ...(refName ? { reference: refName } : {}) } }], msg + note + (refName ? " " + tr("Reference: {name}. {credit}", { name: refName, credit: refKind === "usgs" ? USGS_CREDIT : "" }).trim() : ""));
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
  const ask = tr("Click a pixel to see its spectrum."), without = tr("Continuum removed"), graphName = tr("Spectrum");
  const [body, size] = useSize(), [rightBox, right] = useSize();
  const pw = size.w >= 1100 ? 470 : 392, ph = file ? Math.round(Math.min((pw * file.height) / file.width, Math.max(150, size.h - 90))) : 0, boxW = file ? Math.round(Math.min(pw, (ph * file.width) / file.height)) : 0, gw = Math.max(320, right.w), gh = mode === "match" && kind !== "rx" && refKind === "paste" ? Math.max(200, Math.min(252, size.h - 275)) : 252; // the box to paste in takes some of the graph's height
  const amber = { background: "var(--color-warn-bg)", borderColor: "var(--color-warn-border)", color: "var(--color-warn-text)" }, row = { display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }, tick = { display: "flex", alignItems: "center", gap: 6, ...small }, wide = { ...sel, maxWidth: "100%" };
  const stat = (name, value, { title, style } = {}) => <span className="ge-stat" title={title} style={style}>{name}{name && " "}<b><bdi dir="ltr">{value}</bdi></b></span>;
  const lo = wl && Math.round(Math.min(...wl)), hi = wl && Math.round(Math.max(...wl)), picture = pictures?.[view], can = !wl || canRemove(wl), dash = !!library && refKind === "usgs";
  const bandsChip = covers && stat(tr("Bands"), `${covers.used.length} / ${file.bands}`, { style: covers.share >= 0.8 ? undefined : amber, title: ref && covers.share >= 0.8 ? tr("{n} pairs, {lo}-{hi} nm, covering {pct} % of the bands with data.", { n: ref.wl.length, lo: Math.round(ref.wl[0]), hi: Math.round(ref.wl[ref.wl.length - 1]), pct: Math.round(covers.share * 100) }) : undefined });
  const red = (text) => <div style={{ ...small, color: "var(--color-danger-fg)" }}>{text}</div>;
  const METHODS = { sam: [tr("Spectral angle"), tr("The angle to a reference spectrum")], mf: [tr("Matched filter"), tr("A reference against the scene's background")], rx: [tr("RX anomaly"), tr("Pixels unlike the scene's background")] };
  const inputs = <>
    <input ref={fileInput} type="file" accept=".tif,.tiff" style={{ display: "none" }} onChange={(e) => { const x = e.target.files?.[0]; if (x) pickFile(x); e.target.value = ""; }} />
    <input ref={hdrInput} type="file" accept=".hdr,.txt,.csv" style={{ display: "none" }} onChange={async (e) => { const x = e.target.files?.[0]; e.target.value = ""; if (!x) return; const ok = picker.guard(); const text = await x.text(); if (ok()) applyList(text, tr("from {name}", { name: x.name })); /* #4987 — for the file still picked */ }} />
  </>;
  const frame = { flex: 1, minHeight: 170, border: "1px dashed var(--color-border)", borderRadius: 8, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: "0 40px", textAlign: "center" };
  const start = (
    <div style={frame}>
      <button type="button" className="gs-btn" onClick={() => fileInput.current.click()}><Upload size={14} /> {tr("Choose a file…")}</button>
      <div style={small}>{emitNote()}</div>
    </div>
  );
  const wavelengths = (
    <div style={frame}>
      {!wl && <div style={small}>{tr("The file does not say its band wavelengths. Load its ENVI header (.hdr) or paste the list (nm or µm).")}</div>}
      <div style={{ display: "flex", gap: 8, alignItems: "flex-start", width: "min(640px, 100%)" }}>
        <button type="button" className="gs-btn" onClick={() => hdrInput.current.click()}>{tr("Load .hdr…")}</button>
        <textarea dir="ltr" autoFocus={!!wl} value={wlText} onChange={(e) => setWlText(e.target.value)} rows={3} style={{ ...sel, flex: 1, minWidth: 0, fontFamily: "monospace" }} aria-label={tr("Band wavelengths")} placeholder="381.0, 388.4, 395.8, …" />
        <button type="button" className="gs-btn" onClick={() => applyList(wlText, tr("pasted"))} disabled={!wlText.trim()}>{tr("Use")}</button>
        {wl && <button type="button" className="gs-btn" onClick={() => setEditWl(false)}>{tr("Back")}</button>}
      </div>
    </div>
  );
  const left = () => (
    <div style={{ width: Math.max(boxW, 340), flex: "none", display: "flex", flexDirection: "column", gap: 8 }}>
      {picture ? <CubePicture picture={picture} cols={file.width} rows={file.height} at={at} k={k} outlines={outlinesOn ? outlines : null} w={boxW} h={ph} label={ask} onPick={readPixel} />
        : <div role="status" style={{ width: boxW, height: ph, borderRadius: 6, background: "#dfe3e8", display: "flex", alignItems: "center", justifyContent: "center", ...small }}>{pictures ? "" : tr("Reading…")}</div>}
      <div style={row}>
        <select value={view} onChange={(e) => setView(e.target.value)} style={{ ...sel, width: 190 }} aria-label={tr("Picture")}>
          <option value="natural" disabled={!viewBands(wl, "natural", file.empty || [])}>{tr("Natural colour")}</option>
          <option value="swir" disabled={!viewBands(wl, "swir", file.empty || [])}>{tr("Short-wave infrared")}</option>
        </select>
        <label style={tick} title={outlines.length ? undefined : tr("No map units here.")}><input type="checkbox" checked={outlinesOn && outlines.length > 0} disabled={!outlines.length} onChange={(e) => setOutlinesOn(e.target.checked)} />{tr("Map outlines")}</label>
      </div>
      <div style={row}>
        <Segmented label={tr("Pixels")} heading={null} options={[[1, tr("One pixel")], [3, tr("Mean of 3 × 3")]]} value={k} onChange={changeSize} />
        {spec && !reading && <span style={{ fontSize: "var(--font-size-sm)" }}>{stat(tr("Pixels"), `${spec.spectra.length} / ${spec.asked}`, { style: spec.spectra.length < spec.asked ? amber : undefined })}</span>}
      </div>
    </div>
  );
  const graph = (
    <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
      <div style={{ ...row, minHeight: 24 }} aria-live="polite">
        <b style={{ fontWeight: at ? 600 : 500 }}>{at ? <bdi dir="ltr" data-pixel-at="">{placeText(at.col, at.row)}</bdi> : graphName}</b>
        {dash && here && <span style={{ marginInlineStart: "auto", color: "#c2541f", fontWeight: 600 }}><bdi dir="ltr" aria-hidden="true" style={{ letterSpacing: 1 }}>- - -</bdi>&nbsp; <bdi>{mineral}</bdi></span>}
      </div>
      {here ? <div style={{ opacity: reading ? 0.5 : 1 }}><CubeSpectrum wl={wl} mean={here.mean} lo={spec.spectra.length > 1 ? here.lo : null} hi={spec.spectra.length > 1 ? here.hi : null} empty={file.empty} library={library} removed={removed && can && without} name={graphName} w={gw} h={gh} /></div>
        : <div style={{ height: gh, boxSizing: "border-box", border: "1px dashed var(--color-border)", borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--color-text-muted)" }}>{!at ? ask : reading ? tr("Reading…") : tr("No data at this pixel.")}</div>}
      <div style={{ ...row, minHeight: 32 }}>
        <label style={tick}><input type="checkbox" checked={removed && can} disabled={!can} onChange={(e) => setRemoved(e.target.checked)} />{without}</label>
        {mode === "match" && kind !== "rx" && here && <button type="button" className="gs-btn" style={{ marginInlineStart: "auto" }} aria-pressed={isRef} disabled={reading} onClick={useAsReference}>{isRef ? `✓ ${tr("Reference")}` : tr("Use as reference")}</button>}
      </div>
    </div>
  );
  const reference = kind !== "rx" && (<>
    <div style={{ ...row, alignItems: "flex-end" }}>
      <Segmented label={tr("Reference")} options={[["pixel", tr("Pixel")], ["usgs", tr("USGS mineral")], ["paste", tr("Paste"), tr("Wavelength and reflectance lines (µm or nm), fitted to the file's bands.")]]} value={refKind}
        onChange={(v) => { setRefKind(v); if (v === "usgs" && !usgs) loadUsgsSubset().then(setUsgs).catch(() => setUsgs(false)); }} />
      <div style={{ ...row, gap: 7, minHeight: 32, fontSize: "var(--font-size-sm)" }}>
        {refKind === "pixel" && (pixelRef ? <><bdi dir="ltr">{placeText(pixelRef.col, pixelRef.row)}</bdi>{pixelRef.k === 1 ? <span className="ge-stat">{tr("One pixel")}</span> : stat(tr("Mean of"), pixelRef.n)}</> : <span style={small}>{tr("Click a pixel, then Use as reference.")}</span>)}
        {refKind === "usgs" && ( /* TASKS.csv #3514 */
          <select value={mineral} onChange={(e) => setMineral(e.target.value)} style={{ ...sel, width: 170 }} aria-label={tr("Mineral from the USGS spectral library")}>
            <option value="">{usgs === false ? tr("The USGS library could not be loaded") : tr("Choose…")}</option>
            {(usgs?.spectra || []).map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
          </select>
        )}
        {bandsChip}
      </div>
    </div>
    {refKind === "usgs" && <div style={small} title={refName || undefined}>{tr("USGS Spectral Library Version 7, public domain (Kokaly et al., 2017).")}</div>}
    {refKind === "paste" && <textarea dir="ltr" value={refText} onChange={(e) => setRefText(e.target.value)} rows={3} style={{ ...sel, width: "100%", boxSizing: "border-box", fontFamily: "monospace" }} aria-label={tr("Reference spectrum")} placeholder={"wavelength, reflectance\n2.20, 0.31\n2.25, 0.28"} />}
    {refKind === "paste" && refText.trim() && !ref && red(tr("Fewer than three wavelength and reflectance pairs found."))}
    {covers && covers.share < 0.8 && red(tooFew(covers.share))}
  </>);
  const featureBox = (<>
    <div style={row}>
      <label style={tick}><input type="checkbox" checked={products.depth} onChange={(e) => setProducts((p) => ({ ...p, depth: e.target.checked }))} />{tr("Depth map")}</label>
      <label style={tick}><input type="checkbox" checked={products.wavelength} onChange={(e) => setProducts((p) => ({ ...p, wavelength: e.target.checked }))} />{tr("Wavelength map")}</label>
      <label style={tick} title={tr("Below this depth there is no real feature: the wavelength is left blank there.")}>{tr("Minimum depth")}<NumberInput min="0" step="0.01" allowEmpty value={minDepth === "" || minDepth == null ? null : minDepth} onChange={(n) => setMinDepth(n == null ? "" : String(n))} style={{ ...sel, width: 64 }} aria-label={tr("Minimum depth")} /></label>
    </div>
    {win.length < 5 && red(tr("Only {n} band(s) between {lo} and {hi} nm: this feature cannot be mapped.", { n: win.length, lo: f.lo, hi: f.hi }))}
  </>);
  const controls = (
    <div style={{ borderTop: "1px solid var(--color-border-subtle)", paddingTop: 10, display: "flex", flexDirection: "column", gap: 9 }}>
      <div style={{ ...row, alignItems: "flex-end" }}>
        <Field label={tr("What to map")}><select value={mode} onChange={(e) => setMode(e.target.value)} style={wide} aria-label={tr("What to map")}>{/* TASKS.csv #2003 */}
          <option value="match">{tr("Reference spectrum, or anomalies")}</option>
          <option value="feature">{tr("An absorption feature")}</option>
        </select></Field>
        {mode === "match"
          ? <Field label={tr("Method")}><select value={kind} onChange={(e) => setKind(e.target.value)} style={{ ...wide, width: 190 }} title={METHODS[kind][1]} aria-label={tr("Spectral matching method")}>{Object.entries(METHODS).map(([v, [name, tip]]) => <option key={v} value={v} title={tip}>{name}</option>)}</select></Field>
          : <Field label={tr("Feature")} title={tr(f.what)}><select value={feature} onChange={(e) => setFeature(e.target.value)} style={wide} aria-label={tr("Absorption feature")}>{Object.entries(FEATURES).map(([v, x]) => <option key={v} value={v}>{tr(x.label)}</option>)}</select></Field>}
      </div>
      {mode === "match" ? reference : featureBox}
    </div>
  );
  return (
    <div style={{ flex: "1 1 100%", minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", gap: 11 }}>
      {inputs}
      <div style={{ ...row, gap: 14 }}>
        {modes}
        {file && <div style={{ ...row, gap: 7, minWidth: 0, fontSize: "var(--font-size-sm)" }}>
          <b title={file.file.name} style={{ fontSize: "var(--font-size-base)", maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><bdi dir="ltr">{file.file.name}</bdi></b>
          {stat(tr("Bands"), file.bands)}
          {wl && stat("", `${lo.toLocaleString()}–${hi.toLocaleString()} nm`, { title: tr("{n} wavelengths, {lo}-{hi} nm, {source}.", { n: wl.length, lo, hi, source: wlSource }) })}
          {stat("", `${file.width.toLocaleString()} × ${file.height.toLocaleString()} px`)}
          <MoreMenu title={tr("More")} down data-cube-more="">
            {[[tr("Choose another file…"), () => fileInput.current.click()], ...(wl ? [[tr("Change wavelengths…"), () => setEditWl(true)]] : [])].map(([name, act]) => <button key={name} type="button" className="gs-btn" onClick={(e) => { e.currentTarget.closest("details").open = false; act(); }}>{name}</button>)}
          </MoreMenu>
        </div>}
      </div>
      <div ref={body} style={{ flex: 1, minHeight: 0, display: "flex", gap: 20 }}>
        {!file ? start : !wl || editWl ? wavelengths : <>{left()}<div ref={rightBox} style={{ flex: 1, minWidth: 0, overflowY: "auto", padding: "0 4px", margin: "0 -4px" /* room for the focus ring */, display: "flex", flexDirection: "column", gap: 11 }}>{graph}{controls}</div></>}
      </div>
      {error && <div role="alert" style={{ ...small, color: "var(--color-danger-fg)" }}>{error}</div>}
      {!bare && <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button className="gs-btn" onClick={onClose}>{tr("Cancel")}</button>
        <button className="gs-btn gs-btn--primary" onClick={run} disabled={!canRun}>{primaryLabel}</button>
      </div>}
    </div>
  );
}

// the size of a box, as it changes (its scroll bar left out)
function useSize() {
  const ro = useRef(null), [size, setSize] = useState({ w: 1140, h: 520 });
  const ref = useCallback((el) => {
    ro.current?.disconnect(); ro.current = null;
    if (!el || typeof ResizeObserver === "undefined") return;
    ro.current = new ResizeObserver(([e]) => setSize({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    ro.current.observe(el);
  }, []);
  return [ref, size];
}
