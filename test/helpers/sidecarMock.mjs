// A mocked Python engine for the job tests: fetch, and the desktop bridge stub (desktop.js reads window.desktop once, at import).
globalThis.window = { desktop: { isDesktop: true, getSidecarToken: async () => "tok", ensureSidecar: async () => ({ spawned: false }) }, dispatchEvent() {} };
const D = await import("../../src/lib/desktop.js");
const { createProjectJobs } = await import("../../src/lib/projectJobs.js");

export const calls = []; // "METHOD /path", without /health
let server;
export const reply = (o, s = 200) => ({ ok: s < 400, status: s, text: async () => (o === undefined ? "" : typeof o === "string" ? o : JSON.stringify(o)), json: async () => o });
export const engine = (fn) => { calls.length = 0; server = fn; };
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url);
  if (u.pathname === "/health") return reply({ proof: await D.sidecarProof("tok", u.searchParams.get("nonce")) });
  calls.push(`${opts.method || "GET"} ${u.pathname}`);
  return server(u.pathname, opts);
};
export const count = (re) => calls.filter((c) => re.test(c)).length;
export const until = async (fn, ms = 9000) => {
  const t = Date.now();
  while (!fn()) { if (Date.now() - t > ms) throw new Error(`timed out: ${calls.join(", ")}`); await new Promise((r) => setTimeout(r, 20)); }
};
export const gate = () => { let open; const wait = new Promise((r) => { open = r; }); return { wait, open }; };

// The store's job registry over two tabs, A and B. notes: what it told the user.
export function tabs() {
  const state = { shown: "A", open: new Set(["A", "B"]), notes: [] };
  const jobs = createProjectJobs({
    activeKey: () => state.shown, tabOfKey: (k) => (state.open.has(k) && k !== state.shown ? { name: k } : null),
    loading: () => false, whenLoaded: async () => {}, markUnsaved: () => {}, notify: (e) => state.notes.push(e),
  });
  return Object.assign(state, {
    startJob: (o) => jobs.start(o),
    show(k) { state.shown = k; jobs.projectShown(k); },
    close(k, reason) { state.open.delete(k); jobs.projectClosed(k, reason); },
    // how many jobs the project still holds: closing it announces each one
    registered(k) { const n = state.notes.length; jobs.projectClosed(k); return state.notes.slice(n).filter((e) => e.kind === "cancelled").length; },
  });
}
