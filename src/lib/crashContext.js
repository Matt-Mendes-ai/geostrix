// TASKS.csv #5277 — what the window holds, said to the main process as plain numbers (tabs, triangles shown and held, JS heap) so that if the renderer dies the crash log (#829) can
// say what it was carrying: the dead process cannot be asked. Sent a moment after a change and every 20 s for the heap. Browser fallback: nothing to send to.
const ctx = {};
let timer = null, ticker = null;

function send() {
  timer = null;
  const m = typeof performance !== "undefined" ? performance.memory : null;
  window.desktop?.crashContext?.({ ...ctx, ...(m ? { heapMB: m.usedJSHeapSize / 1048576, heapLimitMB: m.jsHeapSizeLimit / 1048576 } : {}) });
}

export function setCrashContext(patch) {
  if (typeof window === "undefined" || !window.desktop?.crashContext) return;
  Object.assign(ctx, patch);
  if (!timer) { timer = setTimeout(send, 2000); timer.unref?.(); } // unref: a Node test must not wait on them
  if (!ticker) { ticker = setInterval(send, 20000); ticker.unref?.(); }
}
