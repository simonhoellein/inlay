import { createStore } from './lib/store.js';
import { renderSheet, fitText, ensureFonts, ensureImageSizes, blurredArtwork, overflowMessages } from './lib/render.js';
import { buildPrintDocument, finishDocument } from './lib/printDoc.js';
import { prepareArtwork, paletteFromImage, readFileAsDataUrl } from './lib/images.js';
import { bindControls } from './ui/bind.js';
import { initImportPanel } from './ui/importPanel.js';
import { initTracksPanel } from './ui/tracksPanel.js';
import { initStylePanel } from './ui/stylePanel.js';
import { initImagesPanel } from './ui/imagesPanel.js';
import { initExportPanel } from './ui/exportPanel.js';
import { initLayoutPanel } from './ui/layoutPanel.js';
import { initArrange } from './ui/arrange.js';
import { createProject, normalizeProject, projectTitle, coverImage } from '../shared/model.js';
import {
  getLayout, labelGeometry, formatOf, kindFormat, FORMATS, LABEL_PRESETS, STANDARD_SIZES, TEMPLATE_KINDS, TEMPLATE_LABELS,
} from '../shared/templates.js';
import { buildSchemes } from '../shared/colors.js';
import { normalizeBarcode } from '../shared/barcode.js';

import { api } from './lib/api.js';

const $ = (id) => document.getElementById(id);

const FLAP_OPTIONS = [
  ['tracks', 'Tracklist (compact)'],
  ['info', 'Production info'],
  ['title', 'Artist and album'],
  ['logo', 'Logo and catalog no.'],
  ['blank', 'Empty'],
];

const ui = {
  template: 'insert', panel: 'import', filePath: null, dirty: false, guides: true, zoom: 'fit',
  // Last cover shown per format, so switching back returns to it.
  templateByFormat: { cd: 'insert', tape: 'jcard' },
};

let renderToken = 0;
let renderQueued = false;
let autosaveTimer = null;

// An optional action ({ label, run }) adds a button that leads to the next step.
function toast(message, type = 'info', action = null) {
  const node = document.createElement('div');
  node.className = `toast ${type}`;
  node.setAttribute('role', type === 'error' ? 'alert' : 'status');
  const text = document.createElement('span');
  text.textContent = message;
  node.append(text);
  if (action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'small';
    button.textContent = action.label;
    button.addEventListener('click', () => {
      node.remove();
      action.run();
    });
    node.append(button);
  }
  $('toasts').append(node);
  setTimeout(() => node.remove(), type === 'error' ? 8000 : action ? 7000 : 4500);
}

let settings = await api.getSettings().catch(() => ({ paper: 'A4', autoColors: true, maxArtPx: 2400 }));

// New projects keep the current format and use the sizes measured for the user's cases.
function freshProject(format = 'cd') {
  const p = createProject();
  p.format = format;
  p.export.paper = settings.paper || 'A4';
  for (const [kind, size] of Object.entries(settings.sizeDefaults || {})) {
    if (p.layout[kind]?.size) Object.assign(p.layout[kind].size, size);
  }
  return p;
}

const autosaved = await api.loadAutosave().catch(() => null);
const initial = autosaved?.project ? normalizeProject(autosaved.project) : freshProject();
// Autosaves from before the CD/tape split: a project last shown as J-card is a tape.
if (autosaved?.project && !autosaved.project.format && autosaved.ui?.template === 'jcard') initial.format = 'tape';
const store = createStore(initial);
if (autosaved?.ui) {
  if (TEMPLATE_KINDS.includes(autosaved.ui.template)) ui.template = autosaved.ui.template;
  for (const [format, kind] of Object.entries(autosaved.ui.templateByFormat || {})) {
    if (FORMATS[format]?.kinds.includes(kind)) ui.templateByFormat[format] = kind;
  }
  if (autosaved.ui.panel) ui.panel = autosaved.ui.panel;
  ui.filePath = autosaved.ui.filePath || null;
  ui.dirty = Boolean(autosaved.ui.dirty);
}

const listeners = { template: new Set(), panel: new Set() };

