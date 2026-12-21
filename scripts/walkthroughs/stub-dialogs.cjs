// TASKS.csv #5217 B3 — loaded into a TEST Electron only (NODE_OPTIONS="--require scripts/walkthroughs/stub-dialogs.cjs"): the native open / save / message dialogs
// answer "cancelled" at once, so a script that presses every ribbon button never stops on a dialog it cannot drive over the DevTools protocol.
// Never part of the app: nothing imports it, the installer does not ship it.
const { app } = require("electron");
const cancelled = () => {
  const { dialog } = require("electron");
  dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
  dialog.showSaveDialog = async () => ({ canceled: true, filePath: undefined });
  dialog.showMessageBox = async (...a) => { const o = a.find((x) => x && typeof x === "object" && !x.webContents) || {}; return { response: o.cancelId ?? Math.max(0, (o.buttons || []).length - 1), checkboxChecked: false }; };
  dialog.showMessageBoxSync = (...a) => { const o = a.find((x) => x && typeof x === "object" && !x.webContents) || {}; return o.cancelId ?? Math.max(0, (o.buttons || []).length - 1); };
  dialog.showOpenDialogSync = () => undefined; dialog.showSaveDialogSync = () => undefined;
};
if (app.isReady()) cancelled(); else app.whenReady().then(cancelled);
