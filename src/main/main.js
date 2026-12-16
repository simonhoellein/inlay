import { app, BrowserWindow, Menu, dialog, ipcMain, shell } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fontList from 'font-list';

import { assertHttps, getImageDataUrl } from './http.js';
import { publicSettings, updateSettings, getDiscogsToken, getGithubToken, getSpotifyCredentials } from './settings.js';
import { openProject, openProjects, saveProject, loadAutosave, writeAutosave, writeAutosaveSync, safeFileName } from './projects.js';
import { checkForUpdate, resetUpdateCache } from './updates.js';
import { runPrintJob } from './printing.js';
import { ensureDesktopIntegration } from './desktop.js';
import { searchDiscogs, lookupDiscogs, discogsLabelImage } from './sources/discogs.js';
import { searchItunes, lookupItunes } from './sources/itunes.js';
import { searchSpotify, lookupSpotify } from './sources/spotify.js';
import { searchMusicBrainz, lookupMusicBrainz } from './sources/musicbrainz.js';
import { normalizeProject, projectTitle } from '../shared/model.js';
import { TEMPLATE_KINDS, formatKinds } from '../shared/templates.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PRELOAD = path.join(here, '..', 'preload.cjs');
const RENDERER = path.join(here, '..', 'renderer');
const INDEX_PAGE = path.join(RENDERER, 'index.html');
const PRINT_PAGE = path.join(RENDERER, 'print.html');
const ICON = path.join(here, '..', 'assets', 'icon.png');

let mainWindow = null;
let cliMode = false;

// Every handler answers { ok, data } or { ok: false, error } so the renderer gets clean messages.
function handle(channel, fn) {
  ipcMain.handle(channel, async (event, payload) => {
    try {
      return { ok: true, data: await fn(payload, event) };
    } catch (err) {
      return { ok: false, error: err.message || String(err), code: err.code || null };
    }
  });
}

function requireHttps(url) {
  return assertHttps(url).toString();
}

async function settingsForLookup() {
  const settings = await publicSettings();
  return {
    country: settings.itunesCountry || 'US',
    token: await getDiscogsToken(),
    spotify: await getSpotifyCredentials(),
  };
}

handle('settings:get', () => publicSettings());
handle('settings:set', async (patch) => {
  const result = await updateSettings(patch);
  if ('githubToken' in (patch || {})) resetUpdateCache();
  return result;
});
handle('app:version', () => app.getVersion());
handle('app:checkUpdate', async (force) => checkForUpdate(app.getVersion(), await getGithubToken(), { force: Boolean(force) }));

handle('meta:search', async ({ source, query }) => {
  const q = String(query || '').trim();
  if (!q) return [];
  const { country, token, spotify } = await settingsForLookup();
  if (source === 'discogs') return searchDiscogs(q, token);
  if (source === 'itunes') return searchItunes(q, country);
  if (source === 'spotify') return searchSpotify(q, spotify, country);
  if (source === 'musicbrainz') return searchMusicBrainz(q);
  throw new Error(`Unknown source: ${source}`);
});

handle('meta:lookup', async ({ source, id, type }) => {
  const { country, token, spotify } = await settingsForLookup();
  if (source === 'discogs') return lookupDiscogs(id, type, token);
  if (source === 'itunes') return lookupItunes(id, country);
  if (source === 'spotify') return lookupSpotify(id, spotify, country);
  if (source === 'musicbrainz') return lookupMusicBrainz(id, type);
  throw new Error(`Unknown source: ${source}`);
});

handle('meta:image', (url) => getImageDataUrl(requireHttps(url)));

handle('meta:labelLogo', async (labelId) => {
  const url = await discogsLabelImage(labelId, await getDiscogsToken());
  if (!url) throw new Error('Discogs has no image for this label');
  return getImageDataUrl(url);
});