const app = {
  api,
  store,
  toast,
  get settings() {
    return settings;
  },
  get template() {
    return ui.template;
  },
  get format() {
    return formatOf(store.get());
  },
  on(event, fn) {
    listeners[event].add(fn);
  },
  requestRender() {
    scheduleRender();
  },
  showPanel(name) {
    showPanel(name);
  },
  // Returns false when the settings could not be written.
  async saveSettings(patch) {
    try {
      settings = await api.setSettings(patch);
      return true;
    } catch (err) {
      toast(`Could not save settings: ${err.message}`, 'error');
      return false;
    }
  },
  confirm(title, text, okLabel = 'Continue') {
    const dialog = $('confirmDialog');
    $('confirmTitle').textContent = title;
    $('confirmText').textContent = text;
    $('confirmOk').textContent = okLabel;
    dialog.returnValue = '';
    dialog.showModal();
    return new Promise((resolve) => {
      dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
    });
  },
  // Downscales an image to the configured maximum size.
  async prepareImage(rawDataUrl) {
    return (await prepareArtwork(rawDataUrl, Number(settings.maxArtPx) || 2400)).dataUrl;
  },
  // Downscales the artwork, extracts its palette and optionally applies the first scheme.
  async applyArtwork(rawDataUrl) {
    const art = await prepareArtwork(rawDataUrl, Number(settings.maxArtPx) || 2400);
    const palette = await paletteFromImage(art.dataUrl);
    const scheme = settings.autoColors ? buildSchemes(palette)[0] : null;
    store.update((d) => {
      d.images.art = art.dataUrl;
      for (const kind of TEMPLATE_KINDS) Object.assign(d.layout[kind].art, { zoom: 1, x: 0, y: 0, rotate: 0 });
      d.palette = palette;
      if (scheme) Object.assign(d.colors, scheme.colors);
    }, { origin: 'art' });
  },
};

// Panels and bindings

for (const select of document.querySelectorAll('.flap-select')) {
  select.append(...FLAP_OPTIONS.map(([value, label]) => new Option(label, value)));
}

const stage = $('previewStage');
const preview = $('preview');

const importPanel = initImportPanel(app);
const tracksPanel = initTracksPanel(app);
const stylePanel = initStylePanel(app);
initImagesPanel(app);
const exportPanel = initExportPanel(app);
initLayoutPanel(app);
const arrange = initArrange(app, { stage, isActive: () => ui.panel !== 'export' });

app.syncBindings = bindControls($('panels'), store, {
  kind: () => ui.template,
  onChange(draft, path, value) {
    // A 3-panel J-card has no inside panel, so the flap must carry the tracklist.
    if (path === 'layout.jcard.panels') {
      if (value === 3) draft.layout.jcard.flap = 'tracks';
      else if (draft.layout.jcard.flap === 'tracks') draft.layout.jcard.flap = 'info';
    }
    if (path === 'layout.label.preset' && LABEL_PRESETS[value]) {
      draft.layout.label.outer = LABEL_PRESETS[value].outer;
      draft.layout.label.hole = LABEL_PRESETS[value].hole;
    }
  },
});

// Elements marked data-for-format only show for that format (CD or tape).
function updateFormatUi(state = store.get()) {
  const format = formatOf(state);
  document.body.dataset.format = format;
  for (const b of $('formatSwitch').querySelectorAll('button')) b.classList.toggle('active', b.dataset.setFormat === format);
  for (const node of document.querySelectorAll('[data-for-format]')) node.hidden = node.dataset.forFormat !== format;
  // Undo/redo or opening a project can change the format under the current cover.
  if (kindFormat(ui.template) !== format) showTemplate(ui.templateByFormat[format]);
}

// data-only-template="insert tray" shows an element for those covers only.
function updateTemplateUi() {
  for (const node of document.querySelectorAll('[data-cover-name]')) node.textContent = TEMPLATE_LABELS[ui.template];
  for (const node of document.querySelectorAll('[data-only-template]')) {
    node.hidden = !node.dataset.onlyTemplate.split(' ').includes(ui.template);
  }
}

function showPanel(name) {
  const modeChanged = (ui.panel === 'export') !== (name === 'export');
  ui.panel = name;
  document.body.dataset.panel = name;
  for (const b of $('sideTabs').querySelectorAll('button')) {
    const active = b.dataset.panel === name;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
    // Only the active step is in the tab order; the arrow keys move between steps.
    b.tabIndex = active ? 0 : -1;
  }
  for (const p of $('panels').querySelectorAll('.side-panel')) p.classList.toggle('active', p.dataset.panel === name);
  if (name === 'export') exportPanel.onShow();
  listeners.panel.forEach((fn) => fn(name));
  if (modeChanged) scheduleRender();
  scheduleAutosave();
}

