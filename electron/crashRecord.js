// TASKS.csv #5277 (Matt's window "stopped working (crashed)" while he showed many imported DXF surfaces; GeoStrix kept no record of it) — the line that goes into
// userData/screen-crashes.log (#829) when the window's renderer process dies: why (Electron's reason and exit code), what the app held (every process's memory, the system's),
// and what the window was doing (open tabs, triangles shown and held, JS heap), as the window last reported it (src/lib/crashContext.js). The problem report already includes the
// log's tail. Plain Node (CommonJS), no Electron: main.js passes the numbers in, and the tests run it.
"use strict";

const clip = (v, n) => String(v ?? "").slice(0, n);
const num = (v) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.round(Number(v)) : null);
const mb = (kb) => (Number.isFinite(Number(kb)) ? Math.round(Number(kb) / 1024) : null);

// the numbers the window reports (never text: the renderer is not trusted to name a file or write a line)
function cleanContext(c) {
  const o = {};
  for (const k of ["tabs", "shownTriangles", "heldTriangles", "surfaces", "heapMB", "heapLimitMB"]) { const v = num(c?.[k]); if (v !== null) o[k] = v; }
  return o;
}

// details: Electron's render-process-gone details { reason, exitCode }; metrics: app.getAppMetrics() ([{ type, pid, memory: { workingSetSize, peakWorkingSetSize, privateBytes } }], KB);
// ctx: { ...numbers, at (ms) } the window's last report; sys: { freeBytes, totalBytes }
function goneRecord({ details, metrics, ctx, version, now = Date.now(), sys = {} }) {
  const reason = clip(details?.reason, 40), exitCode = num(details?.exitCode);
  const procs = (metrics || []).slice(0, 12).map((p) => ({ type: clip(p?.type, 20), workingSetMB: mb(p?.memory?.workingSetSize), peakMB: mb(p?.memory?.peakWorkingSetSize), privateMB: mb(p?.memory?.privateBytes) }));
  return {
    at: new Date(now).toISOString(), app: clip(version, 20), scope: "renderer-gone", window: "#/ (main window)",
    message: `The window's renderer process ended: ${reason}${exitCode === null ? "" : `, exit code ${exitCode}`}`, stack: "",
    reason, exitCode, ...cleanContext(ctx), reportedSecondsAgo: Number.isFinite(ctx?.at) ? Math.max(0, Math.round((now - ctx.at) / 1000)) : null,
    processes: procs, systemFreeMB: num(sys.freeBytes / 1048576), systemTotalMB: num(sys.totalBytes / 1048576),
  };
}

module.exports = { goneRecord, cleanContext };
