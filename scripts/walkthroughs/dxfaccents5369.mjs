// TASKS.csv #5369 — a walkthrough in a test Electron: import a Windows-1252 DXF mesh and a Windows-1252 DXF of lines, both with accented layer
// names, then export the mesh as DXF and read the written file by its code page (and with GDAL when ogrinfo is given). Then TASKS.csv #5357: open a
// bundled sample, draw a section, and write both section DXF files from the section window's buttons.
//   electron . --remote-debugging-port=9468 --inspect=9238 --user-data-dir=<scratch>
//   node scripts/walkthroughs/dxfaccents5369.mjs <out folder> [ogrinfo.exe]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const [dir, ogr] = process.argv.slice(2);
const sleep = (n) => new Promise((r) => setTimeout(r, n));
async function socket(port, pick) {
  let target;
  for (let i = 0; i < 90 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(pick); } catch { /* not up yet */ } if (!target) await sleep(1000); }
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map(), errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data);
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(d.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
    pend.get(d.id)?.(d); };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; const t = setTimeout(() => res({}), 60000); pend.set(i, (d) => { clearTimeout(t); res(d); }); ws.send(JSON.stringify({ id: i, method, params })); });
  const run = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); return r.result?.exceptionDetails ? `THREW ${r.result.exceptionDetails.exception?.description}` : r.result?.result?.value; };
  return { send, run, errors };
}
const app = await socket(9468, (p) => p.type === "page" && p.url.endsWith("#/"));
const main = await socket(9238, () => true);
await app.send("Runtime.enable");
await app.send("Page.bringToFront");
await app.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 800, deviceScaleFactor: 1, mobile: false });
await sleep(3000);
const out = path.join(dir, "exported.dxf");
fs.rmSync(out, { force: true });
console.log("save dialog:", await main.run(`(() => { process.mainModule.require("electron").dialog.showSaveDialog = async () => ({ canceled: false, filePath: ${JSON.stringify(out)} }); return "stubbed"; })()`));
const shot = async (name) => { const s = await app.send("Page.captureScreenshot", { format: "png" }); if (s.result) fs.writeFileSync(path.join(dir, `${name}.png`), Buffer.from(s.result.data, "base64")); };

await app.run(`(async () => { [...document.querySelectorAll(".ge-ui-mode button")][1]?.click(); await new Promise((r) => setTimeout(r, 800));
  [...document.querySelectorAll(".ge-toolbar .ge-tool-btn[data-tier]")].find((b) => b.textContent.includes("3D Modelling"))?.click(); await new Promise((r) => setTimeout(r, 2500)); })()`);

// two boxes on two layers, written as Windows-1252 bytes with the code page in the header
const imported = await app.run(`(async () => { const s = (n) => new Promise((r) => setTimeout(r, n));
  const input = document.querySelector('input[type=file][accept*=".obj"]'); if (!input) return "no import input";
  const lines = ["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1009", "9", "$DWGCODEPAGE", "3", "ANSI_1252", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES"];
  const box = (layer, x) => { const o = [421700 + x, 7010200, 900];
    const v = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]].map(([i, j, k]) => [o[0] + i * 100, o[1] + j * 80, o[2] + k * 60]);
    for (const [a, b, c, d] of [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]) for (const t of [[a, b, c], [a, c, d]]) {
      lines.push("0", "3DFACE", "8", layer);
      [...t, t[2]].forEach((n, i) => lines.push(String(10 + i), String(v[n][0]), String(20 + i), String(v[n][1]), String(30 + i), String(v[n][2])));
    } };
  box("Minéralisation", 0); box("Bàsalt", 200);
  lines.push("0", "ENDSEC", "0", "EOF", "");
  const bytes = Uint8Array.from(lines.join("\\n"), (c) => c.charCodeAt(0));
  const dt = new DataTransfer(); dt.items.add(new File([bytes], "solides.dxf")); input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles: true }));
  for (let i = 0; i < 40; i++) { await s(1000); const t = document.body.textContent; if (t.includes("Minéralisation") && t.includes("Bàsalt")) return "both names listed"; }
  return "names not found: " + (document.body.textContent.match(/.{0,20}(min|b.salt).{0,20}/gi) || []).slice(0, 4).join(" / "); })()`);
