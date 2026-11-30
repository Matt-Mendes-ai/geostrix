// TASKS.csv #4261 (#4244, Kendal review) — a class of the surface samples' colouring (Lith1: Vm, Pf ...) is hidden or shown by a click on its legend row, so 'show only Pf' can be
// done. The hidden class labels are a list on the colouring's settings (layerStyles.surface_anomaly.hiddenClasses). Pure.
export const hiddenOf = (cfg) => new Set(Array.isArray(cfg?.hiddenClasses) ? cfg.hiddenClasses : []);
export const toggleHidden = (cfg, label) => { const s = hiddenOf(cfg); if (s.has(label)) s.delete(label); else s.add(label); return [...s]; };
