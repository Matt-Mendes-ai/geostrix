// TASKS.csv #743 — drive a running GeoStrix window over the DevTools protocol: the verification harness this repo
// actually uses (there is no Playwright here). Start the app with a DevTools port and a throwaway profile, e.g.
//   npx vite --port 5173            (dev only; leave it running)
//   NODE_ENV=development npx electron . --remote-debugging-port=9333 --user-data-dir=<scratch folder>
// (unset NODE_ENV to load dist/ over app://, as an installed copy does), then:
// TASKS.csv #3870 — on a locked or unattended machine the window counts as occluded / hidden: Chromium clamps its timers to 1 s and stops animation frames,
// so a script that sleeps in the page reads as a 20-60 s "freeze" with an idle CPU. Add --disable-backgrounding-occluded-windows --disable-renderer-backgrounding
// --disable-background-timer-throttling to the electron command (check document.visibilityState); a locked screen can still hide it.
//   node scripts/drive-electron.mjs eval "document.title"       (awaits a returned promise; evalnow does not, #3169)
//   node scripts/drive-electron.mjs click 640,360          (mouse click at x,y)
//   node scripts/drive-electron.mjs drag 640,360 700,300   (press, move, release - #813)
//   node scripts/drive-electron.mjs key Shift+F10          (real key events: F10, ArrowDown/Up, Home, End, Enter, Escape, Tab, ContextMenu)
//   node scripts/drive-electron.mjs type "some text"
//   node scripts/drive-electron.mjs file "input[type=file]" C:\path\to\file.csv   (several: "a.TAB|a.MAP|a.ID|a.DAT")
//   node scripts/drive-electron.mjs accept                 (accept a window.confirm / alert, which otherwise freezes the page)
//   node scripts/drive-electron.mjs front                  (bring the window forward: a hidden window throttles timers and rAF)
//   node scripts/drive-electron.mjs shotclip out.webp "text:Strip log" "text:Strip log"   (cropped to a control, ringed: the manual's step pictures, #4321)
//   node scripts/drive-electron.mjs shot out.png          (out.webp saves a WebP at CDP_SHOT_QUALITY, default 70, and CDP_SHOT_SCALE=0.7 a smaller picture: the user manual's screenshots, TASKS.csv #4321)
// CDP_TIMEOUT_MS (default 60000, #3169): a command whose answer does not come in that time exits 3 saying so, instead of waiting for ever (a page held by a
// native dialog or a long task answers nothing: try `accept` or `front`; `evalnow` is Runtime.evaluate without awaitPromise, which still answers when a promise would not).
// CDP_VIEWPORT=1024x700 emulates that window size during the command. CDP_PORT (default 9333) picks the port; CDP_HASH targets a window by its #/route (e.g. "section" for a section window).
// Git Bash rewrites an argument starting with \\ or //: build such strings inside the page (String.fromCharCode(92)).
import fs from "node:fs";

