// Looks up the newest GitHub release and compares it with the installed version.
// The repository is public, so a token is optional. A stored one is sent along and raises
// GitHub's limit from 60 to 5000 requests per hour.

import { getJson, HttpError } from './http.js';
import { compareVersions } from '../shared/version.js';

export const RELEASES_REPO = 'simonhoellein/inlay';
const API = `https://api.github.com/repos/${RELEASES_REPO}`;
const RELEASES_PAGE = `https://github.com/${RELEASES_REPO}/releases`;

// The cache keeps anonymous checks well below GitHub's limit of 60 requests per hour.
const CACHE_MS = 30 * 60 * 1000;
let cache = null;

export function resetUpdateCache() {
  cache = null;
}

// Pure part, kept apart from the network call so it can be tested.
export function describeRelease(current, release) {
  const base = { current, releasesUrl: RELEASES_PAGE };
  if (!release) return { ...base, status: 'none', latest: null, url: RELEASES_PAGE };
  const latest = String(release.tag_name || '').replace(/^v/, '');
  const order = compareVersions(current, latest);
  const url = /^https:\/\/github\.com\//.test(release.html_url || '') ? release.html_url : RELEASES_PAGE;
  const status = order === null ? 'unknown' : order < 0 ? 'behind' : 'current';
  return { ...base, status, latest, url, name: release.name || '', publishedAt: release.published_at || null };
}

function failure(current, status) {
  return { current, releasesUrl: RELEASES_PAGE, status, latest: null, url: RELEASES_PAGE };
}

async function fetchLatest(current, token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  // GitHub signals an exhausted rate limit with 403 or 429.
  const limited = (err) => err instanceof HttpError && (err.status === 403 || err.status === 429);
  try {
    return describeRelease(current, await getJson(`${API}/releases/latest`, { headers, timeout: 10000 }));
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    if (err.status === 401 && token) return failure(current, 'badToken');
    if (limited(err)) return failure(current, 'rateLimited');
    if (err.status !== 404) throw err;
  }
  // GitHub answers 404 both for "no release yet" and "cannot see the repository".
  try {
    await getJson(API, { headers, timeout: 10000 });
    return describeRelease(current, null);
  } catch (err) {
    if (limited(err)) return failure(current, 'rateLimited');
    if (err instanceof HttpError && (err.status === 404 || err.status === 401)) return failure(current, token ? 'noAccess' : 'needsToken');
    throw err;
  }
}

export async function checkForUpdate(current, token, { force = false } = {}) {
  if (!force && cache && cache.current === current && Date.now() - cache.time < CACHE_MS) return cache.result;
  const result = await fetchLatest(current, token);
  cache = { current, time: Date.now(), result };
  return result;
}
