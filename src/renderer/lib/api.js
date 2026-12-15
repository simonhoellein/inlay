// Promise-based wrapper around the preload bridge that rethrows main-process errors
// with their `code` (for example DISCOGS_TOKEN).

const bridge = window.bridge;

function unwrap(res) {
  if (res && res.ok) return res.data;
  const err = new Error((res && res.error) || 'Unknown error');
  err.code = (res && res.code) || null;
  throw err;
}

const call = (fn) => (payload) => fn(payload).then(unwrap);

export const api = {
  getSettings: () => call(bridge.getSettings)(),
  setSettings: call(bridge.setSettings),
  appVersion: () => call(bridge.appVersion)(),
  checkUpdate: (force) => call(bridge.checkUpdate)(force),
  search: (source, query) => call(bridge.search)({ source, query }),
  lookup: (source, id, type) => call(bridge.lookup)({ source, id, type }),
  fetchImage: call(bridge.fetchImage),
  labelLogo: call(bridge.labelLogo),
  systemFonts: () => call(bridge.systemFonts)(),
  openProject: () => call(bridge.openProject)(),
  saveProject: (project, path, saveAs) => call(bridge.saveProject)({ project, path, saveAs }),
  loadAutosave: () => call(bridge.loadAutosave)(),
  autosave: call(bridge.autosave),
  autosaveNow: (state) => bridge.autosaveNow(state),
  exportPdf: (entries, options) => call(bridge.exportPdf)({ entries, options }),
  printers: () => call(bridge.printers)(),
  printJob: (job) => call(bridge.print)(job),
  openProjects: () => call(bridge.openProjects)(),
  openExternal: call(bridge.openExternal),
  onMenu: (callback) => bridge.onMenu(callback),
  print: {
    getJob: () => call(bridge.printJob)(),
    ready: (result) => bridge.printReady(result),
  },
};
