// TASKS.csv #4064 — the Geophysics tab's Borehole EM pane: downhole time-domain EM files (Maxwell / SMARTem tables, Crone PEM) read into holes, depths, components
// and gate readings (lib/downholeEm.js), matched to the project's holes, drawn as channel profiles down the hole with the decay at a picked depth, and added
// as numeric layers so the Strip log and the 3D View show them along the trace. It reads and draws; it does not model conductor plates.
// TASKS.csv #5779 (group 14, Matt's yes of 2026-12-27) — cards in the side panel (the files, the hole, the channel for the layers); the plots in the main area, every component on one depth axis.
import React, { useMemo, useRef, useState } from "react";
import { TaskPaneHeader } from "./Ribbon.jsx";
import { Radio, Upload } from "./icons.js";
import CardPane, { Chip, titleAndSub } from "./CardPane.jsx";
import { PickBox, Squares } from "./tileParts.jsx";
import InResultArea from "./InResultArea.jsx";
import { PlotBox, Power, ColourScale, Stepper, Key, decades, niceTicks, fmt, INK, GRID, FRAME, TEXT } from "./emPlots.jsx";
import { t as tr } from "../lib/i18n.js";
import { useStore } from "../lib/store.jsx";
import { useKeptPane, scopeOf } from "../lib/keptState.js"; // TASKS.csv #5477
import { arrMin, arrMax } from "../lib/arrayStats.js"; // no Math.min / max spread (#371)
import { readDownholeEm, downholeEmKind, matchEmHoles, emLayerRows, defaultChannel, symlog, sortComps, holesFromLayers } from "../lib/downholeEm.js";
import { emLayerId } from "../lib/customLayerId.js"; // TASKS.csv #5777

const VIR = ["#440154", "#414487", "#2a788e", "#22a884", "#7ad151", "#fde725"]; // early gates purple, late yellow
const gateColour = (k, m) => VIR[Math.round((m > 1 ? k / (m - 1) : 0) * (VIR.length - 1))];
const COMP_COLOUR = { A: "#1f77b4", Z: "#1f77b4", U: "#d95f02", X: "#d95f02", V: "#1b9e77", Y: "#1b9e77" };
const NONE = { files: [], assign: {}, key: null, depth: null, ch: null };

// one component's own scale: its readings on a signed log-like axis, the zero line inside it
function compScale(stations) {
  const abs = [];
  for (const s of stations) for (const v of s.values) if (v === v) abs.push(Math.abs(v));
  abs.sort((a, b) => a - b);
  const med = abs.length ? abs[abs.length >> 1] : 1, lin = med > 0 ? med / 50 : 1;
  let a = Infinity, b = -Infinity;
  for (const s of stations) for (const v of s.values) { const q = symlog(v, lin); if (q === q) { if (q < a) a = q; if (q > b) b = q; } }
  if (!Number.isFinite(a)) { a = -1; b = 1; }
  if (b - a < 1e-6) b = a + 1;
  return { lin, lo: Math.min(a, 0), hi: Math.max(b, 0) };
}