const port = Number(process.env.CDP_PORT || 9333);
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((p) => p.type === "page" && !p.url.startsWith("devtools") && p.url.endsWith("#/" + (process.env.CDP_HASH || "")));
if (!page) { console.error(`no GeoStrix page on port ${port}${process.env.CDP_HASH ? ` with #/${process.env.CDP_HASH}` : ""}`); process.exit(2); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0;
const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const TIMEOUT_MS = Number(process.env.CDP_TIMEOUT_MS || 60000);
const send = (method, params = {}) => new Promise((resolve) => {
  const i = ++id;
  const timer = setTimeout(() => { pending.delete(i); console.error(`no answer to ${method} in ${TIMEOUT_MS} ms (CDP_TIMEOUT_MS): the page may be held by a dialog or a long task; try accept / front, or evalnow`); process.exit(3); }, TIMEOUT_MS);
  pending.set(i, (d) => { clearTimeout(timer); resolve(d); });
  ws.send(JSON.stringify({ id: i, method, params }));
});

const KEYS = { F10: 121, ArrowDown: 40, ArrowUp: 38, Escape: 27, Enter: 13, Tab: 9, ContextMenu: 93, Home: 36, End: 35 };
const [cmd, arg, arg2] = process.argv.slice(2);
// CDP_VIEWPORT=1024x700: emulate that window size for THIS command (an emulation lasts only while the session is attached)
if (process.env.CDP_VIEWPORT) {
  const [width, height] = process.env.CDP_VIEWPORT.split("x").map(Number);
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await new Promise((r) => setTimeout(r, 300)); // let layout settle
}
if (cmd === "eval" || cmd === "evalnow") {
  const r = await send("Runtime.evaluate", { expression: arg, awaitPromise: cmd === "eval", returnByValue: true });
  console.log(JSON.stringify(r.result?.result?.value ?? r.result?.exceptionDetails ?? r, null, 1));
} else if (cmd === "click") {
  const [x, y] = arg.split(",").map(Number);
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  console.log("clicked", x, y);
} else if (cmd === "drag") { // TASKS.csv #813 — press at x1,y1, move in 10 steps, release at x2,y2
  const [x1, y1] = arg.split(",").map(Number), [x2, y2] = arg2.split(",").map(Number);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x1, y: y1 });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: x1, y: y1, button: "left", buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 10; i++) {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x1 + ((x2 - x1) * i) / 10, y: y1 + ((y2 - y1) * i) / 10, button: "left", buttons: 1 });
    await new Promise((r) => setTimeout(r, 30));
  }
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x2, y: y2, button: "left", buttons: 0, clickCount: 1 });
  console.log("dragged", x1, y1, "->", x2, y2);
} else if (cmd === "key") {
  const parts = arg.split("+"), key = parts.pop();
  const modifiers = (parts.includes("Alt") ? 1 : 0) | (parts.includes("Ctrl") ? 2 : 0) | (parts.includes("Shift") ? 8 : 0);
  const vk = KEYS[key] ?? key.toUpperCase().charCodeAt(0);
  for (const type of ["rawKeyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
  if (key === "Enter") await send("Input.dispatchKeyEvent", { type: "char", text: String.fromCharCode(13), modifiers });
  console.log("key", arg);
} else if (cmd === "type") {
  await send("Input.insertText", { text: arg });
  console.log("typed", arg);
} else if (cmd === "file") {
  const doc = await send("DOM.getDocument", {});
  const q = await send("DOM.querySelector", { nodeId: doc.result.root.nodeId, selector: arg });
  const r = await send("DOM.setFileInputFiles", { nodeId: q.result.nodeId, files: arg2.split("|") }); // several files: a|b|c (#818)
  console.log("file", JSON.stringify(r.result || r.error));
} else if (cmd === "accept") {
  console.log(JSON.stringify(await send("Page.handleJavaScriptDialog", { accept: true })));
} else if (cmd === "front") {
  console.log(JSON.stringify(await send("Page.bringToFront")));
} else if (cmd === "shot") {
  const webp = /\.webp$/i.test(arg || "");
  const shotArgs = webp ? { format: "webp", quality: Number(process.env.CDP_SHOT_QUALITY || 70) } : { format: "png" };
  if (process.env.CDP_SHOT_SCALE) { // a smaller picture of the whole window (without the badge a CDP_VIEWPORT size adds to the corner)
    const v = (await send("Page.getLayoutMetrics", {})).result.cssVisualViewport;
    shotArgs.clip = { x: 0, y: 0, width: v.clientWidth, height: v.clientHeight, scale: Number(process.env.CDP_SHOT_SCALE) };
  }
  const r = await send("Page.captureScreenshot", shotArgs);
  fs.writeFileSync(arg, Buffer.from(r.result.data, "base64"));
  console.log("saved", arg);
} else if (cmd === "shotclip") {
  // TASKS.csv #4321 (the manual's step pictures): a picture cropped to the part of the window a step is about, with the control to press ringed in orange.
  //   node scripts/drive-electron.mjs shotclip out.webp "<crop>" ["<ring>|<ring>"]     (rings are numbered 1, 2 ... when there are two)
  // <crop> is one or more of them joined by + (a "rect:x,y,w,h" in CSS px too); <ring> and each crop part are a CSS selector, "text:Some label" or "rect:x,y,w,h" (the visible button, link, tab or summary whose text starts so). The crop is the union of the matches
  // plus CDP_PAD px (default 16); CDP_SHOT_SCALE (default 1) and CDP_SHOT_QUALITY (default 70) as for shot. The rings are removed again afterwards.
  const [crop, rings] = [process.argv[4], process.argv[5]];
  const expr = `(async () => {
    const find = (q) => { const t = q.startsWith("text:") ? q.slice(5).trim().toLowerCase() : null;
      const els = t ? [...document.querySelectorAll("button,a,[role=tab],summary,label,h1,h2,h3,[role=button]")].filter((e) => (e.textContent || "").trim().toLowerCase().startsWith(t) || (e.getAttribute("aria-label") || "").toLowerCase().startsWith(t) || (e.title || "").toLowerCase().startsWith(t)) : [...document.querySelectorAll(q)];
      const vis = (l) => l.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
      const got = vis(els); if (got.length || !t) return got;
      return vis([...document.querySelectorAll("div,span,p,li,td,th,label")].filter((e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim().toLowerCase().startsWith(t))); }; // a text of its own, for a heading or a cell
    const box = (els) => { const r = els.map((e) => e.getBoundingClientRect()); const x0 = Math.min(...r.map((q) => q.left)), y0 = Math.min(...r.map((q) => q.top)), x1 = Math.max(...r.map((q) => q.right)), y1 = Math.max(...r.map((q) => q.bottom)); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; };
    const c = []; for (const q of ${JSON.stringify(crop)}.split("+")) { const m = q.startsWith("rect:") ? null : find(q); if (q.startsWith("rect:")) { const [x, y, w, h] = q.slice(5).split(",").map(Number); c.push({ getBoundingClientRect: () => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h }) }); } else if (!m.length) return { error: "no crop match: " + q }; else c.push(...m); }
    const out = { crop: box(c), rings: [] }; const mk = [];
    const list = ${JSON.stringify(rings || "")}.split("|").filter(Boolean);
    for (let i = 0; i < list.length; i++) { let b; if (list[i].startsWith("rect:")) { const [x, y, w, h] = list[i].slice(5).split(",").map(Number); b = { x, y, w, h }; } else { const m = find(list[i]); if (!m.length) return { error: "no ring match: " + list[i] }; b = box([m[0]]); } out.rings.push(b);
      const d = document.createElement("div"); d.setAttribute("data-shot-ring", "");
      d.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;border:3px solid #e8901a;border-radius:8px;box-shadow:0 0 0 2px rgba(255,255,255,.85);left:" + (b.x - 4) + "px;top:" + (b.y - 4) + "px;width:" + (b.w + 8) + "px;height:" + (b.h + 8) + "px";
      document.body.appendChild(d); mk.push(d);
      if (list.length > 1) { const n = document.createElement("div"); n.setAttribute("data-shot-ring", ""); n.textContent = String(i + 1);
        n.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;width:22px;height:22px;border-radius:50%;background:#e8901a;color:#1a1205;font:700 13px system-ui;display:grid;place-items:center;left:" + (b.x - 14) + "px;top:" + (b.y - 14) + "px";
        document.body.appendChild(n); mk.push(n); } }
    return out; })()`;
  const info = (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result.result.value;
  if (!info || info.error) { console.error(info?.error || "no answer"); process.exit(1); }
  const pad = Number(process.env.CDP_PAD || 16), v = (await send("Page.getLayoutMetrics", {})).result.cssVisualViewport;
  const x = Math.max(0, info.crop.x - pad), y = Math.max(0, info.crop.y - pad);
  const w = Math.min(v.clientWidth - x, info.crop.w + 2 * pad), h = Math.min(v.clientHeight - y, info.crop.h + 2 * pad);
  const webp = /\.webp$/i.test(arg || "");
  const r = await send("Page.captureScreenshot", { format: webp ? "webp" : "png", quality: Number(process.env.CDP_SHOT_QUALITY || 70), clip: { x, y, width: w, height: h, scale: Number(process.env.CDP_SHOT_SCALE || 1) } });
  await send("Runtime.evaluate", { expression: "document.querySelectorAll('[data-shot-ring]').forEach((e) => e.remove())" });
  fs.writeFileSync(arg, Buffer.from(r.result.data, "base64"));
  console.log("saved", arg, `${Math.round(w)}x${Math.round(h)}`);
} else {
  console.error("commands: eval | evalnow | click | key | type | file | accept | front | shot | shotclip");
  process.exitCode = 2;
}
ws.close();
