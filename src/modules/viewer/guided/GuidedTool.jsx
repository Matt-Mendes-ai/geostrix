// TASKS.csv #3908 (the #3901 redesign, batch P7a; Matt, 2026-11-18: the guided tools live in StrixViewer, under its Model button) — the shared
// shell every guided tool uses, and the "Start here" card that lists them. A card over the view, not a dialog:
//   1. one sentence on what the tool makes;
//   2. one question, already answered from the logs (lib/auto/autoUnits.js) with the reason, for the user to accept or change;
//   3. "Build it for me": the model's size and detail from lib/auto/autoSurface.js, then the existing engine (the stack or implicit run), one
//      run at a time; its progress and Cancel are the engine's own, in the status bar;
//   4. the result card: what was built and "what I chose and why"; "Change these" opens today's full form, filled in;
//   5. when the data cannot support it, nothing is built and the card says why.
// Lazy: ViewerModule.jsx loads this file the first time the Model menu is used (nothing in the startup chunk).
// TASKS.csv #4035 (guided modelling row 5) — "Start here" is now the guide (GuideSteps.jsx: seven steps, a strip of dots, the route cards); a press
// outside it, Escape or a pane it opens shrinks it to one bar (GuideBar.jsx) instead of closing it, in StrixViewer and in 3D Modelling. The single
// cards (Model menu, a step's door) close as #3969 set.
import { retryLazy } from "../../../lib/lazyRetry.js";
import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useDismiss } from "../../../lib/useDismiss.js"; // TASKS.csv #3969
import { X } from "../../../components/icons.js";
import { useStore } from "../../../lib/store.jsx";
import { openHelp } from "../../../lib/help.js";
import { t as tr } from "../../../lib/i18n.js";
import { autoSurface, QUICK_RESOLUTION, runReasons } from "../../../lib/auto/autoSurface.js"; // runReasons: #4206
import { roleForLithology } from "../../../lib/layers.js";
import { toolById } from "./guidedTools.js";
import { useModuleAction } from "../../../lib/menuRequests.js";
import GuideBar from "./GuideBar.jsx"; // TASKS.csv #4035
import { metresBlock } from "../../../lib/metresBlock.js"; // TASKS.csv #5340
import { MetresNote } from "../../../components/MetresOnly.jsx";
import { VeinCardResult } from "../panes/VeinParts.jsx"; // TASKS.csv #5585
import NumberInput from "../../../components/NumberInput.jsx";
import { trendInUse } from "../../../lib/trend.js"; // TASKS.csv #5544
import { GUIDE_CARD } from "../../../lib/viewer/toastBox.js"; // TASKS.csv #5610
// the guide and its facts load when Start here first opens (about 29 KB minified): the single cards do not pay for it
const GuideSteps = retryLazy(() => import("./GuideSteps.jsx"));

const card = { position: "absolute", ...GUIDE_CARD, maxHeight: "calc(100% - 24px)", overflowY: "auto", zIndex: 30, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 8, boxShadow: "0 6px 20px rgba(0,0,0,0.14)", padding: 14, color: "var(--color-text)", fontSize: "var(--font-size-base)", lineHeight: 1.45 };
const head = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6, fontSize: "var(--font-size-lg)", fontWeight: "var(--font-weight-title)" };
const muted = { color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)" };

