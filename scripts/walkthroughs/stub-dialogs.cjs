// TASKS.csv #5217 B3 — loaded into a TEST Electron only (NODE_OPTIONS="--require <a path with no spaces to a copy of this file>": NODE_OPTIONS splits on spaces): the native open / save / message dialogs
// answer "cancelled" at once, so a script that presses every ribbon button never stops on a dialog it cannot drive over the DevTools protocol.
// Never part of the app: nothing imports it, the installer does not ship it.
const stub = () => {
  const { app, dialog } = require("electron"); // not there yet while NODE_OPTIONS preloads run: tried again until Electron has registered it
  const o = (a) => a.find((x) => x && typeof x === "object" && !x.webContents) || {};
  const cancelId = (a) => { const x = o(a); return x.cancelId ?? Math.max(0, (x.buttons || []).length - 1); };
  dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
  dialog.showSaveDialog = async () => ({ canceled: true, filePath: undefined });
  dialog.showMessageBox = async (...a) => ({ response: cancelId(a), checkboxChecked: false });
  dialog.showMessageBoxSync = (...a) => cancelId(a);
  dialog.showOpenDialogSync = () => undefined; dialog.showSaveDialogSync = () => undefined;
  void app;
};
const tryStub = () => { try { stub(); } catch (e) { if (/Cannot find module/.test(String(e))) setTimeout(tryStub, 5); else console.error(e); } };
tryStub();
