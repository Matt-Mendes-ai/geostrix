// TASKS.csv #5217 B3 — which panes and dialogs break at Larger text or in a narrow sidebar? Drives a running GeoStrix over the DevTools protocol (the same setup as
// scripts/audit-ribbon.mjs: a TEST Electron on a scratch profile with a project open, so every ribbon has its tools). For each text size, sidebar width and tab it presses every
// ribbon tool, and for whatever opens (a pane in the sidebar, or a dialog) lists the elements that overflow or are clipped:
//   scrollX     the pane (or dialog) itself scrolls sideways
//   clipped     an element hides its own overflowing text or content (overflow hidden / clip) and part of it is cut off
//   clippedY    an element with a fixed height hides content that wrapped to a second line
//   outside     an element sticks out of the pane's side with nothing above it to clip or scroll it (a button pushed out)
//   ellipsis    an element shows "…" for text that does not fit (by design where the title attribute carries the full text; counted apart)
//   scrollInner a sideways scroll bar inside the pane (a wide table: usually by design; counted apart)
// The count that matters is scrollX + clipped + clippedY + outside ("breaks"). Run it before and after a layout fix and compare the two JSON files.
//
//   Start a test Electron first (a scratch profile, never the user's; the native dialogs answer "cancelled" through scripts/walkthroughs/stub-dialogs.cjs; under scripts/heavy-lock.sh):
//     GEOSTRIX_AUTOSAVE_DIR=<scratch out folder> NODE_OPTIONS="--require <stub-dialogs.cjs, copied to a path with no spaces>" electron <repo> --remote-debugging-port=9333 --user-data-dir=<scratch profile> \
//       --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-background-timer-throttling
//   Open a sample (the start screen's "Open Macpass"), then:
//     node scripts/walkthroughs/pane-overflow.mjs [--out report.json]
//   Environment: CDP_PORT (9333), SIZES (larger; normal,large,larger), SIDEBARS (300,220: the default width and the narrowest the handle allows), WIDTH (1366) and HEIGHT (800) of the
//   window, TABS (positions or English names, default all), ONLY (a regular expression on the tool's label), SKIP (the same, to leave a tool out), MODE (advanced | basic).
// Exit code 1 when anything breaks, so it can gate; the per-pane list goes to the console and the whole result to --out.
import fs from "node:fs";

const port = Number(process.env.CDP_PORT || 9333);
const sizes = (process.env.SIZES || "larger").split(",");
const sidebars = (process.env.SIDEBARS || "300,220").split(",").map(Number);
const width = Number(process.env.WIDTH || 1366), height = Number(process.env.HEIGHT || 800);
const onlyTabs = process.env.TABS ? process.env.TABS.split(",") : null;
const only = process.env.ONLY ? new RegExp(process.env.ONLY, "i") : null;
const skip = new RegExp(process.env.SKIP || "^(Undo|Redo|Clear|Delete|Remove|Reset)\\b", "i");
const mode = process.env.MODE === "basic" ? 0 : 1;
const outFile = process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : null;