console.log("mesh import:", imported);
await shot("mesh");

// lines on two accented layers, dropped on the 3D view
console.log("drop:", await app.run(`(async () => { const s = (n) => new Promise((r) => setTimeout(r, n));
  const line = (l, x) => ["0", "LINE", "8", l, "10", String(421700 + x), "20", "7010200", "11", String(422000 + x), "21", "7010500"];
  const text = ["0", "SECTION", "2", "ENTITIES", ...line("Périmètre", 0), ...line("Límite", 100), "0", "ENDSEC", "0", "EOF", ""].join("\\n");
  const dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(text, (c) => c.charCodeAt(0))], "claims.dxf"));
  [...document.querySelectorAll(".ge-body canvas")].find((e) => e.getClientRects().length).dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
  const tab = (name) => [...document.querySelectorAll(".ge-toolbar .ge-tool-btn[data-tier]")].find((b) => b.textContent.includes(name))?.click();
  await s(5000); tab("StrixViewer"); // the boundaries are listed in StrixViewer's panel
  let shown = "names not shown";
  for (let i = 0; i < 25; i++) { await s(1000); const t = document.body.textContent; if (t.includes("claims — Périmètre") && t.includes("claims — Límite")) { shown = "both names shown"; break; } }
  await s(500); return shown; })()`));
await shot("drop");
await app.run(`(async () => { [...document.querySelectorAll(".ge-toolbar .ge-tool-btn[data-tier]")].find((b) => b.textContent.includes("3D Modelling"))?.click(); await new Promise((r) => setTimeout(r, 2500)); })()`);

// export the first of the two solids
console.log("export:", await app.run(`(async () => { const s = (n) => new Promise((r) => setTimeout(r, n));
  const name = [...document.querySelectorAll("div")].find((e) => e.childElementCount === 0 && e.textContent.startsWith("solides — Minéralisation") && e.getClientRects().length); if (!name) return "no row";
  name.parentElement.querySelector('[role=button][title^="Type"]').click(); await s(1500);
  const dxf = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "DXF" && x.getClientRects().length); if (!dxf) return "no DXF button";
  dxf.click(); await s(5000); return "clicked DXF"; })()`));
await shot("export");
if (fs.existsSync(out)) {
  const bytes = fs.readFileSync(out), head = bytes.subarray(0, 2000).toString("latin1");
  const page = /\$DWGCODEPAGE\r?\n3\r?\nANSI_(\d+)/.exec(head)?.[1];
  const text = new TextDecoder(`windows-${page || "1252"}`).decode(bytes);
  console.log("written:", bytes.length, "bytes | $DWGCODEPAGE", page || "none", "| layer:", /3DFACE\r?\n8\r?\n(.*)/.exec(text)?.[1]);
  if (ogr) console.log("GDAL:", [...new Set(execFileSync(ogr, ["-ro", "-al", "-q", out], { encoding: "utf8" }).match(/Layer \(String\) = .*/g) || [])].join(" | "));
} else console.log("written: no file");

