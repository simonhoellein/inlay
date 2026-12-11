// Project document: everything needed to render and print the covers.

import { STANDARD_SIZES } from './templates.js';

export const PROJECT_VERSION = 3;

const artSettings = (overrides = {}) => ({ fit: 'cover', zoom: 1, x: 0, y: 0, rotate: 0, opacity: 1, ...overrides });

export function createProject() {
  return {
    version: PROJECT_VERSION,
    // 'cd' (insert, tray card, disc label) or 'tape' (J-card).
    format: 'cd',
    meta: {
      artist: '',
      album: '',
      year: '',
      label: '',
      catno: '',
      barcode: '',
      production: '',
      spineText: '',
    },
    tracks: [],
    images: {
      art: null,
      logo: null,
      logoTint: true,
    },
    palette: [],
    colors: {
      bg: '#1c1c22',
      bg2: '#0b0b0e',
      text: '#f5f5f5',
      accent: '#ffc23d',
      spineMatch: true,
      spineBg: '#1c1c22',
      spineText: '#f5f5f5',
    },
    background: { mode: 'solid', overlay: 0.6 },
    fonts: {
      title: { family: 'Inter', weight: 700, uppercase: true, spacing: 0.04 },
      body: { family: 'Inter', weight: 400 },
    },
    customFonts: [],
    sizes: { title: 20, tracks: 9, info: 6.5, spine: 9 },
    tracklist: { numbering: 'num', durations: 'right', align: 'left', sideTimes: true },
    layout: {
      insert: {
        style: 'booklet', frontTitle: false, backTitle: false, showLogo: true, art: artSettings(),
        size: { ...STANDARD_SIZES.insert },
      },
      tray: {
        header: true, columns: 'auto', showBarcode: true, showLogo: true, showCatno: true,
        showArt: false, art: artSettings({ opacity: 0.25 }), size: { ...STANDARD_SIZES.tray },
      },
      jcard: {
        panels: 4, front: 'square-top', frontTitle: true, flap: 'info', flap2: 'tracks', showLogo: true,
        art: artSettings(), size: { ...STANDARD_SIZES.jcard },
      },
      label: {
        preset: 'herma5115',
        outer: 116,
        hole: 18.5,
        area: 'hub',
        inner: 41,
        title: true,
        infoLine: true,
        tracks: 'circular',
        showLogo: true,
        art: artSettings(),
      },
    },
    export: {
      templates: { insert: true, tray: true, jcard: true, label: true },
      paper: 'A4',
      cropMarks: true,
      foldMarks: true,
      foldGuides: false,
      bleed: 2,
      openAfter: true,
      labelSheet: 'herma5115',
      startSlot: 1,
      cutLines: true,
    },
    source: { discogsId: null, discogsLabelId: null, mbid: null, itunesId: null },
  };
}

const isPlainObject = (v) => v != null && typeof v === 'object' && !Array.isArray(v);

function mergeDefaults(defaults, value) {
  if (!isPlainObject(defaults)) return value === undefined ? defaults : value;
  const out = {};
  const src = isPlainObject(value) ? value : {};
  for (const key of Object.keys(defaults)) {
    const d = defaults[key];
    const v = src[key];
    if (isPlainObject(d)) out[key] = mergeDefaults(d, v);
    else if (v === undefined || (Array.isArray(d) && !Array.isArray(v))) out[key] = d;
    else out[key] = v;
  }
  return out;
}

const num = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

// Version 1 kept one set of artwork settings for every cover and had no CD label.
function migrateV1(input) {
  let out = input;
  const templates = input?.export?.templates;
  if (templates && typeof templates === 'object' && !('label' in templates)) {
    out = { ...out, export: { ...out.export, templates: { ...templates, label: false } } };
  }
  const images = out?.images;
  if (!images || !('artFit' in images || 'artZoom' in images)) return out;
  const art = {
    fit: images.artFit === 'contain' ? 'contain' : 'cover',
    zoom: num(images.artZoom, 1),
    x: num(images.artX, 0),
    y: num(images.artY, 0),
  };
  const layout = { ...(out.layout || {}) };
  for (const kind of ['insert', 'jcard', 'label']) {
    layout[kind] = { ...(layout[kind] || {}), art: { ...art, ...(layout[kind]?.art || {}) } };
  }
  return { ...out, layout };
}

// Projects from before the CD/tape split: a project that only printed the J-card is a tape.
function guessFormat(input) {
  if (input?.format === 'tape' || input?.format === 'cd') return input.format;
  const t = input?.export?.templates;
  if (t && t.jcard && !t.insert && !t.tray && !t.label) return 'tape';
  return 'cd';
}

// Fills in missing fields so older or partial project files keep working.
export function normalizeProject(input) {
  const project = mergeDefaults(createProject(), migrateV1(input));
  project.version = PROJECT_VERSION;
  project.tracks = project.tracks
    .filter((t) => t && typeof t === 'object')
    .map((t) => ({
      title: String(t.title ?? ''),
      duration: String(t.duration ?? ''),
      side: t.side === 'B' ? 'B' : 'A',
      ...(t.heading ? { heading: true } : {}),
    }));
  project.customFonts = project.customFonts.filter((f) => f && f.family && f.data);
  project.format = guessFormat(input);
  return project;
}

export function projectTitle(project) {
  const { artist, album } = project.meta;
  if (artist && album) return `${artist} - ${album}`;
  return artist || album || 'Untitled';
}

export function spineLabel(project) {
  const { spineText, artist, album } = project.meta;
  if (spineText) return spineText;
  return [artist, album].filter(Boolean).join(' • ');
}
