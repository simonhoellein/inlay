import { app, safeStorage } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';

const DEFAULTS = {
  itunesCountry: 'US',
  paper: 'A4',
  autoColors: true,
  maxArtPx: 2400,
  // Direct printing: last printer and a shift that corrects the printer's paper alignment.
  printer: '',
  printOffsetX: 0,
  printOffsetY: 0,
  // Cover sizes measured from the user's own cases, used for new projects.
  sizeDefaults: {},
};

let cache = null;

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

async function readFile() {
  try {
    return JSON.parse(await fs.readFile(settingsFile(), 'utf8'));
  } catch {
    return null;
  }
}

async function load() {
  if (cache) return cache;
  const stored = await readFile();
  const country = (app.getLocaleCountryCode() || 'US').toUpperCase();
  cache = { ...DEFAULTS, itunesCountry: country, ...(stored || {}) };
  return cache;
}

async function persist() {
  await fs.mkdir(path.dirname(settingsFile()), { recursive: true });
  await fs.writeFile(settingsFile(), JSON.stringify(cache, null, 2), { mode: 0o600 });
}

// Credentials stay in the main process; the renderer only learns whether they are set.
// They are encrypted with the system keyring when one is available.
const SECRETS = ['githubToken', 'discogsToken', 'spotifyClientId', 'spotifyClientSecret'];

export async function publicSettings() {
  const s = await load();
  const out = { ...s };
  for (const key of SECRETS) {
    delete out[key];
    delete out[`${key}Enc`];
  }
  return {
    ...out,
    hasGithubToken: Boolean(s.githubToken || s.githubTokenEnc),
    hasDiscogsToken: Boolean(s.discogsToken || s.discogsTokenEnc),
    hasSpotify: Boolean((s.spotifyClientId || s.spotifyClientIdEnc) && (s.spotifyClientSecret || s.spotifyClientSecretEnc)),
  };
}

async function getSecret(key) {
  const s = await load();
  if (s[`${key}Enc`]) {
    try {
      const { result } = await safeStorage.decryptStringAsync(Buffer.from(s[`${key}Enc`], 'base64'));
      return result;
    } catch {
      return '';
    }
  }
  return s[key] || '';
}

export const getGithubToken = () => getSecret('githubToken');
export const getDiscogsToken = () => getSecret('discogsToken');

export async function getSpotifyCredentials() {
  return { clientId: await getSecret('spotifyClientId'), clientSecret: await getSecret('spotifyClientSecret') };
}

// Only known cover types and positive numbers are kept.
function cleanSizes(value) {
  const out = {};
  for (const kind of ['insert', 'tray', 'jcard']) {
    const entry = value?.[kind];
    if (!entry || typeof entry !== 'object') continue;
    const sizes = Object.fromEntries(Object.entries(entry)
      .filter(([k, v]) => /^[a-z]+$/.test(k) && Number.isFinite(Number(v)) && Number(v) > 0)
      .map(([k, v]) => [k, Number(v)]));
    if (Object.keys(sizes).length) out[kind] = sizes;
  }
  return out;
}

export async function updateSettings(patch = {}) {
  const s = await load();
  for (const key of Object.keys(DEFAULTS)) {
    if (key in patch) s[key] = key === 'sizeDefaults' ? cleanSizes(patch[key]) : patch[key];
  }
  for (const key of SECRETS) {
    if (typeof patch[key] !== 'string') continue;
    const value = patch[key].trim();
    delete s[key];
    delete s[`${key}Enc`];
    if (!value) continue;
    if (await safeStorage.isAsyncEncryptionAvailable()) {
      s[`${key}Enc`] = (await safeStorage.encryptStringAsync(value)).toString('base64');
    } else {
      s[key] = value;
    }
  }
  await persist();
  return publicSettings();
}
