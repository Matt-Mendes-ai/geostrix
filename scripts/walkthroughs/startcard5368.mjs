// TASKS.csv #5368 — a walkthrough in a test Electron: on an empty project, import a solid and see whether the 3D View's start card is still over it.
//   electron . --remote-debugging-port=9468 --inspect=9238 --user-data-dir=<scratch>
//   node scripts/walkthroughs/startcard5368.mjs [shot prefix]
import fs from "node:fs";

const arg = process.argv[2];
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

const card = () => app.run(`[...document.querySelectorAll("[data-empty-diagram]")].some((e) => e.getClientRects().length) ? "card shown" : "no card"`);
const tool = (name) => app.run(`(async () => { [...document.querySelectorAll(".ge-toolbar .ge-tool-btn[data-tier]")].find((b) => b.textContent.includes(${JSON.stringify(name)}))?.click(); await new Promise((r) => setTimeout(r, 2500)); })()`);
const shot = async (name) => { if (!arg) return; const s = await app.send("Page.captureScreenshot", { format: "png" }); if (s.result) fs.writeFileSync(`${arg}-${name}.png`, Buffer.from(s.result.data, "base64")); };

await app.run(`(async () => { [...document.querySelectorAll(".ge-ui-mode button")][1]?.click(); await new Promise((r) => setTimeout(r, 800)); })()`);
await tool("3D Modelling");
console.log("empty project, 3D Modelling:", await card());
const imported = await app.run(`(async () => { const s = (n) => new Promise((r) => setTimeout(r, n));
  const input = document.querySelector('input[type=file][accept*=".obj"]'); if (!input) return "no import input";
  const o = [421700, 7010200, 900]; let obj = "o boxA\\n";
  for (const [i, j, k] of [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]]) obj += "v " + (o[0] + i * 100) + " " + (o[1] + j * 80) + " " + (o[2] + k * 60) + "\\n";
  for (const [a, b, c, d] of [[1,4,3,2],[5,6,7,8],[1,2,6,5],[2,3,7,6],[3,4,8,7],[4,1,5,8]]) obj += "f " + a + " " + b + " " + c + "\\nf " + a + " " + c + " " + d + "\\n";
  const dt = new DataTransfer(); dt.items.add(new File([obj], "boxes.obj", { type: "text/plain" })); input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles: true }));
  for (let i = 0; i < 30; i++) { await s(1000); if (document.body.textContent.includes("boxes (imported)")) return "solid listed"; }
  return "no solid row"; })()`);
console.log("import:", imported, "|", await card());
await shot("modelling");
await tool("StrixViewer");
console.log("StrixViewer:", await card(), "| ribbon:", await app.run(`[...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Add data" && b.getClientRects().length) ? "Add data" : "no Add data"`));
await shot("viewer");
console.log("File menu:", await main.run(`(() => { const file = process.mainModule.require("electron").Menu.getApplicationMenu().items[0].submenu.items;
  const all = (items) => items.flatMap((i) => [i.label, ...(i.submenu ? all(i.submenu.items) : [])]);
  const labels = all(file); return (labels.includes("Import CSV…") ? "Import CSV" : "no Import CSV") + ", " + labels.filter((l) => /drillholes/.test(l)).length + " sample entries"; })()`));
await app.run(`(async () => { document.querySelector(".ge-tab-add").click(); await new Promise((r) => setTimeout(r, 2500)); })()`);
console.log("a new tab:", await card());
await app.run(`(async () => { document.querySelector('.ge-tab-switch')?.click(); await new Promise((r) => setTimeout(r, 3000)); })()`);
console.log("back on the tab with the solid:", await card(), "|", await app.run(`document.querySelectorAll('.ge-tab').length + " tabs"`));
console.log("errors:", app.errors.length, app.errors.slice(0, 2).join(" // ").slice(0, 300));
process.exit(0);
