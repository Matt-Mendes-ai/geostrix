// TASKS.csv #4107 — live smoke pass over every main Geochem and Layout action in the real app: press each ribbon button on a repo sample and
// fail when a main action opens nothing, adds nothing or writes an empty file. The CI test (test/smokeGeochemLayout4107.test.mjs) checks the
// same actions on the data side; this one drives the window. Start the app first (a scratch profile, never the user's):
//   npx vite --port 5173
//   GEOSTRIX_AUTOSAVE_DIR=<scratch out folder> NODE_ENV=development npx electron . --remote-debugging-port=9333 --user-data-dir=<scratch profile> \
//     --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-background-timer-throttling
// then:  node scripts/smoke-geochem-layout.mjs <the same out folder> [sample id, default wa_zinc_copper]
// GEOSTRIX_AUTOSAVE_DIR (development only, never in an installed app) makes the save dialogs write straight into that folder, so the exports can be pressed.
import fs from "node:fs";
import path from "node:path";

const outDir = process.argv[2], sampleId = process.argv[3] || "wa_zinc_copper";
if (!outDir) { console.error("usage: node scripts/smoke-geochem-layout.mjs <GEOSTRIX_AUTOSAVE_DIR> [sample id]"); process.exit(2); }
const port = Number(process.env.CDP_PORT || 9333);
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((p) => p.type === "page" && !p.url.startsWith("devtools") && p.url.endsWith("#/"));
if (!page) { console.error(`no GeoStrix page on port ${port}`); process.exit(2); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
const run = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
const key = (k, code) => Promise.all(["keyDown", "keyUp"].map((type) => send("Input.dispatchKeyEvent", { type, key: k, windowsVirtualKeyCode: code })));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const bad = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad.push(what); };

// page helpers: a visible button by aria-label or text; click it and report the dialog text and what the page gained
const PRESS = `(async (label, inner) => {
  const vis = (e) => e.getClientRects().length > 0, t = (e) => (e.innerText || e.textContent || "").trim().replace(/\\s+/g, " ");
  const find = (root, l) => { const bs = [...root.querySelectorAll("button,[role=button]")].filter(vis); return bs.find((e) => e.getAttribute("aria-label") === l) || bs.find((e) => t(e) === l) || bs.find((e) => t(e).includes(l)); };
  const e0 = (window.__errs || []).length, before = document.body.innerText;
  const b = find(document, label); if (!b) return { found: false };
  const disabled = !!(b.disabled || b.getAttribute("aria-disabled") === "true");
  b.click(); await new Promise((r) => setTimeout(r, 2000));
  let dlg = document.querySelector("[role=dialog]"), innerFound = null;
  if (inner && dlg) { const ib = find(dlg, inner); innerFound = !!ib; if (ib && !ib.disabled) { ib.click(); await new Promise((r) => setTimeout(r, 3000)); } }
  const after = document.body.innerText;
  return { found: true, disabled, dialog: !!dlg, dialogText: dlg ? t(dlg).slice(0, 120) : null, innerFound, changed: before !== after, errs: (window.__errs || []).slice(e0).filter((e) => !/ResizeObserver/.test(e)) };
})`;
const press = (label, inner) => run(`(${PRESS})(${JSON.stringify(label)}, ${JSON.stringify(inner || "")})`);
const tab = (name) => run(`(() => { const b = [...document.querySelectorAll("button")].find((e) => e.getClientRects().length && (e.getAttribute("aria-label") || e.innerText || "").trim() === ${JSON.stringify(name)}); if (b) b.click(); return !!b; })()`);
const leave = async () => { await key("Escape", 27); await sleep(500); await key("Escape", 27); await sleep(500); };
const files = () => (fs.existsSync(outDir) ? fs.readdirSync(outDir).map((f) => [f, fs.statSync(path.join(outDir, f)).size]) : []);

await run(`(() => { window.__errs = []; window.addEventListener("error", (e) => window.__errs.push(e.message)); window.addEventListener("unhandledrejection", (e) => window.__errs.push(String(e.reason && e.reason.message || e.reason))); const ce = console.error.bind(console); console.error = (...a) => { window.__errs.push(a.map(String).join(" ").slice(0, 200)); ce(...a); }; })()`);
await run(`(async () => { const row = document.querySelector('[data-sample-id="${sampleId}"]'); if (!row) return; row.click(); await new Promise((r) => setTimeout(r, 300)); document.querySelector("[data-sample-open]").click(); })()`);
const isOpen = () => run(`!document.querySelector("[data-sample-open]") && [...document.querySelectorAll("button")].some((e) => /^Close /.test(e.getAttribute("aria-label") || ""))`);
for (let i = 0; i < 120 && !(await isOpen()); i++) await sleep(1000);
check(await isOpen(), `${sampleId} is open`);

