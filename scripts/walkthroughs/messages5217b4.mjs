// TASKS.csv #5217 (usability phase 6, B4) — a walkthrough in a test Electron: open samples whose files are damaged or missing, drop an empty table, and export over
// a file another program holds, and print what the app says about it.
// What it reproduces: the raw engine words in the line ("… could not be loaded: <words>") and, for the WA uranium sample, a grey line that left on its own.
//   node scripts/walkthroughs/messages5217b4.mjs make <dir>        copies five bundled samples into <dir> and damages them
//   GEOSTRIX_SAMPLE_DATA_DIR=<dir> GEOSTRIX_AUTOSAVE_DIR=<out> electron . --remote-debugging-port=9468 --inspect=9238 --user-data-dir=<scratch>   (an unpackaged run only)
//   GEOSTRIX_AUTOSAVE_DIR=<out> node scripts/walkthroughs/messages5217b4.mjs run [shot prefix] [export]   (exports land in <out> without a dialog;
//     Windows, for the lock. "export" does only the locked export, on the empty project of a fresh profile)
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const BROKEN = {
  blake_river: { gone: ["stations.csv"], junk: ["bouguer_100m.grd"] },
  osborne: { gone: [], junk: ["osborne_magnetic.csv", "lightning_creek_magnetic_grid.tif"] },
  mount_raymond: { gone: ["bedding.csv"], junk: ["terrain_cdem_90m.tif", "map_units.shp", "contacts.shp"] },
  wa_uranium: { gone: ["assays.csv", "gamma.csv"], junk: [] },
  wa_gold: { gone: ["assays.csv"], junk: [] },
};
const SAMPLES = [["blake", 2], ["osborne", 1], ["mount_raymond", 3], ["wa_uranium", 2], ["wa_gold", 1]]; // [menu id, failures to wait for]
const [mode, arg, only] = process.argv.slice(2);

if (mode === "make") {
  for (const [dir, { gone, junk }] of Object.entries(BROKEN)) {
    fs.cpSync(path.join("sample_data", dir), path.join(arg, dir), { recursive: true });
    for (const f of gone) fs.rmSync(path.join(arg, dir, f));
    for (const f of junk) fs.writeFileSync(path.join(arg, dir, f), Buffer.alloc(64, 0x7f));
  }
  console.log("damaged samples in", arg);
  process.exit(0);
}

const sleep = (n) => new Promise((r) => setTimeout(r, n));
async function socket(port, pick) {
  let target;
  for (let i = 0; i < 90 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(pick); } catch { /* not up yet */ } if (!target) await sleep(1000); }
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map(), errors = [], logged = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") logged.push(d.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
    if (d.method === "Log.entryAdded" && d.params.entry.level === "error") logged.push(`${d.params.entry.text} ${d.params.entry.url || ""}`);
    pend.get(d.id)?.(d); };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; const t = setTimeout(() => res({}), 60000); pend.set(i, (d) => { clearTimeout(t); res(d); }); ws.send(JSON.stringify({ id: i, method, params })); });
  const run = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); return r.result?.exceptionDetails ? `THREW ${r.result.exceptionDetails.exception?.description}` : r.result?.result?.value; };
  return { send, run, errors, logged };
}
const app = await socket(9468, (p) => p.type === "page" && p.url.endsWith("#/"));
const main = await socket(9238, () => true);
await app.send("Runtime.enable"); // both replay what the page logged before this connected
await app.send("Log.enable");
await app.send("Page.bringToFront");
await app.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 800, deviceScaleFactor: 1, mobile: false });
await sleep(3000);
const oneLine = (l) => l.slice(0, 3).join(" // ").replace(/\s+/g, " ").slice(0, 300);
console.log("at start:", await app.run("location.protocol"), "| console errors:", app.logged.length, "| page errors:", app.errors.length, oneLine([...app.logged, ...app.errors]));

const read = () => app.run(`(async () => {
  const sl = (ms) => new Promise((r) => setTimeout(r, ms));
  const box = document.querySelector('[aria-label="Recent messages"]'); if (!box) return [];
  [...box.querySelectorAll('[role=button]')].find((b) => /all/i.test(b.textContent) && !box.dataset.all)?.click(); box.dataset.all = "1"; await sl(300);
  return [...box.children].map((row) => { const span = row.querySelector(':scope > span'); if (!span) return null;
    return { error: !!row.querySelector(':scope > svg'), text: span.textContent, more: row.querySelector('details > div')?.textContent || "" }; })
    .filter((n) => n && /load|try again|open the sample|read|couldn|export|save|rows/i.test(n.text) && !/^(Loaded|Project CRS|Exported)/.test(n.text));
})()`);