// api (from ViewerModule.jsx, one line): { runStackModel, runImplicitModel, runVeinModel, computeIntercepts, modelResolution, setModelResolution,
//   busy (any model run), surfaces, setStackUnits, setImplicitTarget, setVeinTarget, openPane(pane) }
// A tool may bring its own automatic settings (#3909): auto(ctx, value) -> an autoResult, prepare(api, values) to put them in place, ready(api,
// values) once they have rendered, result(builtSurfaces) for extra lines, actions [{ label, run(api) }]; without them the model's size and
// detail come from autoSurface on the tool's contacts.
// TASKS.csv #4260 (10) — a second guided build put a second 'Base of …' beside the first: the surfaces each card built this session, by card and name
const builtByCard = new Map();
export default function GuidedTool({ tool: toolId, setTool, api }) {
  const store = useStore() || {};
  const rows = store.layers?.litho || [];
  const ctx = useMemo(() => {
    let cache = null;
    const mcodes = store.modellingCodes?.codes || [];
    return { shownElements: api?.shownElements || [] /* #4179 */, rows, veins: store.layers?.vein || [], structures: store.layers?.structure || [], alt: store.layers?.alt || [] /* #3932 batch 3 */, custom: store.customLayers || [] /* #4210 */, assays: store.assays || [], survey: store.survey || [] /* #3922: the Grade model's sample positions */, gradePrep: api?.gradePrep || null /* #5068 */, assayElements: store.assayElements || [], hasDensity: (store.layers?.sg || []).length > 0, gradeTrend: trendInUse(store.structuralTrends, "gradeShell"), collars: store.collars || [], hasTerrain: !!store.terrain, describe: () => "", target: (v) => (mcodes.some((c) => c.name === v) ? `mcode:${v}` : v), roleOf: (v) => mcodes.find((c) => c.name === v)?.role || roleForLithology(v), isCover: (v) => (mcodes.find((c) => c.name === v)?.role || roleForLithology(v)) === "overburden", intercepts: () => (cache ||= (api.computeIntercepts?.() || []).filter((c) => c.layerKey === "litho")) };
  }, [rows, store.layers, store.customLayers, store.collars, store.terrain, store.modellingCodes, store.assays, store.survey, store.assayElements, store.structuralTrends, api?.shownElements, api?.gradePrep]); // api.computeIntercepts follows the same logs; shownElements: #4179
  const tool = toolById(toolId);
  // #4035 — the guide: its bar, the step pressed in it, the step it shows (named by the bar), and the notices from before it opened (a failure
  // after that adds its Next buttons)
  const [bar, setBar] = useState(false), [viewId, setViewId] = useState(null), shown = useRef(null), since = useRef(api.notices?.length || 0);
  // back to the card from the bar (its button, Model > Start here, the Guide button): on the step it was on (the saved place, #4032) while that
  // step is still open, else the next open one: a pane opened from step 3 that finished step 3 returns the person to step 4
  const reopen = () => { setViewId(null); setBar(false); };
  const fromGuide = useRef(false); // the card on show was opened by the guide (not the Model menu)
  useModuleAction(["guided-open"], (a, p) => { fromGuide.current = false; reopen(); });
  const quit = () => setTool(null);
  // a card the guide opens may start on the guide's choice (Rock layers on the Strat. stack's units, design step 4) instead of its own suggestion
  const [preset, setPreset] = useState(null);
  const openCard = (id, value) => { fromGuide.current = true; setBar(false); setPreset(value?.length ? { id, value } : null); setTool(id); }; // its Start here returns to the card; a dismissal, to the bar (live: an effect that reset the bar undid that)
  // a card the guide opened goes back to the guide's bar when dismissed: found live on WA lode gold, Rock layers' own run asked "a unit returns
  // after another… Run the stack anyway?" and that dialog closed the card, and the guide with it (#3969 closes a card when a dialog opens)
  const close = !tool ? () => setBar(true) : fromGuide.current ? () => { setTool("start"); setBar(true); } : quit;
  // TASKS.csv #3969 — it stayed drawn over a dialog opened after it (Best intercepts): it closes when a modal dialog opens, on a press
  // outside it (another ribbon button, the view) and on Escape. A build under way goes on (its progress and Cancel are in the status bar).
  const box = useRef(null);
  useDismiss(true, (n) => !!box.current?.contains(n), close);
  if (!tool && bar) {
    const at = shown.current || { n: 1, of: 7, title: "Your data" }; // the step the guide showed (GuideSteps fills it)
    return <div ref={box} data-guided-card=""><GuideBar n={at.n} of={at.of} title={at.title} open={reopen} close={quit} /></div>;
  }
  return (
    <div ref={box} data-guided-card="">
      {!tool ? (
        <div style={card} role="dialog" aria-label={tr("Start here")}>
          <Header title="Start here" close={quit} />
          <Suspense fallback={null}><GuideSteps store={store} api={api} setTool={openCard} toBar={() => setBar(true)} viewId={viewId} setViewId={setViewId} since={since.current} shown={shown} /></Suspense>
        </div>
      ) : <Tool key={tool.id} tool={tool} ctx={ctx} api={api} close={close} back={() => setTool("start")} preset={preset?.id === tool.id ? preset.value : null} setCodes={store.setModellingCodes} /* #4211 */ />}
    </div>
  );
}