function showTemplate(kind) {
  ui.template = kind;
  ui.templateByFormat[kindFormat(kind)] = kind;
  for (const b of $('templateTabs').querySelectorAll('button')) b.classList.toggle('active', b.dataset.template === kind);
  for (const h of document.querySelectorAll('[data-layout-head]')) h.classList.toggle('current', h.dataset.layoutHead === kind);
  updateTemplateUi();
  app.syncBindings(store.get());
  listeners.template.forEach((fn) => fn(kind));
  scheduleRender();
  scheduleAutosave();
}

$('sideTabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-panel]');
  if (b) showPanel(b.dataset.panel);
});
$('sideTabs').addEventListener('keydown', (e) => {
  const tabs = [...$('sideTabs').querySelectorAll('button[data-panel]')];
  const index = tabs.indexOf(document.activeElement);
  if (index < 0) return;
  const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: tabs.length - 1 }[e.key];
  if (next === undefined) return;
  e.preventDefault();
  const tab = tabs[(next + tabs.length) % tabs.length];
  showPanel(tab.dataset.panel);
  tab.focus();
});
$('templateTabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-template]');
  if (!b) return;
  showTemplate(b.dataset.template);
  // Picking a cover while the sheet preview is open switches back to the cover preview.
  if (ui.panel === 'export') showPanel('layout');
});

$('formatSwitch').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-set-format]');
  if (!b || b.dataset.setFormat === formatOf(store.get())) return;
  store.update((d) => {
    d.format = b.dataset.setFormat;
  }, { origin: 'format' });
  toast(b.dataset.setFormat === 'tape'
    ? 'Tape project: the J-card is shown and printed. Text, tracks and artwork stay the same.'
    : 'CD project: insert, tray card and disc label are shown and printed. Text, tracks and artwork stay the same.');
});

// Sizes measured from the user's own cases, per cover type.
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-size-action]');
  if (!b) return;
  const kinds = [ui.template];
  if (b.dataset.sizeAction === 'reset') {
    store.update((d) => {
      for (const kind of kinds) d.layout[kind].size = { ...STANDARD_SIZES[kind] };
    });
    toast('Standard sizes restored');
    return;
  }
  const state = store.get();
  const defaults = { ...(settings.sizeDefaults || {}) };
  for (const kind of kinds) defaults[kind] = { ...state.layout[kind].size };
  app.saveSettings({ sizeDefaults: defaults }).then((ok) => ok && toast('New projects will use these sizes', 'success'));
});

// Preview: one cover, or the print sheets while the Print tab is open.

// "Fit" shows the whole cover, or up to two print pages side by side.
function fitScale(w, h, across = 1) {
  if (ui.zoom !== 'fit') return Number(ui.zoom);
  const box = preview.getBoundingClientRect();
  const extra = across > 1 ? 40 : 0;
  // The vertical margin leaves room for the floating item bar and canvas controls.
  return Math.max(0.1, Math.min((box.width - 80 - extra) / (w * across), (box.height - 128 - extra) / h));
}

function scaleFrames() {
  const frames = [...stage.querySelectorAll('.preview-frame, .page-frame')];
  const across = Math.min(2, stage.querySelectorAll('.page-frame').length) || 1;
  for (const frame of frames) {
    const child = frame.firstElementChild;
    if (!child) continue;
    const w = child.offsetWidth;
    const h = child.offsetHeight;
    const scale = fitScale(w, h, across);
    child.style.transform = `scale(${scale})`;
    frame.style.width = `${w * scale}px`;
    frame.style.height = `${h * scale}px`;
  }
}

function showWarnings(messages) {
  $('warnings').replaceChildren(...messages.map((m) => {
    const d = document.createElement('div');
    d.textContent = `⚠ ${m}`;
    return d;
  }));
}

function coverInfo(state) {
  const layout = getLayout(ui.template, state);
  if (layout.shape === 'disc') {
    const g = labelGeometry(state);
    return `${layout.label} · Ø ${g.outer} mm, hole ${g.hole} mm, printed from Ø ${g.inner} mm`;
  }
  return `${layout.label} · ${layout.width} × ${layout.height} mm`;
}

