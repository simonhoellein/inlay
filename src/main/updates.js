// Looks up the newest GitHub release and compares it with the installed version.
// The repository is private, so every request needs a token that can read it.

import { getJson, HttpError } from './http.js';
import { compareVersions } from '../shared/version.js';

export const RELEASES_REPO = 'simonhoellein/cover-generator';
const API = `https://api.github.com/repos/${RELEASES_REPO}`;
const RELEASES_PAGE = `https://github.com/${RELEASES_REPO}/releases`;

// GitHub allows 5000 authenticated calls per hour; the cache only avoids needless requests.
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
    Authorization: `Bearer ${token}`,
  };
  try {
    return describeRelease(current, await getJson(`${API}/releases/latest`, { headers, timeout: 10000 }));
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    if (err.status === 401) return failure(current, 'badToken');
    if (err.status !== 404) throw err;
  }
  // GitHub answers 404 both for "no release yet" and "token cannot see the repository".
  try {
    await getJson(API, { headers, timeout: 10000 });
    return describeRelease(current, null);
  } catch (err) {
    if (err instanceof HttpError && (err.status === 404 || err.status === 401)) return failure(current, 'noAccess');
    throw err;
  }
}

export async function checkForUpdate(current, token, { force = false } = {}) {
  if (!token) return failure(current, 'needsToken');
  if (!force && cache && cache.current === current && Date.now() - cache.time < CACHE_MS) return cache.result;
  const result = await fetchLatest(current, token);
  cache = { current, time: Date.now(), result };
  return result;
}
