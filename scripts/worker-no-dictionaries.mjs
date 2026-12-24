// TASKS.csv #5555 — Vite builds each worker on its own, and each parsed the four dictionaries (9.6 MB of JSON) through lib/i18n.js, though no worker loads a
// language: one that writes text is sent the dictionary by message (explicitSurface.worker.js). In worker builds only, i18n.js's loaders give nothing.
export const workerNoDictionaries = () => ({
  name: "geostrix-worker-no-dictionaries",
  transform(code, id) {
    if (!/[\\/]src[\\/]lib[\\/]i18n\.js$/.test(id.split("?")[0])) return null;
    return { code: code.replace(/import\("\.\.\/locales\/\w+\.json"\)/g, "Promise.resolve({ default: null })"), map: null };
  },
});