const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((p) => p.type === "page" && !p.url.startsWith("devtools") && p.url.endsWith("#/"));
if (!page) { console.error(`no GeoStrix page on port ${port}`); process.exit(2); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  else if (d.method === "Page.javascriptDialogOpening") send("Page.handleJavaScriptDialog", { accept: false }); // a confirm or alert would freeze the page
};
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const run = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
const key = (k, code) => Promise.all(["keyDown", "keyUp"].map((type) => send("Input.dispatchKeyEvent", { type, key: k, windowsVirtualKeyCode: code })));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the page side: installed once as window.__ovf ----
const PAGE = String.raw`(() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const t = (e) => (e.innerText || e.textContent || "").replace(/\s+/g, " ").trim();
  const shown = (e) => { if (!e.getClientRects().length) return false; const s = getComputedStyle(e); return s.visibility !== "hidden" && s.display !== "none"; };
  const SKIP = new Set(["SCRIPT", "STYLE", "OPTION", "OPTGROUP", "TITLE", "META", "LINK", "BR", "HEAD"]);
  const nameOf = (e) => e.tagName.toLowerCase() + (typeof e.className === "string" && e.className ? "." + e.className.trim().split(/\s+/)[0] : "");
  const pathOf = (e, root) => { const p = []; for (let n = e; n && n !== root && p.length < 4; n = n.parentElement) p.unshift(nameOf(n)); return p.join(" > "); };
  const clipsX = (s) => s.overflowX === "hidden" || s.overflowX === "clip";
  const scrollsX = (s) => s.overflowX === "auto" || s.overflowX === "scroll";
  function measure(root) {
    const issues = [], cr0 = root.getBoundingClientRect();
    const cr = { left: cr0.left + root.clientLeft, right: cr0.left + root.clientLeft + root.clientWidth }; // the visible width: a vertical scroll bar takes its share, and what sits under it is cut off
    const add = (kind, e, over) => issues.push({ kind, over: Math.round(over), el: nameOf(e), text: t(e).slice(0, 48), path: pathOf(e, root) });
    const overlay = new Map(); // an element inside a dialog, or a fixed overlay, that the pane only hosts: it belongs to its own measurement, not to the pane's
    const inOverlay = (e) => { if (overlay.has(e)) return overlay.get(e); let r = false; for (let a = e; a && a !== root && !r; a = a.parentElement) { if (overlay.has(a)) { r = overlay.get(a); break; } r = a.getAttribute("role") === "dialog" || getComputedStyle(a).position === "fixed"; } overlay.set(e, r); return r; };
    const rs = getComputedStyle(root);
    if (root.scrollWidth > root.clientWidth + 1 && (scrollsX(rs) || clipsX(rs))) add("scrollX", root, root.scrollWidth - root.clientWidth);
    for (const e of root.querySelectorAll("*")) {
      if (SKIP.has(e.tagName) || e instanceof SVGElement || !shown(e) || inOverlay(e)) continue;
      const s = getComputedStyle(e), r = e.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const field = e.tagName === "INPUT" || e.tagName === "SELECT" || e.tagName === "TEXTAREA" || /grab|crosshair|move/.test(s.cursor) || !!e.querySelector("img, canvas"); // a field scrolls its own long value, and a map or a picture (dragged or drawn on) clips on purpose: not a break
      if (!field && clipsX(s) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) add(s.textOverflow === "ellipsis" ? "ellipsis" : "clipped", e, e.scrollWidth - e.clientWidth);
      else if (!field && scrollsX(s) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) add("scrollInner", e, e.scrollWidth - e.clientWidth);
      if ((s.overflowY === "hidden" || s.overflowY === "clip") && e.scrollHeight > e.clientHeight + 2 && e.clientHeight > 0 && s.whiteSpace !== "nowrap" && e.tagName !== "TEXTAREA" && !field && (!s.webkitLineClamp || s.webkitLineClamp === "none")) add("clippedY", e, e.scrollHeight - e.clientHeight);
      if (r.right > cr.right + 1.5 || r.left < cr.left - 1.5) {
        let cut = false; for (let a = e.parentElement; a && a !== root; a = a.parentElement) { const as = getComputedStyle(a); if (clipsX(as) || scrollsX(as)) { cut = true; break; } }
        if (!cut) add("outside", e, Math.max(r.right - cr.right, cr.left - r.left));
      }
    }
    return issues;
  }
  const visible = (sel) => [...document.querySelectorAll(sel)].filter(shown);
  const panelOf = () => [...document.querySelectorAll(".ge-panel")].find(shown) || null; // the tabs stay mounted, hidden: the first .ge-panel is rarely the one on screen
  window.__ovf = {
    tabs: () => [...document.querySelectorAll(".ge-toolbar .ge-tool-btn[data-tier]")].map((b) => t(b) || b.getAttribute("aria-label") || ""),
    async tab(i, mode) {
      const b = [...document.querySelectorAll(".ge-toolbar .ge-tool-btn[data-tier]")][i]; if (!b) return false;
      if (!b.classList.contains("active")) { b.click(); await sleep(700); }
      const m = [...document.querySelectorAll(".ge-ui-mode button")][mode]; if (m && m.getAttribute("aria-pressed") !== "true") { m.click(); await sleep(500); }
      return true;
    },
    tools: () => [...document.querySelectorAll(".ge-ribbon-btn:not(.ge-ribbon-more-btn)")].map((b, i) => ({ i, label: b.getAttribute("aria-label") || t(b), shown: shown(b) && !b.closest("[data-ovf]") })),
    async setSize(v) { const s = [...document.querySelectorAll("select")].find((x) => [...x.options].some((o) => o.value === "larger")); if (!s) return false; const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set; set.call(s, v); s.dispatchEvent(new Event("change", { bubbles: true })); await sleep(500); return document.documentElement.style.getPropertyValue("--text-bump"); },
    async setSidebar(w) { // drag the handle after the sidebar until the sidebar is w px wide (the hook clamps to 220..640)
      const p = panelOf(); const h = p && (p.closest(".ge-panel-outer") || p).nextElementSibling; if (!h) return null;
      const x0 = h.getBoundingClientRect().left + 2, rtl = document.documentElement.dir === "rtl", dx = (w - p.getBoundingClientRect().width) * (rtl ? -1 : 1);
      h.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: x0, clientY: 300, button: 0, pointerId: 1 }));
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: x0 + dx, clientY: 300, pointerId: 1 })); await sleep(150);
      window.dispatchEvent(new PointerEvent("pointerup", { clientX: x0 + dx, clientY: 300, pointerId: 1 })); await sleep(300);
      return Math.round(panelOf().getBoundingClientRect().width);
    },
    before: () => ({ dialogs: visible("[role=dialog]").length, panes: visible(".ge-pane-header").length, text: document.body.innerText.length }),
    press: (i) => { const b = document.querySelectorAll(".ge-ribbon-btn:not(.ge-ribbon-more-btn)")[i]; if (!b) return false; b.click(); return true; },
    probe() { // what is open now: the dialogs, and the panes in the sidebar
      const out = [];
      for (const d of visible("[role=dialog]")) out.push({ kind: "dialog", label: t(d.querySelector("h1,h2,h3,[data-step-title],header") || d).slice(0, 50), issues: measure(d) });
      for (const h of visible(".ge-pane-header")) out.push({ kind: "pane", label: t(h.querySelector(".ge-pane-title") || h).slice(0, 50), issues: measure(h.closest("[role=dialog]") || h.closest(".ge-panel") || h.parentElement) });
      return out;
    },
    async closeAll() { // a dialog by its Close / Cancel / Done, a pane by its own close button; a pane with none (Maps) stays until another tool replaces it: not stuck
      for (let k = 0; k < 6; k++) {
        const b = [...document.querySelectorAll("[role=dialog] button, .ge-pane-close")].filter(shown).find((x) => !x.classList.contains("ge-pane-help") && !/^help\b/i.test(x.getAttribute("aria-label") || "") && (x.classList.contains("ge-pane-close") || /^(close|cancel|done|×|✕)$/i.test((x.getAttribute("aria-label") || t(x)).trim())));
        if (!b) break;
        b.click(); await sleep(350);
      }
      return !visible("[role=dialog]").length;
    },
    baseline: () => { const p = panelOf(); return p ? measure(p) : []; },
  };
  return true;
})()`;