// one hole's channels down the hole, a panel for each component, depth running down; each gate is a line of its readings, the chosen channel's the thick one. Click for a depth.
export function Profiles({ src, comps, depths, sel, ch, onPick, width: W, height: H }) {
  const pl = 42, pb = 22, pt = 22, pr = 2, gap = 14, cw = (W - pl - pr - gap * (comps.length - 1)) / comps.length, d0 = depths[0], d1 = Math.max(depths[depths.length - 1], d0 + 1);
  const ref = useRef(null), sy = (d) => pt + ((d - d0) / (d1 - d0)) * (H - pt - pb), m = Math.min(src.nch, 64), ticks = niceTicks(d0, d1, Math.max(3, Math.floor((H - pt - pb) / 38)));
  const drawn = useMemo(() => comps.map((c, i) => {
    const st = src.comps[c], { lin, lo, hi } = compScale(st), x0 = pl + i * (cw + gap), sx = (q) => x0 + 3 + ((q - lo) / (hi - lo)) * (cw - 6), inv = (q) => Math.sign(q) * lin * (10 ** Math.abs(q) - 1), lines = [];
    for (let k = 0; k < m; k++) {
      let p = "", pen = false;
      for (const s of st) { const q = symlog(s.values[k], lin); if (q === q) { p += `${pen ? "L" : "M"}${sx(q).toFixed(1)},${sy(s.depth).toFixed(1)}`; pen = true; } else pen = false; }
      if (p) lines.push(<path key={k} d={p} fill="none" stroke={gateColour(k, m)} strokeWidth={k + 1 === ch ? 2.4 : 0.9} />);
    }
    return { c, x0, zero: sx(0), ends: [fmt(inv(lo)), fmt(inv(hi))], lines };
  }), [src, comps.join(), W, H, ch]);
  const pick = (e) => {
    const y = e.clientY - ref.current.getBoundingClientRect().top, d = d0 + ((y - pt) / (H - pt - pb)) * (d1 - d0);
    onPick(depths.reduce((best, x) => (Math.abs(x - d) < Math.abs(best - d) ? x : best)));
  };
  const name = tr("Channels down the hole: click a depth.");
  return (
    <svg ref={ref} width={W} height={H} style={{ cursor: "crosshair" }} onClick={pick} role="img" aria-label={name}><title>{name}</title>
      <text x={0} y={14} fontSize={TEXT} fill={INK}>m</text>
      {ticks.map((d) => <text key={d} x={pl - 5} y={sy(d) + 4} fontSize={TEXT} textAnchor="end" fill={INK}>{d}</text>)}
      {drawn.map(({ c, x0, zero, ends, lines }) => <g key={c} data-component={c}>
        {ticks.map((d) => <line key={d} x1={x0} x2={x0 + cw} y1={sy(d)} y2={sy(d)} stroke={GRID} />)}
        <line x1={zero} x2={zero} y1={pt} y2={H - pb} stroke={INK} strokeWidth={0.8} strokeDasharray="2 2" />
        {lines}
        {sel != null && <line x1={x0} x2={x0 + cw} y1={sy(sel)} y2={sy(sel)} stroke="var(--color-text)" strokeDasharray="4 3" />}
        <rect x={x0} y={pt} width={cw} height={H - pt - pb} fill="none" stroke={FRAME} />
        <text x={x0 + cw / 2} y={14} fontSize="var(--font-size-base)" fontWeight="700" textAnchor="middle" fill="var(--color-text)">{c}</text>
        <text x={x0} y={H - 6} fontSize={TEXT} fill={INK}>{ends[0]}</text>
        <text x={x0 + cw} y={H - 6} fontSize={TEXT} textAnchor="end" fill={INK}>{ends[1]}</text>
      </g>)}
    </svg>
  );
}

