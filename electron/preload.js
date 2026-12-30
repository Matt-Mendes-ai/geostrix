const { contextBridge, ipcRenderer, webUtils } = require("electron"); // webUtils: TASKS.csv #1716

contextBridge.exposeInMainWorld("desktop", {
  isDesktop: true,
  getSidecarToken: () => ipcRenderer.invoke("sidecar-token"), // TASKS.csv #321
  ensureSidecar: () => ipcRenderer.invoke("sidecar-ensure"), // TASKS.csv #440
  getSidecarPort: () => ipcRenderer.invoke("sidecar-port"), // TASKS.csv #2241
  isSidecarRunning: () => ipcRenderer.invoke("sidecar-running"), // TASKS.csv #440
  // TASKS.csv #638 — optional add-ons
  addonStatus: (id) => ipcRenderer.invoke("addon-status", id),
  addonNotices: (id) => ipcRenderer.invoke("addon-notices", id), // TASKS.csv #669
  addonCpuCheck: () => ipcRenderer.invoke("addon-cpu-check"), // TASKS.csv #689
  addonInstall: (id) => ipcRenderer.invoke("addon-install", id),
  addonCancelInstall: (id) => ipcRenderer.invoke("addon-cancel-install", id),
  addonUninstall: (id) => ipcRenderer.invoke("addon-uninstall", id),
  addonEnsure: (id) => ipcRenderer.invoke("addon-ensure", id),
  addonConnection: (id) => ipcRenderer.invoke("addon-connection", id),
  addonStop: (id) => ipcRenderer.invoke("addon-stop", id),
  onAddonEvent: (cb) => { const h = (_e, ev) => cb(ev); ipcRenderer.on("addon-event", h); return () => ipcRenderer.removeListener("addon-event", h); },
  openSectionWindow: (payload) => ipcRenderer.invoke("open-section-window", payload),
  closeSectionWindows: () => ipcRenderer.invoke("close-section-windows"), // TASKS.csv #2516
  sectionWindowsMayClose: () => ipcRenderer.invoke("may-close-section-windows"), // TASKS.csv #2620 — the 'Unsaved lines' question, before a load (#4000: async, asked in the window)
  sendSectionSnapshot: (payload) => ipcRenderer.invoke("section-snapshot", payload),
  onSectionSnapshot: (cb) => { const h = (_e, d) => cb(d); ipcRenderer.on("section-snapshot", h); return () => ipcRenderer.removeListener("section-snapshot", h); },
  sendSectionContacts: (payload) => ipcRenderer.invoke("section-contacts", payload),
  onSectionContacts: (cb) => { const h = (_e, d) => cb(d); ipcRenderer.on("section-contacts", h); return () => ipcRenderer.removeListener("section-contacts", h); },
  exportPDF: (payload) => ipcRenderer.invoke("export-pdf", payload),
  exportPDFData: (payload) => ipcRenderer.invoke("export-pdf-data", payload), // TASKS.csv #909
  saveFile: (payload) => ipcRenderer.invoke("save-file", payload),
  saveFileTo: (payload) => ipcRenderer.invoke("save-file-to", payload), // TASKS.csv #553
  openFile: (payload) => ipcRenderer.invoke("open-file", payload),
  fetchSRTMTile: (z, x, y, reqId) => ipcRenderer.invoke("fetch-srtm-tile", { z, x, y, reqId }), // reqId: TASKS.csv #3963 — the request abortNetFetch can stop
  fetchWebLayerUrl: (url, reqId) => ipcRenderer.invoke("fetch-web-layer", { url, reqId }),
  abortNetFetch: (reqId) => ipcRenderer.send("net-abort", reqId), // TASKS.csv #3963 — stops the download that carries this id
  remoteSensingFetch: (req) => ipcRenderer.invoke("remote-sensing-fetch", req), // TASKS.csv #784
  geochemFetch: (req) => ipcRenderer.invoke("geochem-fetch", req), // TASKS.csv #846
  macrostratFetch: (req) => ipcRenderer.invoke("macrostrat-fetch", req), // TASKS.csv #2005
  updaterCheck: () => ipcRenderer.invoke("updater-check"),
  updaterDownload: () => ipcRenderer.invoke("updater-download"),
  updaterInstall: () => ipcRenderer.invoke("updater-install"),
  onSessionEnding: (cb) => { const h = () => cb(); ipcRenderer.on("session-ending", h); return () => ipcRenderer.removeListener("session-ending", h); }, // TASKS.csv #5328
  onUpdaterEvent: (cb) => { const h = (_e, d) => cb(d); ipcRenderer.on("updater-event", h); return () => ipcRenderer.removeListener("updater-event", h); },
  dbConnect: (config) => ipcRenderer.invoke("db-connect", config),
  refocusAfterDialog: () => ipcRenderer.send("refocus-after-dialog"), // TASKS.csv #622
  setLanguage: (code) => ipcRenderer.send("set-language", code), // TASKS.csv #786 — the native menu follows the interface language
  setTextSize: (size) => ipcRenderer.send("set-text-size", size), // TASKS.csv #3900 — the View menu's Text size items show the setting
  // TASKS.csv #598 — Help > Report a problem
  problemReportInfo: () => ipcRenderer.invoke("problem-report-info"),
  recordCrash: (rec) => ipcRenderer.send("record-crash", rec), // TASKS.csv #829
  crashContext: (ctx) => ipcRenderer.send("crash-context", ctx), // TASKS.csv #5277 — numbers for the log line a dead renderer leaves
  captureWindow: () => ipcRenderer.invoke("capture-window"),
  saveProblemReport: (bytes, name) => ipcRenderer.invoke("save-problem-report", { bytes, name }),
  emailSupport: (subject, body) => ipcRenderer.invoke("email-support", { subject, body }),
  showReportFile: (file) => ipcRenderer.invoke("show-report-file", { file }),
  dbPasswordStatus: (config) => ipcRenderer.invoke("db-password-status", config), // TASKS.csv #621
  dbForgetPassword: (config) => ipcRenderer.invoke("db-forget-password", config), // TASKS.csv #621
  dbDisconnect: (id) => ipcRenderer.invoke("db-disconnect", { id }),
  dbLiveQuery: (id, sql, opts = {}) => ipcRenderer.invoke("db-live-query", { id, sql, importStep: opts.importStep === true }), // #665
  dbLiveListTables: (id) => ipcRenderer.invoke("db-live-list-tables", { id }),
  // TASKS.csv #5232 phase 5 — the survey folder watch (read-only): choose a folder, resume a remembered one (the person confirms it), stop; files and state arrive as events
  watchChoose: () => ipcRenderer.invoke("watch-choose"),
  watchResume: (dir) => ipcRenderer.invoke("watch-resume", { dir }),
  watchStop: () => ipcRenderer.invoke("watch-stop"),
  onWatchFile: (cb) => { const h = (_e, d) => cb(d); ipcRenderer.on("watch-file", h); return () => ipcRenderer.removeListener("watch-file", h); },
  onWatchState: (cb) => { const h = (_e, d) => cb(d); ipcRenderer.on("watch-state", h); return () => ipcRenderer.removeListener("watch-state", h); },
  fsListDir: (dirPath) => ipcRenderer.invoke("fs-list-dir", { dirPath }),
  fsListDrives: () => ipcRenderer.invoke("fs-list-drives"),
  fsReadFile: (filePath) => ipcRenderer.invoke("fs-read-file", { filePath }),
  fsReadRange: (filePath, offset, length) => ipcRenderer.invoke("fs-read-range", { filePath, offset, length }), // TASKS.csv #1351
  // TASKS.csv #1716 — a big GeoPackage read in the main process: these take the File the user chose (input or drop), not a path, so
  // the renderer can only ever point them at a file the user picked; a File with no path on disk returns { ok: false }
  gpkgIndex: (file) => { const filePath = webUtils.getPathForFile(file); return filePath ? ipcRenderer.invoke("gpkg-index", { filePath }) : Promise.resolve({ ok: false, error: "no path" }); },
  tabSiblingShapefile: (file) => { const filePath = webUtils.getPathForFile(file); return filePath ? ipcRenderer.invoke("tab-sibling-shapefile", { filePath }) : Promise.resolve({ ok: false, error: "no path" }); }, // TASKS.csv #1349
  gpkgRead: (file, opts) => { const filePath = webUtils.getPathForFile(file); return filePath ? ipcRenderer.invoke("gpkg-read", { filePath, ...opts }) : Promise.resolve({ ok: false, error: "no path" }); },
  // TASKS.csv #5296 — core and RC photos (electron/corePhotos.js): the folder is granted by the native dialog, then only an id and a relative path travel
  photoPickFolder: (opts) => ipcRenderer.invoke("photo-pick-folder", opts), photoOpenRoot: (opts) => ipcRenderer.invoke("photo-open-root", opts), photoScan: (opts) => ipcRenderer.invoke("photo-scan", opts),
  photoRead: (opts) => ipcRenderer.invoke("photo-read", opts), photoCachePut: (opts) => ipcRenderer.invoke("photo-cache-put", opts), photoOpenOriginal: (opts) => ipcRenderer.invoke("photo-open-original", opts), photoClearCache: () => ipcRenderer.invoke("photo-clear-cache"),
  photoShow: (opts) => ipcRenderer.invoke("photo-show", opts), photoIndexSet: (p) => ipcRenderer.invoke("photo-index-set", p), photoIndexGet: (ids) => ipcRenderer.invoke("photo-index-get", ids), onPhotoShow: (cb) => { const h = (_e, d) => cb(d); ipcRenderer.on("photo-show", h); return () => ipcRenderer.removeListener("photo-show", h); }, // TASKS.csv #5296 phase 2
  sampleDataPath: () => ipcRenderer.invoke("sample-data-path"),
  // TASKS.csv #3100 — the BC samples (not shipped): where each is, and the download on request
  sampleStatusAtStart: (() => { try { return ipcRenderer.sendSync("sample-status-sync"); } catch (_) { return {}; } })(),
  sampleStatus: () => ipcRenderer.invoke("sample-status"),
  sampleDownload: (id) => ipcRenderer.invoke("sample-download", id),
  sampleDownloadCancel: () => ipcRenderer.invoke("sample-download-cancel"),
  onSampleDownloadProgress: (cb) => { const h = (_e, d) => cb(d); ipcRenderer.on("sample-download-progress", h); return () => ipcRenderer.removeListener("sample-download-progress", h); },
  autosaveWrite: (payload) => ipcRenderer.invoke("autosave-write", payload),
  autosaveWriteParts: (payload) => ipcRenderer.invoke("autosave-write-parts", payload), // TASKS.csv #1975
  autosaveRead: (opts) => ipcRenderer.invoke("autosave-read", opts),
  projectFileTimes: (files) => ipcRenderer.invoke("project-file-times", files), // TASKS.csv #5404
  autosaveQuarantine: (opts) => ipcRenderer.invoke("autosave-quarantine", opts), // TASKS.csv #475
  autosaveClear: () => ipcRenderer.invoke("autosave-clear"),
  setDirtyState: (dirty, names, unfinished) => ipcRenderer.send("set-dirty-state", dirty, names, unfinished),
  savedForClose: (ok) => ipcRenderer.send("saved-for-close", !!ok), // TASKS.csv #5429
  getSectionData: () => ipcRenderer.invoke("get-section-data"), // TASKS.csv #617
  closeSectionTab: (id) => ipcRenderer.invoke("section-tab-closed", id), // TASKS.csv #1303
  popOutSectionTab: (payload) => ipcRenderer.invoke("section-tab-popout", payload),
  setSectionTabUnsaved: (id, unsaved, text) => ipcRenderer.send("section-tab-unsaved", id, unsaved, text), // TASKS.csv #1323
  copyText: (text) => ipcRenderer.invoke("copy-text", text), // TASKS.csv #589 — no web clipboard permission needed
  computerTemplatesRead: () => ipcRenderer.invoke("computer-templates-read"), // TASKS.csv #1487
  computerTemplatesWrite: (content) => ipcRenderer.invoke("computer-templates-write", content), // TASKS.csv #1487
  onSectionData: (cb) => { const h = (_e, d) => cb(d); ipcRenderer.on("section-data", h); return () => ipcRenderer.removeListener("section-data", h); },
  showSection: (id) => ipcRenderer.invoke("show-section", id), // TASKS.csv #5212
  onSectionShow: (cb) => { const h = (_e, id) => cb(id); ipcRenderer.on("section-show", h); return () => ipcRenderer.removeListener("section-show", h); },
  onMenu: (cb) => { const h = (_e, action) => cb(action); ipcRenderer.on("menu", h); return () => ipcRenderer.removeListener("menu", h); },
  // TASKS.csv #3190 — AI App Access (the optional, local, read-only MCP server): the switch, its status, and the window answering the project questions
  mcpStatus: () => ipcRenderer.invoke("mcp-status"),
  mcpSetEnabled: (on, remember) => ipcRenderer.invoke("mcp-set-enabled", { on, remember }),
  mcpStop: () => ipcRenderer.invoke("mcp-stop"),
  mcpSetChanges: (on) => ipcRenderer.invoke("mcp-set-changes", { on }), // TASKS.csv #3932
  mcpForgetClients: () => ipcRenderer.invoke("mcp-forget-clients"),
  mcpConfig: () => ipcRenderer.invoke("mcp-config"),
  mcpRespond: (id, payload) => ipcRenderer.send("mcp-respond", { id, payload }),
  onMcpStatus: (cb) => { const h = (_e, s) => cb(s); ipcRenderer.on("mcp-status", h); return () => ipcRenderer.removeListener("mcp-status", h); },
  // TASKS.csv #3995 — a question the main process asks in the window's own dialog (electron/mainAsk.js); onAsk(req), onCancel(id)
  onMainAsk: (onAsk, onCancel) => { const a = (_e, r) => onAsk(r), c = (_e, id) => onCancel?.(id); ipcRenderer.on("main-ask", a); ipcRenderer.on("main-ask-cancel", c); return () => { ipcRenderer.removeListener("main-ask", a); ipcRenderer.removeListener("main-ask-cancel", c); }; },
  mainAskAck: (id) => ipcRenderer.send("main-ask-ack", id),
  mainAskAnswer: (id, value) => ipcRenderer.send("main-ask-answer", id, value),
  onMcpRequest: (cb) => { const h = (_e, r) => cb(r); ipcRenderer.on("mcp-request", h); return () => ipcRenderer.removeListener("mcp-request", h); },
  takeLaunchFile: () => ipcRenderer.invoke("take-launch-file"), // TASKS.csv #914
  projectTaken: (version, leftOut) => ipcRenderer.invoke("project-taken", version, leftOut), // TASKS.csv #6002
  readProjectBackup: (filePath, kept) => ipcRenderer.invoke("read-project-backup", { filePath, kept }), // TASKS.csv #5763
  onLaunchFile: (cb) => { const h = () => cb(); ipcRenderer.on("launch-file", h); return () => ipcRenderer.removeListener("launch-file", h); },
});
