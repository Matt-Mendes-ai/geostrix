// TASKS.csv #5217 B1 (O2: an action does nothing, or changes data, and says nothing) — the live sweep for the per-release loop. Run it against a test Electron that has a bundled sample open
// (the app started with --remote-debugging-port, CDP_PORT, and GEOSTRIX_AUTOSAVE_DIR so a Save / Export does not open a native dialog):
//   CDP_PORT=9410 node scripts/walkthroughs/silentButtons.mjs <sample id> [out.json] [tab,tab...]      e.g.  yk_macpass | wa_gold
// For every ribbon tool of every tab (All tools on) it clicks the button, waits up to 5 s and asks: did the page change (a pane or dialog opened, a notice appeared, a value moved)?
// Then, in what opened, it clicks the primary button as it stands (no input typed): it must change the page or say why it cannot. A click after which nothing changed in 5 s is a
// finding "silent"; a primary button that is disabled with no reason is a finding "disabled-no-reason". Buttons that open a native file dialog (Open, Add data, Import...) are not clicked.
// Output: one JSON line per finding and the counts; exit 1 when there is a finding (the walkthrough "passes" when the list is empty).
import fs from "node:fs";

const port = Number(process.env.CDP_PORT || 9410);
const sample = process.argv[2] || "yk_macpass", out = process.argv[3] || null, only = process.argv[4] ? process.argv[4].split(",") : null;
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((p) => p.type === "page" && !p.url.startsWith("devtools") && p.url.endsWith("#/"));
if (!page) { console.error("no GeoStrix page on port " + port); process.exit(2); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let n = 0; const waiting = new Map();
let chooser = 0; // a file chooser a click opened counts as the click's answer (the interception keeps the native dialog from opening)
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); } else if (d.method === "Page.fileChooserOpened") chooser++; };
const send = (method, params) => new Promise((res) => { const id = ++n; waiting.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.text + " " + (r.result.exceptionDetails.exception?.description || "")); return r.result?.result?.value; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send("Page.enable", {}); await send("Page.setInterceptFileChooserDialog", { enabled: true });
// a REAL mouse click at the centre of the element a page expression finds (a script's .click() has no user activation, so a file picker would not open)
const realClick = async (finder) => {
  const r = await ev(`(() => { const e = (${finder})(); if (!e) return null; e.scrollIntoView({ block: "center" }); const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
  if (!r) return false;
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: r.x, y: r.y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
  return true;
};
// click, then wait up to 5 s for the page to change (or a file chooser to open); -> the number of real changes (0 = silent)
const clickAndWatch = async (finder, noise) => {
  chooser = 0;
  await ev(`(() => { const sig = (m) => { const t = m.target.nodeType === 3 ? m.target.parentElement : m.target; return (t ? (t.tagName + "." + (t.className && t.className.baseVal === undefined ? String(t.className).slice(0, 40) : "")) : "?") + ":" + m.type + ":" + (m.attributeName || ""); }; window.__sbw = { seen: new Set(), noise: new Set(${JSON.stringify(noise)}) }; window.__sbo && window.__sbo.disconnect(); window.__sbo = new MutationObserver((ms) => { for (const m of ms) window.__sbw.seen.add(sig(m)); }); window.__sbo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true }); return 1; })()`);
  const ok = await realClick(finder);
  let real = 0; const end = Date.now() + 5000;
  while (Date.now() < end) { await sleep(150); real = await ev(`[...window.__sbw.seen].filter((k) => !window.__sbw.noise.has(k)).length`); if (real || chooser) { await sleep(400); break; } }
  real = await ev(`[...window.__sbw.seen].filter((k) => !window.__sbw.noise.has(k)).length`); await ev(`window.__sbo.disconnect(); 1`);
  return ok ? real + chooser : -1;
};

// in the page: the helpers
await ev(`(() => {
  if (window.__sb) return 1;
  const vis = (e) => !!(e && e.offsetParent !== null);
  const label = (e) => (e.getAttribute("aria-label") || e.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 60);
  // a mutation is "noise" when the idle page makes it too (a clock, a spinner): measured before each click
  const sig = (m) => { const t = m.target.nodeType === 3 ? m.target.parentElement : m.target; return (t ? (t.tagName + "." + (t.className && t.className.baseVal === undefined ? String(t.className).slice(0, 40) : "")) : "?") + ":" + m.type + ":" + (m.attributeName || ""); };
  window.__sb = {
    vis, label,
    watch: async (ms) => { const seen = new Map(); const o = new MutationObserver((ms2) => { for (const m of ms2) { const s = sig(m); seen.set(s, (seen.get(s) || 0) + 1); } }); o.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true }); await new Promise((r) => setTimeout(r, ms)); o.disconnect(); return seen; },
    act: async (fn, noise, ms) => { const seen = new Map(); const o = new MutationObserver((ms2) => { for (const m of ms2) { const s = sig(m); seen.set(s, (seen.get(s) || 0) + 1); } }); o.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true }); fn(); const end = Date.now() + ms; let real = 0; while (Date.now() < end) { await new Promise((r) => setTimeout(r, 100)); real = [...seen.keys()].filter((k) => !noise.includes(k)).length; if (real) { await new Promise((r) => setTimeout(r, 400)); break; } } o.disconnect(); return [...seen.keys()].filter((k) => !noise.includes(k)).length; },
    tabs: () => [...document.querySelectorAll("button,[role=tab]")].filter((e) => vis(e) && e.closest("[class*=tab],[role=tablist],header,nav,div")).map(label),
  };
  return 1;
})()`);
const tabButtons = async () => ev(`[...document.querySelectorAll("button")].filter((e) => window.__sb.vis(e) && /^(StrixViewer|Maps|Layout|Geological Mapping|3D Modelling|Geochem|Geophysics|Targeting)$/.test(window.__sb.label(e))).map((e) => window.__sb.label(e))`);
const SKIP_RIBBON = /^(Open|New|Save|Add data|Import|Export PDF|Report|KMZ|Add photos|Core photos|Database|SQL|Reload data|Snapshot|Export|Plot (SVG|PNG)|Upload|Download|Fetch|Add CSV|Add map layer|Georeference|Find|Tasks|Basic tools|All tools|Undo|Redo)/i;
const SKIP_PRIMARY = /^(Open|Add data|Import|Browse|Choose|Locate|Use this folder|Export|Save|Download|Upload|Sign|Connect|Delete|Remove|Clear|Reset|Close|Cancel)/i;
const closeAll = async () => { for (let i = 0; i < 4; i++) { await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await sleep(150); } await ev(`(() => { for (const b of document.querySelectorAll('[role=dialog] [aria-label=Close], [aria-label="Close"]')) if (window.__sb.vis(b)) b.click(); return 1; })()`); await sleep(250); };

const findings = [], counts = { tools: 0, primary: 0, skipped: 0, ok: 0 }, perTab = {};
const note = (f) => { findings.push(f); console.log(JSON.stringify(f)); };
await ev(`window.dispatchEvent(new CustomEvent('geostrix-menu-gesture', { detail: 'sample:${sample}' })); 1`); await sleep(15000);
await ev(`(() => { const b = [...document.querySelectorAll("button")].find((e) => e.textContent.trim() === "All tools"); b && b.click(); return 1; })()`);
const tabs = (await tabButtons()).filter((t) => !only || only.includes(t));
for (const tab of tabs) {
  await closeAll();
  await ev(`(() => { const t = [...document.querySelectorAll("button")].find((e) => window.__sb.vis(e) && window.__sb.label(e) === ${JSON.stringify(tab)}); t && t.click(); return 1; })()`); await sleep(1500);
  const tools = await ev(`[...document.querySelectorAll(".ge-ribbon-btn")].filter((e) => window.__sb.vis(e)).map((e) => ({ label: window.__sb.label(e), disabled: e.disabled || e.getAttribute("aria-disabled") === "true", why: e.getAttribute("aria-description") || "" }))`);
  perTab[tab] = tools.length;
  for (const t of tools) {
    counts.tools++;
    if (SKIP_RIBBON.test(t.label)) { counts.skipped++; continue; }
    if (t.disabled) { if (!t.why) note({ kind: "disabled-no-reason", tab, tool: t.label }); else counts.ok++; continue; }
    await closeAll();
    const noise = [...(await ev(`window.__sb.watch(1200).then((m) => [...m.keys()])`))];
    const changed = await clickAndWatch(`() => [...document.querySelectorAll(".ge-ribbon-btn")].find((e) => window.__sb.vis(e) && window.__sb.label(e) === ${JSON.stringify(t.label)})`, noise);
    if (changed < 0) { counts.skipped++; continue; }
    if (!changed) { note({ kind: "silent", tab, tool: t.label, where: "ribbon" }); continue; }
    counts.ok++;
    // the primary button of what opened, as it stands (nothing typed)
    const prim = await ev(`(() => { const roots = [...document.querySelectorAll("[role=dialog]")].filter(window.__sb.vis); const scope = roots.length ? roots[roots.length - 1] : document; const bs = [...scope.querySelectorAll("button.gs-btn--primary")].filter(window.__sb.vis); return bs.map((b) => ({ label: window.__sb.label(b), disabled: b.disabled || b.getAttribute("aria-disabled") === "true", why: b.title || b.getAttribute("aria-description") || b.getAttribute("aria-describedby") || "" })); })()`);
    for (const p of prim.slice(0, 8)) {
      counts.primary++;
      if (!p.label || SKIP_PRIMARY.test(p.label)) { counts.skipped++; continue; }
      if (p.disabled) { if (!p.why) note({ kind: "disabled-no-reason", tab, tool: t.label, button: p.label }); else counts.ok++; continue; }
      const noise2 = [...(await ev(`window.__sb.watch(1000).then((m) => [...m.keys()])`))];
      const c2 = await clickAndWatch(`() => { const roots = [...document.querySelectorAll("[role=dialog]")].filter(window.__sb.vis); const scope = roots.length ? roots[roots.length - 1] : document; return [...scope.querySelectorAll("button.gs-btn--primary")].find((e) => window.__sb.vis(e) && window.__sb.label(e) === ${JSON.stringify(p.label)}); }`, noise2);
      if (c2 < 0) { counts.skipped++; continue; }
      if (!c2) note({ kind: "silent", tab, tool: t.label, button: p.label, where: "primary" }); else counts.ok++;
      await ev(`window.dispatchEvent(new Event("blur")); 1`);
    }
  }
}
await closeAll();
const result = { sample, counts, perTab, findings };
console.log(JSON.stringify({ summary: counts, silent: findings.filter((f) => f.kind === "silent").length, disabledNoReason: findings.filter((f) => f.kind === "disabled-no-reason").length }));
if (out) fs.writeFileSync(out, JSON.stringify(result, null, 1));
ws.close();
process.exit(findings.length ? 1 : 0);