async function renderCover(token) {
  const state = store.get();
  await ensureFonts(state);
  await ensureImageSizes([coverImage(state, ui.template)]);
  if (state.background.mode === 'art') await blurredArtwork(coverImage(state, ui.template));
  if (token !== renderToken) return;

  const sheet = renderSheet(ui.template, state, { guides: ui.guides });
  const frame = document.createElement('div');
  frame.className = 'preview-frame';
  frame.append(sheet);
  stage.replaceChildren(frame);
  stage.classList.remove('sheets');
  const report = (failed) => showWarnings(overflowMessages(ui.template, failed)
    .map((m) => `${m} Shorten the text or lower the minimum sizes.`));
  report(fitText(sheet));
  scaleFrames();
  arrange.refresh();

  $('sheetInfo').textContent = coverInfo(state);
  const { artist, album } = state.meta;
  $('emptyHint').hidden = Boolean(artist || album || state.tracks.length || state.images.art);

  // Logos change the line length once decoded, so fit once more after images load.
  const images = [...sheet.querySelectorAll('img')];
  if (images.length) {
    await Promise.all(images.map((img) => img.decode().catch(() => {})));
    if (token === renderToken) report(fitText(sheet));
  }
}

async function renderSheets(token) {
  const entries = exportPanel.entries();
  const doc = await buildPrintDocument(entries, exportPanel.options({ offset: null, section: 'all' }), { preview: true });
  if (token !== renderToken) return;
  const wrap = document.createElement('div');
  wrap.className = 'sheet-pages';
  doc.nodes.forEach((node, i) => {
    const frame = document.createElement('div');
    frame.className = 'page-frame';
    frame.append(node);
    const caption = document.createElement('div');
    caption.className = 'page-caption';
    const info = doc.pages[i];
    caption.textContent = `${i + 1} · ${info.type === 'labels' ? `${store.get().export.labelSheet === 'herma5115' ? 'HERMA 5115' : 'Label'} sheet` : info.paper}`;
    const holder = document.createElement('div');
    holder.className = 'page-holder';
    holder.append(frame, caption);
    wrap.append(holder);
  });
  stage.replaceChildren(wrap);
  stage.classList.add('sheets');
  $('emptyHint').hidden = true;
  const count = doc.nodes.length;
  $('sheetInfo').textContent = count ? `Print preview · ${count} page${count === 1 ? '' : 's'}` : 'Print preview · nothing selected';
  scaleFrames();
  arrange.refresh();
  const warnings = await finishDocument(doc);
  if (token === renderToken) showWarnings(warnings);
}

async function renderPreview() {
  const token = ++renderToken;
  $('guidesToggle').hidden = ui.panel === 'export';
  if (ui.panel === 'export') await renderSheets(token);
  else await renderCover(token);
}

function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    renderPreview().catch((err) => console.error(err));
  });
}

new ResizeObserver(() => scaleFrames()).observe(preview);

$('toggleGuides').addEventListener('change', (e) => {
  ui.guides = e.target.checked;
  scheduleRender();
});
$('zoomSelect').addEventListener('change', (e) => {
  ui.zoom = e.target.value;
  scaleFrames();
});

// Persistence

const autosaveState = () => ({
  project: store.get(),
  ui: { template: ui.template, templateByFormat: ui.templateByFormat, panel: ui.panel, filePath: ui.filePath, dirty: ui.dirty },
});

function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    autosaveTimer = null;
    api.autosave(autosaveState()).catch((err) => console.warn('Autosave failed', err));
  }, 1200);
}

window.addEventListener('beforeunload', () => {
  if (autosaveTimer) {
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
    api.autosaveNow(autosaveState());
  }
});

function updateTitle() {
  const name = projectTitle(store.get());
  document.title = `${ui.dirty ? '• ' : ''}${name} – Inlay`;
  const state = document.createElement('span');
  state.className = `state${ui.dirty ? ' dirty' : ''}`;
  state.textContent = ui.dirty ? 'Edited' : ui.filePath ? 'Saved' : 'Autosaved';
  $('projectName').replaceChildren(name, state);
  $('projectName').title = ui.filePath || 'Not saved to a file yet. Inlay keeps an autosave.';
  $('btnUndo').disabled = !store.canUndo();
  $('btnRedo').disabled = !store.canRedo();
}