await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
await sleep(600);
await run(PAGE);
const tabLabels = await run("window.__ovf.tabs()");
const tabs = tabLabels.map((label, i) => ({ i, label: label || String(i) })).filter((x) => !onlyTabs || onlyTabs.some((o) => o === String(x.i) || o === x.label));
if (!tabs.length) { console.error("no tabs found: is a project open?"); process.exit(2); }

const BREAKS = new Set(["scrollX", "clipped", "clippedY", "outside"]);
const runs = []; const stuck = [];
for (const size of sizes) {
  const bump = await run(`window.__ovf.setSize(${JSON.stringify(size)})`);
  if (bump === false) { console.error("no text size select found"); process.exit(2); }
  for (const sb of sidebars) {
    const got = await run(`window.__ovf.setSidebar(${sb})`);
    console.log(`\n== text size ${size} (bump ${bump}), sidebar ${got ?? "?"} px, window ${width} x ${height}`);
    for (const { i: tab, label: tabLabel } of tabs) {
      if (!(await run(`window.__ovf.tab(${tab}, ${mode})`))) continue;
      await run("window.__ovf.closeAll()");
      const tools = (await run("window.__ovf.tools()")).filter((x) => x.shown && !skip.test(x.label) && (!only || only.test(x.label)));
      const base = await run("window.__ovf.baseline()");
      const baseKeys = new Set(base.map((x) => `${x.kind}|${x.path}|${x.text}`));
      runs.push({ size, sidebar: got, tab: tabLabel, tool: "(the sidebar as it stands)", opened: "sidebar", panes: [{ kind: "sidebar", label: tabLabel, issues: base }] });
      for (const tool of tools) {
        const before = await run("window.__ovf.before()");
        if (!(await run(`window.__ovf.press(${tool.i})`))) continue;
        await sleep(900);
        const open = (await run("window.__ovf.probe()")).map((p) => ({ ...p, issues: p.issues.filter((x) => p.kind === "dialog" || !baseKeys.has(`${x.kind}|${x.path}|${x.text}`)) }));
        const closed = await run("window.__ovf.closeAll()");
        if (!closed) { stuck.push(`${size}/${got}/${tabLabel}/${tool.label}`); await key("Escape", 27); await sleep(300); await run("window.__ovf.closeAll()"); }
        runs.push({ size, sidebar: got, tab: tabLabel, tool: tool.label, opened: open.length ? open.map((p) => p.kind).join("+") : "nothing", before, panes: open });
      }
    }
  }
}
await send("Emulation.clearDeviceMetricsOverride");