// Geochem: every ribbon button opens its dialog (or is disabled and says why); the buttons with a main action are pressed inside it
await tab("Geochem"); await sleep(2500);
await run(`(() => { const b = [...document.querySelectorAll("button")].find((e) => e.getClientRects().length && (e.innerText || "").trim() === "All tools"); if (b) b.click(); })()`); await sleep(800);
const GEOCHEM = [["Grade stats"], ["Thresholds"], ["Correlation", "Export matrix"], ["Isocon"], ["Anomaly score"], ["Best intercepts", "Export report"], ["Compositing"], ["QAQC"], ["Level surveys"], ["Domains"], ["Plan map", "Save PNG"], ["Assays CSV"], ["Plot data"], ["Plot PNG"], ["Plot SVG"]];
for (const [label, inner] of GEOCHEM) {
  const r = await press(label, inner);
  check(r.found && (r.dialog || r.changed || r.disabled) && !r.errs.length && (inner ? r.innerFound !== false : true), `Geochem > ${label}${inner ? " > " + inner : ""}: ${JSON.stringify({ ...r, dialogText: undefined })}`);
  await leave();
}
for (const [f, size] of files()) check(size > 0, `export ${f} is not empty (${size} bytes)`);
check(files().some(([f]) => /^best_intercepts.*\.csv$/.test(f)) && files().some(([f]) => /correlation.*\.csv$/.test(f)), "the best-intercept and correlation CSVs were written");

// Layout: every sheet builder adds a page or says why it cannot, Add menu items each add an item, the exports write real files
await tab("Layout"); await sleep(2500);
const pages = () => run(`(document.querySelector(".ge-layout-pagetabs") || { children: [] }).children.length`);
const items = () => run(`(document.querySelector(".ge-layout-page") || { children: [] }).children.length`);
for (const label of ["Plan map", "Intercepts table"]) {
  const n0 = await pages(); const r = await press(label); await leave();
  check(r.found && !r.disabled && (await pages()) === n0 + 1 && !r.errs.length, `Layout > ${label} adds a page`);
}
for (const label of ["Cross-section", "Hole log", "Theme view"]) { const r = await press(label); await leave(); check(r.found && !r.errs.length, `Layout > ${label}: ${r.disabled ? "disabled (needs something sent first)" : "pressed"}`); }
for (const item of ["Text", "North arrow", "Scale bar", "Legend", "Title block", "Collar table", "Samples table"]) {
  const n0 = await items(); await press("Add"); await run(`(() => { const b = [...document.querySelectorAll("button")].find((e) => e.getClientRects().length && (e.innerText || "").trim() === ${JSON.stringify(item)}); if (b) b.click(); })()`); await sleep(1200);
  check((await items()) === n0 + 1, `Layout > Add > ${item} adds one item`); await leave();
}
await press("Intercepts table"); await leave(); // a fresh page: a page keeps one live viewport, so a second press on the same page adds nothing
for (const label of ["Current view", "Drill plan"]) { const n0 = await items(); await press(label); await leave(); check((await items()) === n0 + 1, `Layout > ${label} adds one item`); }
const before = new Set(files().map(([f]) => f));
await press("Export PNG"); await press("Export PDF"); await sleep(4000);
const fresh = files().filter(([f]) => !before.has(f));
check(fresh.some(([f, s]) => /\.png$/.test(f) && s > 50000), "Layout > Export PNG wrote a real PNG");
check(fresh.some(([f, s]) => /\.pdf$/.test(f) && s > 20000), "Layout > Export PDF wrote a real PDF");
const png = fresh.find(([f]) => /\.png$/.test(f)); if (png) check(fs.readFileSync(path.join(outDir, png[0])).subarray(1, 4).toString() === "PNG", "the Layout PNG has a PNG header");
const pdf = fresh.find(([f]) => /\.pdf$/.test(f)); if (pdf) check(fs.readFileSync(path.join(outDir, pdf[0])).subarray(0, 5).toString() === "%PDF-", "the Layout PDF has a PDF header");

const errs = (await run("(window.__errs || []).filter((e) => !/ResizeObserver/.test(e))")) || [];
check(errs.length === 0, `no console or page errors${errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""}`);
console.log(bad.length ? `\n${bad.length} check(s) failed` : "\nall checks passed");
ws.close();
process.exit(bad.length ? 1 : 0);