function updateBarcodeState(state) {
  const box = $('barcodeState');
  const raw = state.meta.barcode.trim();
  if (!raw) {
    box.textContent = '';
    box.className = 'field-state';
  } else if (normalizeBarcode(raw)) {
    box.textContent = 'Valid EAN-13';
    box.className = 'field-state ok';
  } else {
    box.textContent = 'Not a valid EAN-13 / UPC-A';
    box.className = 'field-state bad';
  }
}

store.subscribe((state, meta) => {
  if (meta.origin !== 'replace') ui.dirty = true;
  updateBarcodeState(state);
  updateFormatUi(state);
  updateTemplateUi(state);
  updateTitle();
  scheduleRender();
  scheduleAutosave();
});

function confirmDiscard() {
  return !ui.dirty || window.confirm('Discard the unsaved changes of the current project?');
}

function loadProject(project, filePath) {
  ui.filePath = filePath;
  store.replace(normalizeProject(project));
  ui.dirty = false;
  updateTitle();
  scheduleAutosave();
}

async function saveProject(saveAs = false) {
  try {
    const path = await api.saveProject(store.get(), ui.filePath, saveAs);
    if (!path) return;
    ui.filePath = path;
    ui.dirty = false;
    updateTitle();
    scheduleAutosave();
    toast(`Saved ${path.split(/[\\/]/).pop()}`, 'success');
  } catch (err) {
    toast(`Could not save: ${err.message}`, 'error');
  }
}

async function openProject() {
  if (!confirmDiscard()) return;
  try {
    const res = await api.openProject();
    if (res) {
      loadProject(res.project, res.path);
      toast(`Opened ${res.path.split(/[\\/]/).pop()}`);
    }
  } catch (err) {
    toast(`Could not open the project: ${err.message}`, 'error');
  }
}

function newProject() {
  if (!confirmDiscard()) return;
  loadProject(freshProject(formatOf(store.get())), null);
  showPanel('import');
}

// The first click opens the Print step with the sheet preview, the second one prints.
function printFromToolbar() {
  if (ui.panel !== 'export') {
    showPanel('export');
    return;
  }
  exportPanel.print();
}

function undoRedo(action) {
  const active = document.activeElement;
  const editingText = active && (active.tagName === 'TEXTAREA'
    || (active.tagName === 'INPUT' && !['checkbox', 'range', 'color'].includes(active.type)));
  if (editingText) document.execCommand(action);
  else if (action === 'undo') store.undo();
  else store.redo();
}

// Artwork from files, drag and drop, clipboard

async function useImageFile(file) {
  try {
    await app.applyArtwork(await readFileAsDataUrl(file));
    toast(`Cover art loaded from ${file.name}`, 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

$('artFile').addEventListener('change', () => {
  const file = $('artFile').files[0];
  $('artFile').value = '';
  if (file) useImageFile(file);
});

let dragDepth = 0;
preview.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dragDepth += 1;
  preview.classList.add('dragging');
});
preview.addEventListener('dragover', (e) => e.preventDefault());
preview.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) preview.classList.remove('dragging');
});
preview.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  preview.classList.remove('dragging');
  const file = e.dataTransfer.files[0];
  if (!file) return;
  if (file.type.startsWith('image/')) useImageFile(file);
  else if (/\.(ttf|otf|woff2?)$/i.test(file.name)) stylePanel.addFontFile(file);
  else toast('Drop an image file (JPEG, PNG, WebP) or a font file.', 'error');
});
// Keep the window from navigating to files dropped outside the preview.
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

document.addEventListener('paste', (e) => {
  const active = document.activeElement;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;
  const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'));
  if (file) {
    e.preventDefault();
    useImageFile(file);
  }
});

// Settings

const settingsDialog = $('settingsDialog');