// the decay at one depth: gate time (or gate number) against the reading, on a signed log scale; a negative reading is an open ring; a line at the chosen channel
export function Decay({ rows, times, nch, ch, width: W, height: H }) {
  const pl = 46, pb = 38, pt = 8, pr = 10, xs = Array.from({ length: nch }, (_, k) => (times ? times[k] : k + 1)), pos = xs.filter((x) => x > 0).map(Math.log10);
  const a = arrMin(pos.length ? pos : [0]), b = arrMax(pos.length ? pos : [1]), x0 = a - 0.08, x1 = Math.max(b, a + 0.5) + 0.08;
  const abs = rows.flatMap((r) => r.values.filter((v) => v === v && v !== 0).map((v) => Math.log10(Math.abs(v))));
  const lo = abs.length ? Math.floor(arrMin(abs)) : 0, hi = abs.length ? Math.max(lo + 1, Math.ceil(arrMax(abs))) : 1;
  const sx = (l) => pl + ((l - x0) / (x1 - x0)) * (W - pl - pr), sy = (l) => pt + ((hi - l) / (hi - lo)) * (H - pt - pb), at = ch && xs[ch - 1] > 0 ? sx(Math.log10(xs[ch - 1])) : null;
  return (
    <svg width={W} height={H} role="img" aria-label={tr("Decay at the picked depth.")}>
      {decades(lo, hi, H - pt - pb).map(({ l, said }) => <g key={`y${l}`}><line x1={pl} x2={W - pr} y1={sy(l)} y2={sy(l)} stroke={GRID} />{said && <Power l={l} x={pl - 5} y={sy(l) + 4} textAnchor="end" />}</g>)}
      {decades(Math.ceil(x0), Math.floor(x1), W - pl - pr, 40).map(({ l, said }) => <g key={`x${l}`}><line x1={sx(l)} x2={sx(l)} y1={pt} y2={H - pb} stroke={GRID} />{said && <Power l={l} x={sx(l)} y={H - pb + 15} textAnchor="middle" />}</g>)}
      <text x={(pl + W - pr) / 2} y={H - 5} fontSize={TEXT} textAnchor="middle" fill={INK}>{times && "ms"}{!times && tr("Gates")}</text>
      {at != null && <g><line x1={at} x2={at} y1={pt} y2={H - pb} stroke="var(--color-accent)" strokeWidth={2} /><text x={at > W - 60 ? at - 5 : at + 5} y={pt + 13} fontSize={TEXT} textAnchor={at > W - 60 ? "end" : "start"} fill="var(--color-accent-dark)">{`CH${ch}`}</text></g>}
      {rows.map((r) => r.values.map((v, k) => { if (!(v === v) || v === 0 || !(xs[k] > 0)) return null; const c = COMP_COLOUR[r.comp] || "#555"; return <circle key={`${r.comp}${k}`} cx={sx(Math.log10(xs[k]))} cy={sy(Math.log10(Math.abs(v)))} r={3} fill={v > 0 ? c : "var(--color-bg)"} stroke={c} strokeWidth={1.3} />; }))}
      <rect x={pl} y={pt} width={W - pl - pr} height={H - pt - pb} fill="none" stroke={FRAME} />
    </svg>
  );
}