// ---- the report ----
const rows = new Map(); // one line per (size, sidebar, what opened): its issues, de-duplicated by element
for (const r of runs) for (const p of r.panes) {
  const k = `${r.size} | ${r.sidebar} px | ${r.tab} | ${p.kind}: ${p.label || r.tool}`;
  const row = rows.get(k) || { k, tool: r.tool, issues: new Map() };
  for (const x of p.issues) row.issues.set(`${x.kind}|${x.path}|${x.text}`, x);
  rows.set(k, row);
}
const summary = { breaks: 0, ellipsis: 0, scrollInner: 0, panesWithBreaks: 0, opened: runs.filter((r) => r.opened !== "nothing" && r.opened !== "sidebar").length, tools: runs.length, byKind: {}, worst: [] };
for (const row of rows.values()) {
  const all = [...row.issues.values()], br = all.filter((x) => BREAKS.has(x.kind));
  row.breaks = br.length; summary.breaks += br.length; if (br.length) summary.panesWithBreaks++;
  summary.ellipsis += all.filter((x) => x.kind === "ellipsis").length; summary.scrollInner += all.filter((x) => x.kind === "scrollInner").length;
  for (const x of all) summary.byKind[x.kind] = (summary.byKind[x.kind] || 0) + 1;
}
const ranked = [...rows.values()].filter((r) => r.breaks).sort((a, b) => b.breaks - a.breaks);
summary.worst = ranked.slice(0, 25).map((r) => ({ pane: r.k, breaks: r.breaks }));
for (const r of ranked) {
  console.log(`${String(r.breaks).padStart(3)}  ${r.k}`);
  for (const x of [...r.issues.values()].filter((y) => BREAKS.has(y.kind)).slice(0, 6)) console.log(`       ${x.kind.padEnd(8)} +${String(x.over).padStart(3)} px  ${x.el}  "${x.text}"  (${x.path})`);
}
console.log(`\n${summary.tools} tools pressed, ${summary.opened} opened a pane or dialog. BREAKS: ${summary.breaks} in ${summary.panesWithBreaks} panes (by kind: ${JSON.stringify(summary.byKind)}); ellipsis ${summary.ellipsis} and inner scroll ${summary.scrollInner} counted apart.`);
if (stuck.length) console.log(`could not close: ${stuck.join("; ")}`);
if (outFile) { fs.writeFileSync(outFile, JSON.stringify({ when: new Date().toISOString(), sizes, sidebars, width, height, mode, summary, panes: [...rows.values()].map((r) => ({ pane: r.k, tool: r.tool, breaks: r.breaks, issues: [...r.issues.values()] })), stuck }, null, 1)); console.log(`wrote ${outFile}`); }
process.exit(summary.breaks ? 1 : 0);