function Header({ title, close }) {
  return <div style={head}><span>{tr(title)}</span><button data-btn-own="" type="button" onClick={close} aria-label={tr("Close")} title={tr("Close")} style={{ border: "none", background: "transparent", cursor: "pointer", color: "var(--color-text-secondary)" }}><X size={14} /></button></div>;
}

function Tool({ tool, ctx, api, close, back, preset = null, setCodes = null }) {
  const blocked = metresBlock(); // TASKS.csv #5340
  const sug = useMemo(() => (tool.feed(ctx) ? null : tool.suggest(ctx)), [tool, ctx]);
  const choices = useMemo(() => (tool.feed(ctx) ? [] : tool.choices(ctx)), [tool, ctx]);
  const [picked, setPicked] = useState(() => { if (!tool.multi && typeof preset === "string" && choices.includes(preset)) return preset; /* #4036 - a one-choice card (Veins and dykes) starts on the row's choice */ const p = tool.multi && preset ? preset.filter((u) => choices.includes(u)) : []; return p.length >= 2 ? p : sug?.value ?? (tool.multi ? [] : ""); }); // preset: #4035
  const [phase, setPhase] = useState("ask"); // ask | waiting | running | done | cannot
  const [out, setOut] = useState(null); // { built, reasons, notes } | { verdict, fix }
  const pending = useRef(null), running = useRef(null);
  const [att, setAtt] = useState(null); // #5589 — once a run could not fix the sheet's attitude: { why, dip, dipDir }
  useEffect(() => setAtt(null), [picked]);
  const surfacesRef = useRef(api.surfaces); surfacesRef.current = api.surfaces;
  const busyRef = useRef(api.busy); busyRef.current = api.busy;
  const value = tool.multi ? (tool.ordered ? tool.ordered(ctx, picked) : picked) : picked;
  const feedWhy = tool.feed(ctx);
  // TASKS.csv #3919 — a tool may ask a second question (Faults: the quick first model or every pick, each with the engine's time estimate)
  const modes = useMemo(() => (!feedWhy && tool.modes && value ? tool.modes(ctx, value) : null), [tool, ctx, value, feedWhy]);
  const [mode0, setMode] = useState(null), mode = modes?.some((m) => m.key === mode0) ? mode0 : modes?.[0]?.key;
  // the suggestion's reason goes on the card only when the user kept it (not "choose one", not for a rock they picked)
  const keptSuggestion = !!sug?.value?.length && JSON.stringify(sug.value) === JSON.stringify(value);

  const build = () => {
    const why = tool.check(ctx, value);
    if (why) { setOut({ verdict: [why], fix: tool.fix?.(ctx, value) || null }); setPhase("cannot"); return; } // fix: #4211 — a setting the card can make
    const auto = tool.auto ? tool.auto(ctx, value, mode) : autoSurface({ collars: ctx.collars, contacts: tool.contacts(ctx, value), hasLogs: true, maxResolution: QUICK_RESOLUTION, survey: ctx.survey });
    if (!auto.ok) { setOut({ verdict: auto.verdict }); setPhase("cannot"); return; }
    pending.current = { auto, before: new Set((surfacesRef.current || []).map((s) => s.id)), res0: api.modelResolution /* #4224 (15) */ };
    setPhase("waiting");
    (tool.prepare || ((a, v) => a.setModelResolution(v.resolution)))(api, auto.values);
  };
  const ready = tool.ready || ((a, v) => a.modelResolution === v.resolution);
  // done: the run's surfaces, what was chosen and why. A run counts as finished when the busy flag it raised falls (the vein and grade runs
  // return at once and work on), or, if it never raised one (it stopped with a message), a moment after it returned
  const finish = () => {
    const r = running.current;
    if (!r) return;
    running.current = null;
    const p = r.p, made = (surfacesRef.current || []).filter((s) => !p.before.has(s.id));
    // #4260 (10) — the card's own earlier surface of a name it built again goes (one it built, by id; never one made by hand)
    const now = new Set((surfacesRef.current || []).map((s) => s.id)), madeIds = new Set(made.map((s) => s.id));
    const old = made.map((s) => builtByCard.get(`${tool.id}|${s.name}`)).filter((id) => id && !madeIds.has(id) && now.has(id));
    for (const s of made) builtByCard.set(`${tool.id}|${s.name}`, s.id);
    if (old.length) api.removeSurfaces?.(old);
    setOut(made.length
      ? { made, built: made.map((s) => s.name), weak: !!tool.weak?.(made, api) /* #4204 */, reasons: [keptSuggestion ? sug.reason : null, ...(tool.auto ? p.auto.reasons.map((x) => x.text) : runReasons(p.auto, made) /* #4206 — what the run used */)].filter(Boolean), notes: [...(tool.result ? tool.result(made, ctx, api) : []), ...p.auto.notes, ...tool.notes(ctx, value), ...(p.res0 != null && api.modelResolution != null && api.modelResolution !== p.res0 ? [tr("Detail set to {n} (was {m}).", { n: api.modelResolution, m: p.res0 })] : []) /* #4224 (15): it changed without a word */] }
      : { stopped: true, verdict: [tr("Cancelled, or stopped with a message: see the messages at the foot of the side panel.")] });
    setPhase(made.length ? "done" : "cannot");
  };
  // the run reads its settings from the render it is called in: it starts once they have rendered
  useEffect(() => {
    const p = pending.current;
    if (phase !== "waiting" || !p || !ready(api, p.auto.values)) return;
    pending.current = null;
    setPhase("running");
    const r = running.current = { p, sawBusy: false };
    const attitude = att && att.dip != null && att.dipDir != null ? { dip: att.dip, dipDir: att.dipDir } : null;
    if (tool.asksAttitude) p.auto.values.card = { attitude, onNeedAttitude: (why) => setAtt((a) => ({ dip: null, dipDir: null, ...a, why })) };
    Promise.resolve(tool.run(api, value, ctx, p.auto.values)).finally(() => setTimeout(() => { if (running.current === r && !r.sawBusy && !busyRef.current) finish(); }, 1500));
  });
  useEffect(() => { const r = running.current; if (!r) return; if (api.busy) r.sawBusy = true; else if (r.sawBusy) setTimeout(finish, 0); }, [api.busy]);

  // TASKS.csv #4211 — the card's own door for a setting: the code's role in Modelling codes (one Undo), then the build once the role has reached the card's ctx
  const [refix, setRefix] = useState(false);
  const applyFix = (f) => {
    setCodes?.((p) => { const base = p || { codes: [], assign: {}, ties: [] }, list = [...(base.codes || [])], i = list.findIndex((c) => c.name === value); if (i < 0) list.push({ name: value, role: f.role }); else list[i] = { ...list[i], role: f.role }; return { ...base, codes: list }; });
    setRefix(true);
  };
  useEffect(() => { if (refix && !tool.check(ctx, value)) { setRefix(false); build(); } }, [refix, ctx]); // build reads this render's ctx
  const change = () => { tool.prefill(api, value, ctx); api.openPane(tool.expertPane); };
  const toggle = (u) => setPicked((p) => (p.includes(u) ? p.filter((x) => x !== u) : [...p, u]));
  return (
    <div style={card} role="dialog" aria-label={tr(tool.title)}>
      <Header title={tool.title} close={close} />
      <div style={{ marginBottom: 10 }}>{tr(tool.sentence)}</div>
      {feedWhy ? <div style={{ color: "var(--color-danger-fg)" }}>{feedWhy}</div> : (<>
        <div style={{ fontWeight: 600, marginBottom: 4 }}>{tr(tool.question)}</div>
        {sug?.reason && keptSuggestion /* #4226 (2) — 'Au has the most assays' stayed under the box after Cu was chosen */ && <div style={{ ...muted, marginBottom: 6 }}>{sug.reason}</div>}{/* #4037: the stack's rocks ticked, not the card's own 7 */}
        {tool.multi ? (
          <div style={{ maxHeight: 180, overflowY: "auto", border: "1px solid var(--color-border)", borderRadius: 6, padding: "4px 8px", marginBottom: 10 }}>
            {choices.map((u) => <label key={u} style={{ display: "flex", alignItems: "center", gap: 6, padding: "2px 0" }}><input type="checkbox" checked={picked.includes(u)} onChange={() => toggle(u)} disabled={phase === "running" || phase === "waiting"} />{u}</label>)}
          </div>
        ) : (
          <select value={picked} onChange={(e) => setPicked(e.target.value)} disabled={phase === "running" || phase === "waiting"} aria-label={tr(tool.question)} style={{ width: "100%", marginBottom: 10, padding: "4px 6px" }}>
            {!picked && <option value="">{tr("Choose…")}</option>}
            {choices.map((u) => <option key={u} value={u}>{tool.label ? tool.label(u, ctx) : u}</option>)}{/* ctx: TASKS.csv #5112 (the Cover card's tie) */}
          </select>
        )}
        {modes && (<>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>{tr(tool.modeQuestion)}</div>
          {modes.map((m) => <label key={m.key} style={{ display: "flex", alignItems: "flex-start", gap: 6, marginBottom: 4 }}><input type="radio" name="guided-mode" checked={mode === m.key} onChange={() => setMode(m.key)} disabled={phase === "running" || phase === "waiting"} /><span>{m.label}</span></label>)}
          <div style={{ marginBottom: 10 }} />
        </>)}
        {att && (
          <div data-card-attitude="" style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            {[["dip", "Dip (°)", 90], ["dipDir", "Dip dir (°)", 360]].map(([k, label, max]) => <label key={k} style={{ flex: 1 }}>{tr(label)}<NumberInput min={0} max={max} allowEmpty value={att[k]} onChange={(v) => setAtt((a) => ({ ...a, [k]: v === "" ? null : v }))} style={{ width: "100%", padding: "4px 6px" }} /></label>)}
          </div>
        )}
        {blocked && <MetresNote />}
        <button type="button" className="gs-btn gs-btn--primary" style={{ width: "100%", opacity: api.busy || phase === "running" || phase === "waiting" ? 0.6 : 1 }} disabled={!!blocked || api.busy || phase === "running" || phase === "waiting"} onClick={build}>
          {phase === "running" || phase === "waiting" ? tr("Building… (progress and Cancel in the status bar)") : tr("Build it for me")}
        </button>
        {api.busy && phase !== "running" && <div style={{ ...muted, marginTop: 4 }}>{tr("Another model is running: one at a time.")}</div>}
      </>)}
      {phase === "done" && out && (
        <div style={{ marginTop: 12, padding: 10, border: "1px solid var(--color-border)", borderRadius: 6, background: "var(--color-bg-subtle)" }} role="status">
          <div style={{ fontWeight: 600, marginBottom: 4 }}>{out.weak ? tr("Not a shell yet: {list}", { list: out.built.join(", ") }) /* #4204 */ : tr("Built: {list}", { list: out.built.join(", ") })}</div>
          <div style={{ fontWeight: 600, marginTop: 6 }}>{tr("What I chose and why")}</div>
          <ul style={{ margin: "4px 0 0", paddingInlineStart: 18 }}>{out.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
          {tool.asksAttitude && <VeinCardResult made={out.made} />}
          {out.notes.map((n, i) => <div key={i} style={{ ...muted, marginTop: 6 }}>{n}</div>)}
          <div style={{ ...muted, marginTop: 6 }}>{tr("Fit: see the messages at the foot of the side panel.")}</div>
        </div>
      )}
      {phase === "cannot" && out?.verdict && (
        <div style={{ marginTop: 12, padding: 10, border: "1px solid var(--color-danger-fg)", borderRadius: 6 }} role="status">
          <div style={{ fontWeight: 600, marginBottom: 4 }}>{out.stopped ? tr("Nothing was built") : out.fix ? tr("One setting first") /* #4211 — a role, not the data */ : tr("Your data cannot support this yet")}</div>
          {(out.stopped && att ? [att.why] : out.verdict).map((v, i) => <div key={i}>{v}</div>)}{/* #5589 */}
          {out.fix && <button type="button" className="gs-btn gs-btn--sm" style={{ marginTop: 8 }} disabled={api.busy || refix} onClick={() => applyFix(out.fix)}>{out.fix.label}</button>}
        </div>
      )}
      <div style={{ display: "flex", gap: 6, marginTop: 12, flexWrap: "wrap" }}>
        {!feedWhy && <button type="button" className="gs-btn gs-btn--sm" onClick={change} title={tr("Open the full form, filled in with these choices")}>{tr("Change these")}</button>}
        {(tool.actions || []).filter((a) => !a.when || (!feedWhy && a.when(ctx, value))).map((a) => <button key={a.label} type="button" className="gs-btn gs-btn--sm" onClick={() => a.run(api, value, ctx)}>{tr(a.label)}</button>)}{/* #4307: when / value / ctx */}
        <button type="button" className="gs-btn gs-btn--sm" onClick={() => openHelp(tool.help)}>{tr("Help")}</button>
        <button type="button" className="gs-btn gs-btn--sm" onClick={back}>{tr("Start here")}</button>
      </div>
    </div>
  );
}