function openSettings() {
  $('setGithubToken').value = '';
  $('setGithubToken').closest('details').open = Boolean(settings.hasGithubToken);
  $('setGithubToken').placeholder = settings.hasGithubToken ? 'A token is stored. Paste a new one to replace it.' : 'Paste your token here';
  $('clearGithubRow').hidden = !settings.hasGithubToken;
  $('setClearGithub').checked = false;
  $('setToken').value = '';
  $('setToken').placeholder = settings.hasDiscogsToken ? 'A token is stored. Paste a new one to replace it.' : 'Paste your token here';
  $('clearTokenRow').hidden = !settings.hasDiscogsToken;
  $('setClearToken').checked = false;
  for (const id of ['setSpotifyId', 'setSpotifySecret']) {
    $(id).value = '';
    $(id).placeholder = settings.hasSpotify ? 'Stored. Paste a new value to replace it.' : '';
  }
  $('clearSpotifyRow').hidden = !settings.hasSpotify;
  $('setClearSpotify').checked = false;
  $('setCountry').value = settings.itunesCountry || '';
  $('setPaper').value = settings.paper || 'A4';
  $('setMaxArt').value = String(settings.maxArtPx || 2400);
  $('setAutoColors').checked = settings.autoColors !== false;
  settingsDialog.returnValue = '';
  settingsDialog.showModal();
  checkUpdate(false);
}

let updateRun = 0;

// The GitHub token sits in a collapsed section; update problems that a token can fix open it.
function showTokenField() {
  $('setGithubToken').closest('details').open = true;
}

async function checkUpdate(force) {
  const run = (updateRun += 1);
  const status = $('updateStatus');
  const button = $('btnCheckUpdate');
  status.className = 'hint';
  status.textContent = 'Checking GitHub for releases…';
  button.disabled = true;
  try {
    const info = await api.checkUpdate(force);
    if (run !== updateRun) return;
    $('aboutVersion').textContent = info.current;
    status.replaceChildren();
    if (info.status === 'behind') {
      status.classList.add('update-behind');
      status.append(`Version ${info.latest} is available. You are running ${info.current}. `);
      const link = document.createElement('a');
      link.href = '#';
      link.dataset.external = info.url;
      link.textContent = 'Open the release page';
      status.append(link);
    } else if (info.status === 'current') {
      status.classList.add('update-current');
      status.textContent = 'You are running the latest release.';
    } else if (info.status === 'none') {
      status.textContent = 'No release has been published on GitHub yet.';
    } else if (info.status === 'needsToken') {
      status.textContent = 'GitHub does not show simonhoellein/inlay without a token. Add one below and save.';
      showTokenField();
    } else if (info.status === 'rateLimited') {
      status.textContent = 'GitHub limits checks without a token to 60 per hour. Try again later, or add a token below.';
      showTokenField();
    } else if (info.status === 'badToken') {
      status.classList.add('update-behind');
      status.textContent = 'GitHub rejected the stored token. It may have expired or been revoked.';
      showTokenField();
    } else if (info.status === 'noAccess') {
      status.classList.add('update-behind');
      status.textContent = 'The stored token cannot read simonhoellein/inlay. Give it the "Contents" read permission for that repository.';
      showTokenField();
    } else {
      status.textContent = `The latest release (${info.latest}) has no comparable version number.`;
    }
  } catch (err) {
    if (run !== updateRun) return;
    api.appVersion().then((v) => { $('aboutVersion').textContent = v; }).catch(() => {});
    status.textContent = `Could not check for updates: ${err.message}`;
  } finally {
    if (run === updateRun) button.disabled = false;
  }
}

$('btnCheckUpdate').addEventListener('click', () => checkUpdate(true));

settingsDialog.addEventListener('close', async () => {
  if (settingsDialog.returnValue !== 'save') return;
  const patch = {
    itunesCountry: ($('setCountry').value.trim() || 'US').slice(0, 2).toUpperCase(),
    paper: $('setPaper').value,
    maxArtPx: Number($('setMaxArt').value),
    autoColors: $('setAutoColors').checked,
  };
  const githubToken = $('setGithubToken').value.trim();
  if (githubToken) patch.githubToken = githubToken;
  else if ($('setClearGithub').checked) patch.githubToken = '';
  const token = $('setToken').value.trim();
  if (token) patch.discogsToken = token;
  else if ($('setClearToken').checked) patch.discogsToken = '';
  const spotifyId = $('setSpotifyId').value.trim();
  const spotifySecret = $('setSpotifySecret').value.trim();
  if (spotifyId && spotifySecret) {
    patch.spotifyClientId = spotifyId;
    patch.spotifyClientSecret = spotifySecret;
  } else if (spotifyId || spotifySecret) {
    toast('Enter both the Spotify Client ID and the Client Secret.', 'error');
  } else if ($('setClearSpotify').checked) {
    patch.spotifyClientId = '';
    patch.spotifyClientSecret = '';
  }
  try {
    settings = await api.setSettings(patch);
    importPanel.updateTokenNotice();
    toast('Settings saved', 'success');
  } catch (err) {
    toast(`Could not save settings: ${err.message}`, 'error');
  }
});