// #5357 — a section across a bundled sample, its buffer widened in the section window to take every hole, and its two DXF buttons
console.log("sample:", await app.run(`(async () => { const s = (n) => new Promise((r) => setTimeout(r, n));
  [...document.querySelectorAll(".ge-toolbar .ge-tool-btn[data-tier]")].find((b) => b.textContent.includes("StrixViewer"))?.click(); await s(1000);
  document.querySelector(".ge-tab-add").click(); await s(3000);
  [...document.querySelectorAll("tr, [role=row]")].find((e) => e.getClientRects().length && e.textContent.startsWith("WA lode gold"))?.click(); await s(800);
  const open = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Open WA lode gold" && b.getClientRects().length); if (!open) return "no Open button";
  open.click(); for (let i = 0; i < 30; i++) { await s(1000); if (/Holes:\\s*66/.test(document.body.textContent)) break; }
  document.querySelector('button.ge-ribbon-btn[aria-label="Draw cross-section"]')?.click(); await s(2500);
  return (document.body.textContent.match(/Holes:\\s*\\d+/) || ["no holes"])[0]; })()`));
const rect = await app.run(`(() => { const c = [...document.querySelectorAll(".ge-body canvas")].find((e) => e.getClientRects().length).getBoundingClientRect(); return [c.x, c.y, c.width, c.height]; })()`);
for (const fx of [0.2, 0.8]) {
  const at = { x: rect[0] + rect[2] * fx, y: rect[1] + rect[3] * 0.55, button: "left", clickCount: 1 };
  await app.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at.x, y: at.y });
  await app.send("Input.dispatchMouseEvent", { type: "mousePressed", ...at });
  await app.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...at });
  await sleep(1200);
}
const section = () => socket(9468, (p) => p.type === "page" && p.url.includes("#/section"));
let win = await section();
await sleep(6000);
await win.run(`(() => { const b = [...document.querySelectorAll("input")].find((e) => e.getAttribute("aria-label") === "Buffer ±"); b.focus(); b.select(); document.execCommand("insertText", false, "3000"); })()`);
for (const type of ["keyDown", "keyUp"]) await win.send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: type === "keyDown" ? "\r" : undefined });
await sleep(10000);
win = await section();
await win.send("Runtime.enable");
console.log("section:", await win.run(`document.body.textContent.match(/\\d+ holes[^]{0,60}/)?.[0] || document.body.textContent.slice(0, 80)`));
await main.run(`(() => { const { dialog } = process.mainModule.require("electron"), path = process.mainModule.require("path");
  dialog.showSaveDialog = async (...a) => ({ canceled: false, filePath: path.join(${JSON.stringify(dir)}, /_3d\\.dxf$/i.test(a[a.length - 1].defaultPath || "") ? "section_3d.dxf" : "section.dxf") }); })()`);
for (const [label, file] of [["DXF", "section.dxf"], ["3D DXF", "section_3d.dxf"]]) {
  const written = path.join(dir, file);
  fs.rmSync(written, { force: true });
  await win.run(`[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(label)})?.click()`);
  for (let i = 0; i < 15 && !fs.existsSync(written); i++) await sleep(1000);
  if (!fs.existsSync(written)) { console.log(label, "-> no file"); continue; }
  await sleep(500);
  const text = fs.readFileSync(written, "latin1"), per = {};
  for (const m of text.matchAll(/\n(?:POLYLINE|TEXT)\r?\n8\r?\n([^\r\n]*)/g)) per[m[1]] = (per[m[1]] || 0) + 1;
  console.log(label, "->", text.length, "bytes |", Object.entries(per).map(([k, v]) => `${k} ${v}`).join(", "));
  console.log("  notes:", [...text.matchAll(/CRS: [^\r\n]*|Units: [^\r\n]*/g)].map((m) => m[0]).slice(0, 3).join(" / "));
  if (ogr) {
    const info = execFileSync(ogr, ["-ro", "-al", "-so", written], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    console.log("  GDAL:", (info.match(/Feature Count: \d+|Extent: .*/g) || []).join(" | "));
  }
}
await win.send("Page.captureScreenshot", { format: "png" }).then((r) => { if (r.result) fs.writeFileSync(path.join(dir, "section.png"), Buffer.from(r.result.data, "base64")); });
console.log("errors:", app.errors.length + win.errors.length, [...app.errors, ...win.errors].slice(0, 2).join(" // ").slice(0, 300));
process.exit(0);