export default function BoreholeEmPane({ collars, customLayers, setCustomLayers, pendingFiles = null, onPendingDone = null, resultSlot = null, onClose }) {
  const { getProjectToken } = useStore();
  const [st, save] = useKeptPane(scopeOf(getProjectToken()), "bhem.pane", NONE); // between visits, per project (#5477)
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const holeIds = useMemo(() => (collars || []).map((c) => String(c.hole_id)).filter(Boolean), [collars]);

  // every hole of the files read this session (each one a source), then the project's layers that came from this reader
  const sources = useMemo(() => {
    const out = [];
    st.files.forEach((f, fi) => f.holes.forEach((h) => out.push({ key: `${f.name}\u0001${h.id}`, fileIndex: fi, file: f.file, units: f.units, times: f.times?.centres || null, nch: f.nch, id: h.id, comps: h.comps, matched: st.assign[`${f.name}\u0001${h.id}`] ?? f.match[h.id]?.hole ?? "" })));
    const seen = new Set(out.map((s) => `${s.file}|${s.matched || s.id}`));
    const merged = new Map();
    for (const h of holesFromLayers(customLayers)) {
      const k = `${h.file}|${h.id}`; if (seen.has(k)) continue;
      let s = merged.get(k);
      if (!s) merged.set(k, (s = { key: `l:${k}`, fileIndex: -1, file: h.file, units: h.units, times: h.times, nch: h.nch, id: h.id, comps: {}, matched: h.id, fromProject: true }));
      Object.assign(s.comps, h.comps);
    }
    return [...out, ...merged.values()];
  }, [st.files, st.assign, customLayers]);
  const src = sources.find((s) => s.key === st.key) || sources[0] || null;
  const comps = src ? sortComps(Object.keys(src.comps)) : [];
  const depths = useMemo(() => [...new Set(comps.flatMap((c) => src.comps[c].map((s) => s.depth)))].sort((a, b) => a - b), [src]); // every component's stations: they share the depth axis
  const nch = src?.nch || 0;
  const ch = st.ch && st.ch <= nch ? st.ch : defaultChannel(nch);
  const depth = st.depth != null && depths.includes(st.depth) ? st.depth : depths[0] ?? null, at = depths.indexOf(depth), toDepth = (d) => save({ ...st, depth: d });
  const decayRows = src && depth != null ? comps.map((c) => { const s = src.comps[c].find((x) => x.depth === depth); return s ? { comp: c, values: s.values } : null; }).filter(Boolean) : [];
  const times = src?.times && src.times.length === nch && src.times.some((t) => t > 0) ? src.times : null, timeOf = (k) => (times ? times[k - 1] : null);

  const open = async (list) => {
    const files = [...(list || [])];
    if (!files.length) return;
    setBusy(true); setMsg({ info: true, text: tr("Reading {n} file(s)…", { n: files.length }) });
    await new Promise((r) => setTimeout(r, 0));
    const companions = {}, texts = [];
    for (const f of files) { const text = await f.text(); if (/\.chn$/i.test(f.name) || downholeEmKind(text.slice(0, 8000), f.name) === "chn") companions[f.name] = text; else texts.push([f, text]); }
    const read = [], problems = [];
    for (const [f, text] of texts) {
      try {
        const r = readDownholeEm(text, f.name, companions);
        const ids = r.holes.map((h) => h.id), match = {};
        for (const m of matchEmHoles(ids, holeIds)) match[m.id] = m;
        read.push({ ...r, name: f.name, match });
      } catch (e) { problems.push(tr("{name}: {why}", { name: f.name, why: e?.message || String(e) })); }
    }
    const next = { ...st, files: [...st.files.filter((x) => !read.some((r) => r.name === x.name)), ...read], key: read.length ? `${read[0].name}\u0001${read[0].holes[0].id}` : st.key };
    save(next);
    setMsg(problems.length ? { text: problems.join(" ") } : null); // what was read stands on the Files card
    setBusy(false);
  };
  // dropped on the tab (GeophysicsModule hands them over once)
  const handedRef = useRef(null);
  if (pendingFiles && handedRef.current !== pendingFiles) { handedRef.current = pendingFiles; Promise.resolve().then(() => { open(pendingFiles); onPendingDone?.(); }); }

  const fileHoles = sources.filter((s) => !s.fromProject), stationsOf = (h) => arrMax(Object.values(h.comps).map((c) => c.length));
  // the layers: one per component, over the file's matched holes; the ones from this file are replaced, their style kept (same id)
  const addLayers = (s) => {
    if (!s || s.fromProject) return;
    const f = st.files[s.fileIndex];
    const holesOf = f.holes.filter((h) => (st.assign[`${f.name}\u0001${h.id}`] ?? f.match[h.id]?.hole));
    if (!holesOf.length) { setMsg({ text: tr("No hole is matched yet.") }); return; }
    const idOf = (h) => st.assign[`${f.name}\u0001${h.id}`] ?? f.match[h.id].hole;
    const cs = sortComps([...new Set(holesOf.flatMap((h) => Object.keys(h.comps)))]);
    const t = timeOf(ch);
    setCustomLayers((p) => {
      let next = p;
      for (const c of cs) {
        const rows = emLayerRows(holesOf, c, ch, idOf);
        const id = emLayerId(next, f.file, c);
        const layer = { id, name: `EM ${c} · ${f.file} · CH${ch}${t != null ? ` (${fmt(t)} ms)` : ""}`, rows, unit: f.units || null, defaultRampScale: "linear", em: { component: c, nch: f.nch, times: f.times?.centres || null, widths: f.times?.widths || null, units: f.units || "", file: f.file, format: f.format, valueChannel: ch } };
        next = next.some((l) => l.id === id) ? next.map((l) => (l.id === id ? { ...l, ...layer, rev: (l.rev || 0) + 1 /* #5709 — the 3D view takes the new rows */ } : l)) : [...next, layer];
      }
      return next;
    });
    setMsg({ info: true, text: tr("Added {n} layer(s), {ch}, {h} hole(s).", { n: cs.length, ch: `CH${ch}`, h: holesOf.length }) });
  };

  const span = (a, b, unit) => <bdi dir="ltr"><b>{a === b ? a : `${a}–${b}`}</b> {unit}</bdi>, timesSpan = (t) => (t ? `${fmt(t[0])}–${fmt(t[t.length - 1])} ms` : "");
  const cautions = st.files.map((f) => [...f.warnings, f.times ? "" : f.timesNote || tr("No gate times.")].filter(Boolean).map((w) => `${f.name}: ${w.replace(/\.$/, "")}.`)).flat();
  const caution = cautions.map((w) => <span key={w} className="cp-warn" style={{ display: "block" }}>{w}</span>);
  const openAll = tr("Open borehole EM files…"), ask = () => fileRef.current?.click(), unmatched = src && !src.fromProject && !src.matched;
  const noMatch = tr("No project hole matches: choose one."), holeWord = tr("Hole"), gatesOf = (n) => tr("{n} gates", { n }), stationCount = (n) => tr("{n} stations", { n: n.toLocaleString() });
  const filesCard = (<>
    <input ref={fileRef} type="file" multiple accept=".tem,.pem,.stp,.chn,.txt,.dat" style={{ display: "none" }} onChange={(e) => { const f = [...(e.target.files || [])]; e.target.value = ""; open(f); }} aria-label={tr("Borehole EM files")} />
    {!st.files.length ? <button type="button" disabled={busy} onClick={ask} className="gs-btn gs-btn--block" style={{ justifyContent: "center", marginBottom: 0 }}><Upload size={14} />{" "}{openAll}</button> : (<>
      <div className="cp-files">{st.files.map((f) => <div key={f.name}><b>{f.name}</b><span>{gatesOf(f.nch)}{f.times?.centres && <> · <bdi dir="ltr">{timesSpan(f.times.centres)}</bdi></>}</span></div>)}</div>
      {caution}
      <div className="cp-note">{[...new Set(st.files.map((f) => f.format))].join(", ")}</div>
      <Squares items={[{ id: "open", Icon: Upload, label: tr("Open…"), title: openAll, disabled: busy, onClick: ask }]} />
    </>)}
  </>);
  const holeCard = src && (<>
    <PickBox label={holeWord} value={src.key} onChange={(v) => save({ ...st, key: v, depth: null })} short={src.id} options={sources.map((s) => [s.key, `${s.id}${s.matched && s.matched !== s.id ? ` → ${s.matched}` : ""}${s.matched ? "" : ` (${tr("no project hole")})`}`])} />
    {src.fromProject ? <div className="cp-note">{tr("From a project layer.")}</div>
      : <PickBox label={tr("Project hole")} value={src.matched || ""} onChange={(v) => save({ ...st, assign: { ...st.assign, [src.key]: v } })} options={[["", tr("— none")], ...holeIds.map((h) => [h, h])]} />}
    {unmatched && <div className="cp-warn">{noMatch}</div>}
    <div className="cp-chips"><Chip>{stationCount(stationsOf(src))}</Chip><Chip>{span(fmt(depths[0]), fmt(depths[depths.length - 1]), "m")}</Chip><Chip>{gatesOf(nch)}</Chip>{times && <Chip><bdi dir="ltr">{timesSpan(times)}</bdi></Chip>}</div>
  </>);
  return (
    <div>
      <TaskPaneHeader {...titleAndSub(tr("Borehole EM (downhole TEM and PEM)"))} helpId="borehole-em" icon={Radio} tone="data" onClose={onClose} />
      <CardPane id="bhem" label={tr("Borehole EM")} one message={msg && { text: msg.text, level: msg.info ? "info" : "warn" }}
        steps={[
          { key: "files", label: st.files.length === 1 ? tr("1 file") : tr("{n} files", { n: st.files.length }), head: !!st.files.length, open: !st.files.length, body: filesCard,
            sum: st.files.length > 0 && <>{tr("{m} / {n} holes matched", { m: fileHoles.filter((s) => s.matched).length, n: fileHoles.length })} · {stationCount(fileHoles.reduce((n, s) => n + stationsOf(s), 0))}{caution}</> },
          src && { key: "hole", label: holeWord, head: false, body: holeCard, sum: <><bdi dir="ltr">{src.id}{src.matched && src.matched !== src.id ? ` → ${src.matched}` : ""}</bdi>{unmatched && <span className="cp-warn" style={{ display: "block" }}>{noMatch}</span>}</> },
        ].filter(Boolean)}
        fineTune={src && !src.fromProject && (
          <div className="tl-card">
            <PickBox label={tr("Channel for the layers")} value={String(ch)} onChange={(v) => save({ ...st, ch: Number(v) })} options={Array.from({ length: nch }, (_, i) => [String(i + 1), `CH${i + 1}${timeOf(i + 1) != null ? ` · ${fmt(timeOf(i + 1))} ms` : ""}`])} />
            <div className="cp-note">{tr("One layer per component, for this file's holes. Every channel is kept.")}</div>
          </div>)}
        action={src && !src.fromProject ? { label: tr("Add as layers"), onClick: () => addLayers(src) } : null} />
      {src && depths.length > 0 && <InResultArea slot={resultSlot} wide view={tr("Plots")} id="bhem" of={st.files} head={<><b><bdi>{src.id}</bdi></b>{src.matched && src.matched !== src.id && <span>{tr("project hole {h}", { h: src.matched })}</span>}</>}>
        <div className="cp-main" data-tiles="">
          <div className="em-cols">
            <div className="tl-card" style={{ flex: "3 1 380px" }}>
              <div className="em-head"><b>{tr("Channels down the hole")}</b><span>{tr("signed log scale")}</span><ColourScale colours={VIR} from={times ? fmt(times[0]) : "CH1"} to={times ? fmt(times[nch - 1]) : `CH${nch}`} unit={times && "ms"} /></div>
              <PlotBox min={300}>{(w, h) => <Profiles src={src} comps={comps} depths={depths} sel={depth} ch={src.fromProject ? null : ch} onPick={toDepth} width={w} height={h} />}</PlotBox>
            </div>
            <div className="tl-card" style={{ flex: "1 1 220px" }}>
              <div className="em-head"><b>{tr("Decay at")}</b><Stepper before={{ name: tr("The station above"), off: at <= 0, go: () => toDepth(depths[at - 1]) }} after={{ name: tr("The station below"), off: at >= depths.length - 1, go: () => toDepth(depths[at + 1]) }}><bdi dir="ltr">{fmt(depth)} m</bdi></Stepper>{src.units && <span><bdi>{src.units}</bdi></span>}</div>
              <div className="em-keys">{decayRows.map((r) => <Key key={r.comp} mark="dot" colour={COMP_COLOUR[r.comp] || "#555"}>{r.comp}</Key>)}<Key mark="ring">{tr("negative")}</Key></div>
              <PlotBox min={240} max={420}>{(w, h) => <Decay rows={decayRows} times={times} nch={nch} ch={src.fromProject ? null : ch} width={w} height={h} />}</PlotBox>
            </div>
          </div>
        </div>
      </InResultArea>}
    </div>
  );
}