// Text panel helpers

function insertIntoProduction(symbol) {
  const area = document.querySelector('[data-bind="meta.production"]');
  const start = area.selectionStart ?? area.value.length;
  const end = area.selectionEnd ?? start;
  area.setRangeText(`${symbol} `, start, end, 'end');
  area.dispatchEvent(new Event('input'));
  area.focus();
}
$('btnInsertSymbols').addEventListener('click', () => insertIntoProduction('℗'));
$('btnInsertCopy').addEventListener('click', () => insertIntoProduction('©'));

// Buttons and menu

const actions = {
  'find-discogs': () => {
    showPanel('import');
    importPanel.findOnDiscogs();
  },
  'load-art': () => $('artFile').click(),
  'paste-tracks': () => tracksPanel.openPasteDialog(),
  'go-import': () => {
    showPanel('import');
    $('searchQuery').focus();
  },
  'go-text': () => {
    showPanel('text');
    document.querySelector('[data-bind="meta.artist"]').focus();
  },
  export: () => exportPanel.exportPdf(),
  print: () => exportPanel.print(),
};

document.addEventListener('click', (e) => {
  const actionBtn = e.target.closest('[data-action]');
  if (actionBtn && actions[actionBtn.dataset.action]) {
    actions[actionBtn.dataset.action]();
    return;
  }
  if (e.target.closest('[data-open-settings]')) {
    openSettings();
    return;
  }
  const closer = e.target.closest('[data-close-dialog]');
  if (closer) {
    closer.closest('dialog')?.close('cancel');
    return;
  }
  const link = e.target.closest('[data-external]');
  if (link) {
    e.preventDefault();
    api.openExternal(link.dataset.external).catch((err) => toast(err.message, 'error'));
  }
});

$('btnNew').addEventListener('click', newProject);
$('btnOpen').addEventListener('click', openProject);
$('btnSave').addEventListener('click', () => saveProject(false));
$('btnPrint').addEventListener('click', printFromToolbar);
$('btnSettings').addEventListener('click', openSettings);
$('btnUndo').addEventListener('click', () => store.undo());
$('btnRedo').addEventListener('click', () => store.redo());

const panelOrder = [...$('sideTabs').querySelectorAll('button[data-panel]')].map((b) => b.dataset.panel);

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    undoRedo('redo');
  }
  // Ctrl+1 … Ctrl+7 open the editing steps in the order of the side rail.
  const step = /^Digit([1-9])$/.exec(e.code);
  if (step && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && panelOrder[step[1] - 1]) {
    e.preventDefault();
    const name = panelOrder[step[1] - 1];
    const changed = name !== ui.panel;
    showPanel(name);
    // Keep focus on the selected step, so the arrow keys continue from there. Typing in a
    // field of the step that is already open stays undisturbed.
    if (changed || $('sideTabs').contains(document.activeElement)) $(`tab-${name}`).focus();
  }
});

api.onMenu((action) => {
  if (action === 'new') newProject();
  else if (action === 'open') openProject();
  else if (action === 'save') saveProject(false);
  else if (action === 'saveAs') saveProject(true);
  else if (action === 'export') exportPanel.exportPdf();
  else if (action === 'print') printFromToolbar();
  else if (action === 'undo' || action === 'redo') undoRedo(action);
});

// Start

if (kindFormat(ui.template) !== formatOf(store.get())) ui.template = ui.templateByFormat[formatOf(store.get())];
showTemplate(ui.template);
updateFormatUi();
showPanel(ui.panel === 'stickers' ? 'layout' : ui.panel);
updateBarcodeState(store.get());
updateTitle();
scheduleRender();
document.fonts.ready.then(scheduleRender);
