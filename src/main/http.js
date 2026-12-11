// Small fetch wrapper for the main process: user agent, per-host rate limits,
// timeouts and image downloads as data URLs.

export const USER_AGENT = 'CoverGenerator/0.1.0 ( local desktop app )';

const MIN_INTERVAL_MS = {
  'musicbrainz.org': 1100,
  'api.discogs.com': 1100,
  'itunes.apple.com': 350,
  'api.spotify.com': 150,
};

const nextSlot = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitTurn(host) {
  const interval = MIN_INTERVAL_MS[host];
  if (!interval) return;
  const now = Date.now();
  const slot = Math.max(now, nextSlot.get(host) || 0);
  nextSlot.set(host, slot + interval);
  if (slot > now) await sleep(slot - now);
}

export class HttpError extends Error {
  constructor(status, message, url) {
    super(message);
    this.status = status;
    this.url = url;
  }
}

export function assertHttps(url) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:') throw new Error(`Refusing to load a non-https URL: ${parsed.origin}`);
  return parsed;
}

const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 6;

// Follows redirects by hand so every hop is checked for https and credentials
// never travel to another origin.
async function fetchHttps(url, headers, timeout, { method = 'GET', body } = {}) {
  let current = assertHttps(url);
  let sendHeaders = { 'User-Agent': USER_AGENT, ...headers };
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await waitTurn(current.host);
    const res = await fetch(current, {
      method,
      body,
      headers: sendHeaders,
      signal: AbortSignal.timeout(timeout),
      redirect: 'manual',
    });
    if (!REDIRECTS.has(res.status)) return res;
    const location = res.headers.get('location');
    if (!location) return res;
    const next = assertHttps(new URL(location, current));
    if (next.origin !== current.origin) {
      const { Authorization, authorization, ...rest } = sendHeaders;
      sendHeaders = rest;
    }
    current = next;
  }
  throw new Error('Too many redirects');
}

async function request(url, { headers = {}, timeout = 20000, retries = 1, method, body } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    const res = await fetchHttps(url, headers, timeout, { method, body });
    if ((res.status === 429 || res.status === 503) && attempt < retries) {
      const wait = Number(res.headers.get('retry-after')) || 2;
      await sleep(Math.min(wait, 10) * 1000);
      continue;
    }
    if (!res.ok) {
      let detail = '';
      try {
        const json = await res.json();
        // Discogs: { message }, Spotify API: { error: { message } }, OAuth: { error, error_description }
        detail = json.message || json.error?.message || json.error_description || (typeof json.error === 'string' ? json.error : '');
      } catch {
        // Body is not JSON; the status code is enough.
      }
      throw new HttpError(res.status, detail || `HTTP ${res.status}`, url);
    }
    return res;
  }
}

export async function getJson(url, options) {
  const res = await request(url, options);
  return res.json();
}

export async function postForm(url, fields, { headers = {} } = {}) {
  const res = await request(url, {
    method: 'POST',
    body: new URLSearchParams(fields).toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
    retries: 0,
  });
  return res.json();
}

function sniffImageType(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  if (buf.slice(0, 3).toString('ascii') === 'GIF') return 'image/gif';
  return null;
}

export async function getImageDataUrl(url, { headers = {}, maxBytes = 40 * 1024 * 1024 } = {}) {
  const res = await request(url, { headers, timeout: 45000 });
  const length = Number(res.headers.get('content-length'));
  if (length && length > maxBytes) throw new Error('Image is too large');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new Error('Image is too large');
  const declared = (res.headers.get('content-type') || '').split(';')[0].trim();
  const mime = declared.startsWith('image/') ? declared : sniffImageType(buf);
  if (!mime) throw new Error('The URL did not return an image');
  return `data:${mime};base64,${buf.toString('base64')}`;
}