let systemFonts = null;
handle('fonts:system', async () => {
  if (!systemFonts) {
    const fonts = await fontList.getFonts({ disableQuoting: true });
    systemFonts = [...new Set(fonts.map((f) => f.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  }
  return systemFonts;
});

handle('project:open', async () => {
  const res = await openProject(mainWindow);
  return res && { path: res.path, project: normalizeProject(res.project) };
});

handle('project:save', ({ project, path: file, saveAs }) =>
  saveProject(mainWindow, { project, path: file, saveAs, suggestedName: projectTitle(normalizeProject(project)) }));

handle('autosave:load', () => loadAutosave());
handle('autosave:save', (state) => writeAutosave(state));
ipcMain.on('autosave:sync', (event, state) => {
  try {
    writeAutosaveSync(state);
    event.returnValue = true;
  } catch (err) {
    console.error('Autosave on close failed', err);
    event.returnValue = false;
  }
});

// A ruler test page needs no project; every other job needs at least one.
function jobEntries(entries, options = {}) {
  const list = Array.isArray(entries) ? entries : [];
  if (!list.length && options.testPage !== 'ruler') throw new Error('The print job is empty');
  return list.map((e) => ({
    project: normalizeProject(e.project),
    kinds: Array.isArray(e.kinds) ? e.kinds.filter((k) => typeof k === 'string') : [],
    copies: e.copies,
  }));
}

handle('pdf:export', async ({ entries, options }) => {
  const list = jobEntries(entries, options);
  let name = list.length === 1 ? projectTitle(list[0].project) : 'Covers';
  if (options.testPage === 'ruler') name = 'Inlay scale test';
  const res = await dialog.showSaveDialog(mainWindow, {
    defaultPath: `${safeFileName(name)}.pdf`,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (res.canceled || !res.filePath) return null;
  const result = await runPrintJob({
    entries: list,
    options: { ...options, offset: null, section: 'all' },
    output: { type: 'pdf', path: res.filePath },
    preload: PRELOAD,
    printPage: PRINT_PAGE,
  });
  if (options.openAfter) shell.openPath(result.path);
  return result;
});

handle('print:printers', async () => {
  const printers = await mainWindow.webContents.getPrintersAsync();
  return printers.map((p) => ({ name: p.name, displayName: p.displayName || p.name }));
});

// section 'plain' or 'labels' prints one paper type at a time, so label sheets can be loaded in between.
handle('print:run', async ({ entries, options, printer, copies, systemDialog }) => {
  // The name ends up on the lp command line, so only accept printers the system knows.
  if (printer) {
    const known = await mainWindow.webContents.getPrintersAsync();
    if (!known.some((p) => p.name === printer)) throw new Error(`Unknown printer: ${printer}`);
  }
  return runPrintJob({
    entries: jobEntries(entries, options),
    options,
    output: { type: 'print', printer: printer || null, copies, systemDialog: Boolean(systemDialog) },
    preload: PRELOAD,
    printPage: PRINT_PAGE,
  });
});

handle('project:openMany', async () => {
  const list = await openProjects(mainWindow);
  return list.map((res) => ({ path: res.path, project: normalizeProject(res.project) }));
});

handle('shell:openExternal', (url) => shell.openExternal(requireHttps(url)));

function sendMenu(action) {
  mainWindow?.webContents.send('menu', action);
}

function buildMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        { label: 'New Project', accelerator: 'CmdOrCtrl+N', click: () => sendMenu('new') },
        { label: 'Open…', accelerator: 'CmdOrCtrl+O', click: () => sendMenu('open') },
        { label: 'Save', accelerator: 'CmdOrCtrl+S', click: () => sendMenu('save') },
        { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: () => sendMenu('saveAs') },
        { type: 'separator' },
        { label: 'Export PDF…', accelerator: 'CmdOrCtrl+E', click: () => sendMenu('export') },
        { label: 'Print…', accelerator: 'CmdOrCtrl+P', click: () => sendMenu('print') },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: () => sendMenu('undo') },
        { label: 'Redo', accelerator: 'CmdOrCtrl+Shift+Z', click: () => sendMenu('redo') },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'togglefullscreen' }],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1100,
    minHeight: 680,
    backgroundColor: '#131317',
    title: 'Inlay',
    icon: ICON,
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  mainWindow.loadFile(INDEX_PAGE);
}

function cliArg(name) {
  const idx = process.argv.indexOf(name);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

function cliArgs(name) {
  return process.argv.flatMap((arg, i) => (arg === name && process.argv[i + 1] ? [process.argv[i + 1]] : []));
}

// inlay --export a.cover.json [--export b.cover.json] --out covers.pdf
//   [--templates insert,tray,jcard,label] [--paper A4|Letter|A3] [--labels herma5115|plain]
async function runCliExport(projectPaths) {
  const projects = [];
  for (const file of projectPaths) projects.push(normalizeProject(JSON.parse(await fs.readFile(file, 'utf8'))));
  const first = projects[0];
  const out = path.resolve(cliArg('--out') || projectPaths[0].replace(/(\.cover)?\.json$/i, '') + '.pdf');
  const wanted = cliArg('--templates') ? new Set(cliArg('--templates').split(',')) : null;
  const entries = projects.map((project) => ({
    project,
    kinds: wanted ? TEMPLATE_KINDS.filter((k) => wanted.has(k)) : formatKinds(project).filter((k) => project.export.templates[k]),
    copies: 1,
  }));
  const options = { ...first.export };
  if (cliArg('--paper')) options.paper = cliArg('--paper');
  if (cliArg('--labels')) options.labelSheet = cliArg('--labels');
  const result = await runPrintJob({
    entries, options, output: { type: 'pdf', path: out }, preload: PRELOAD, printPage: PRINT_PAGE,
  });
  console.log(`Wrote ${result.path} (${result.pages} page${result.pages === 1 ? '' : 's'})`);
  for (const w of result.warnings) console.warn(`Warning: ${w}`);
}

// Every window, including the hidden print windows that render project files, stays on
// the page it was loaded with: no navigation in any frame, no new windows, no webviews.
app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-frame-navigate', (event) => event.preventDefault());
  contents.on('will-attach-webview', (event) => event.preventDefault());
});

app.whenReady().then(async () => {
  const exportPaths = cliArgs('--export');
  if (exportPaths.length) {
    cliMode = true;
    try {
      await runCliExport(exportPaths.map((p) => path.resolve(p)));
      app.exit(0);
    } catch (err) {
      console.error(err.message || err);
      app.exit(1);
    }
    return;
  }
  if (process.platform === 'darwin' && !app.isPackaged) app.dock.setIcon(ICON);
  ensureDesktopIntegration(ICON).catch((err) => console.warn('Could not install the desktop entry:', err.message));
  buildMenu();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (!cliMode && process.platform !== 'darwin') app.quit();
});