let total = 0;
for (const [id, want] of only ? [] : SAMPLES) {
  await main.run(`process.mainModule.require("electron").BrowserWindow.getAllWindows()[0].webContents.send("menu", "sample:${id}")`);
  let notes = [];
  for (let i = 0; i < 40 && notes.length < want; i++) { await sleep(1500); notes = await read(); }
  await sleep(1500); notes = await read();
  console.log(`--- ${id}: ${notes.length}`);
  for (const n of notes) console.log(`  [${n.error ? "error" : "grey "}] ${n.text}${n.more ? `\n          More: ${n.more.replace(/\s+/g, " ").slice(0, 160)}` : ""}`);
  total += notes.length;
  if (arg) {
    await app.run(`document.querySelector('[aria-label="Recent messages"]')?.querySelectorAll('details').forEach((d) => (d.open = true)); document.querySelector('[aria-label="Recent messages"]')?.scrollIntoView({ block: "end" })`);
    await sleep(800);
    const shot = await app.send("Page.captureScreenshot", { format: "png" });
    if (shot.result) fs.writeFileSync(`${arg}-${id}.png`, Buffer.from(shot.result.data, "base64"));
  }
}
// a table with a header row and nothing under it, dropped on the 3D View: one of the import messages
if (!only) {
await app.run(`(async () => { const dt = new DataTransfer(); dt.items.add(new File(["hole_id,from,to,au_ppm\\n"], "empty_assays.csv", { type: "text/csv" }));
  const to = document.querySelector("canvas") || document.body; for (const t of ["dragenter", "dragover", "drop"]) to.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 4000)); })()`);
const empty = (await read()).filter((n) => /empty_assays/.test(n.text));
console.log(`--- empty CSV: ${empty.length}`);
for (const n of empty) console.log(`  [${n.error ? "error" : "grey "}] ${n.text}`);
total += empty.length;
}
// an export over a file another program holds: a box as a solid, exported as DXF once, then again while PowerShell keeps that file open
const out = process.env.GEOSTRIX_AUTOSAVE_DIR;
if (out && process.platform === "win32") {
  const solid = await app.run(`(async () => { const s = (n) => new Promise((r) => setTimeout(r, n));
    [...document.querySelectorAll(".ge-ui-mode button")][1]?.click(); await s(500);
    [...document.querySelectorAll(".ge-toolbar .ge-tool-btn[data-tier]")].find((b) => /3D Modelling/.test(b.textContent))?.click(); await s(2000);
    let input = document.querySelector('input[type=file][accept*=".obj"]');
    if (!input) { [...document.querySelectorAll(".ge-ribbon-btn")].find((b) => /implicit surface/i.test((b.getAttribute("aria-label") || "") + b.textContent))?.click(); await s(2500); input = document.querySelector('input[type=file][accept*=".obj"]'); }
    if (!input) return "no import input";
    // one solid, so the surface takes the file's name
    const o = [421700, 7010200, 900]; let obj = "o boxA\\n";
    for (const [i, j, k] of [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]]) obj += "v " + (o[0] + i * 100) + " " + (o[1] + j * 80) + " " + (o[2] + k * 60) + "\\n";
    for (const [a, b, c, d] of [[1,4,3,2],[5,6,7,8],[1,2,6,5],[2,3,7,6],[3,4,8,7],[4,1,5,8]]) obj += "f " + a + " " + b + " " + c + "\\nf " + a + " " + c + " " + d + "\\n";
    const dt = new DataTransfer(); dt.items.add(new File([obj], "boxes.obj", { type: "text/plain" })); input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles: true })); await s(6000);
    const dxf = () => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "DXF" && b.getClientRects().length);
    const name = () => [...document.querySelectorAll("div")].find((d) => d.textContent === "boxes (imported)" && d.parentElement.querySelector('[title="Type & relationships"]'));
    for (let i = 0; i < 30 && !name(); i++) { await s(1000); document.querySelector('[role=dialog] .gs-btn--primary, [role=alertdialog] .gs-btn--primary')?.click(); } // a question first (a solid far from the holes)
    if (!name()) return "no solid row: " + (document.querySelector('[role=dialog], [role=alertdialog], [aria-label="Recent messages"]')?.textContent || "").slice(0, 300);
    name().parentElement.querySelector('[title="Type & relationships"]').click();
    for (let i = 0; i < 10 && !dxf(); i++) await s(700);
    if (!dxf()) return "no DXF button";
    dxf().click(); await s(4000); return "exported"; })()`);
  const held = fs.existsSync(out) && fs.readdirSync(out).find((f) => f.endsWith(".dxf"));
  console.log("--- locked export:", solid, held || "(no file written)");
  if (held) {
    const holder = spawn("powershell", ["-NoProfile", "-Command", `$f=[IO.File]::Open('${path.join(out, held).replace(/'/g, "''")}','Open','ReadWrite','None'); Write-Output ready; Start-Sleep -Seconds 40`]);
    await new Promise((res) => { holder.stdout.on("data", (d) => /ready/.test(String(d)) && res()); holder.on("exit", res); });
    await app.run(`(async () => { [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "DXF" && b.getClientRects().length)?.click(); await new Promise((r) => setTimeout(r, 4000)); })()`);
    const notes = (await read()).filter((n) => /export|save/i.test(n.text));
    for (const n of notes) console.log(`  [${n.error ? "error" : "grey "}] ${n.text}${n.more ? `\n          More: ${n.more.replace(/\s+/g, " ").slice(0, 220)}` : ""}`);
    total += notes.length;
    if (arg) { await app.run(`document.querySelector('[aria-label="Recent messages"]')?.scrollIntoView({ block: "end" })`); await sleep(800); const shot = await app.send("Page.captureScreenshot", { format: "png" }); if (shot.result) fs.writeFileSync(`${arg}-locked.png`, Buffer.from(shot.result.data, "base64")); }
    holder.kill();
  }
}
// the sidebar at its narrowest, in Arabic then English, with a long path behind More: the words keep the row's width and nothing scrolls sideways
for (const lang of only ? [] : ["ar", "en"]) {
  await app.run(`(async () => { localStorage.setItem("geostrix-sidebar-width", "220"); // switching language re-mounts the app, which reads it again
    const s = [...document.querySelectorAll("select")].find((x) => [...x.options].some((o) => o.value === "ar")); if (!s) return;
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, "${lang}"); s.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 4000)); })()`);
  await main.run(`process.mainModule.require("electron").BrowserWindow.getAllWindows()[0].webContents.send("menu", "sample:wa_gold")`);
  const seen = await app.run(`(async () => { const sl = (ms) => new Promise((r) => setTimeout(r, ms)); let row;
    for (let i = 0; i < 40 && !row; i++) { await sl(1500); row = [...document.querySelectorAll("details[data-more-fold]")].map((d) => d.parentElement).find((r) => r.querySelector(":scope > svg") && r.textContent.includes("assays.csv")); }
    if (!row) return "no error row with More";
    row.querySelector(":scope > details").open = true; await sl(500); row.scrollIntoView({ block: "start" });
    const box = row.parentElement, words = row.querySelector(":scope > span").getBoundingClientRect(), icon = row.querySelector(":scope > svg").getBoundingClientRect();
    return "dir " + (document.documentElement.dir || "ltr") + " | sidebar " + Math.round(box.closest(".ge-panel")?.getBoundingClientRect().width) + " | row " + row.clientWidth + " | words " + Math.round(words.width) + " | sideways scroll " + (box.scrollWidth - box.clientWidth) + " | icon on the " + (icon.x < words.x ? "left" : "right"); })()`);
  console.log(`--- narrow sidebar ${lang}: ${seen}`);
  if (arg) { await sleep(800); const shot = await app.send("Page.captureScreenshot", { format: "png" }); if (shot.result) fs.writeFileSync(`${arg}-narrow-${lang}.png`, Buffer.from(shot.result.data, "base64")); }
}
console.log("messages:", total, "| console errors:", app.logged.length, "| page errors:", app.errors.length, oneLine([...app.logged, ...app.errors]));
process.exit(0);
