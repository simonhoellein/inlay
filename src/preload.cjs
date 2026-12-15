const { contextBridge, ipcRenderer } = require('electron');

// Calls resolve to { ok, data } or { ok: false, error, code }. Errors thrown across the
// context bridge lose custom fields such as `code`, so src/renderer/lib/api.js unwraps them.
const invoke = (channel) => (payload) => ipcRenderer.invoke(channel, payload);

contextBridge.exposeInMainWorld('bridge', {
  getSettings: invoke('settings:get'),
  setSettings: invoke('settings:set'),
  appVersion: invoke('app:version'),
  checkUpdate: invoke('app:checkUpdate'),
  search: invoke('meta:search'),
  lookup: invoke('meta:lookup'),
  fetchImage: invoke('meta:image'),
  labelLogo: invoke('meta:labelLogo'),
  systemFonts: invoke('fonts:system'),
  openProject: invoke('project:open'),
  saveProject: invoke('project:save'),
  loadAutosave: invoke('autosave:load'),
  autosave: invoke('autosave:save'),
  autosaveNow: (state) => ipcRenderer.sendSync('autosave:sync', state),
  exportPdf: invoke('pdf:export'),
  printers: invoke('print:printers'),
  print: invoke('print:run'),
  openProjects: invoke('project:openMany'),
  openExternal: invoke('shell:openExternal'),
  onMenu: (callback) => ipcRenderer.on('menu', (_event, action) => callback(action)),
  printJob: invoke('print:job'),
  printReady: (result) => ipcRenderer.send('print:ready', result),
});
