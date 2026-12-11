import { getJson, HttpError } from '../http.js';
import { normalizeBarcode } from '../../shared/barcode.js';
import { cleanName, splitArtistAlbum, withSides } from './common.js';

const API = 'https://api.discogs.com';

export const TOKEN_HELP = 'Discogs needs a personal access token. Create one at discogs.com/settings/developers and paste it in Settings.';

function headers(token) {
  if (!token) {
    const err = new Error(TOKEN_HELP);
    err.code = 'DISCOGS_TOKEN';
    throw err;
  }
  return { Authorization: `Discogs token=${token}` };
}

export function joinArtists(artists = []) {
  return artists
    .map((a, i) => {
      const name = cleanName(a.anv || a.name);
      const join = (a.join || '').trim();
      if (!join || i === artists.length - 1) return name;
      return join === ',' ? `${name}, ` : `${name} ${join} `;
    })
    .join('')
    .trim();
}

export function mapDiscogsSearch(json) {
  return (json.results || []).map((r) => {
    const [artist, ...rest] = String(r.title || '').split(' - ');
    const formats = [...new Set(r.format || [])];
    return {
      source: 'discogs',
      type: r.type || 'release',
      id: String(r.id),
      artist: rest.length ? cleanName(artist) : '',
      title: rest.length ? rest.join(' - ') : r.title,
      year: r.year ? String(r.year) : '',
      country: r.country || '',
      format: formats.join(', '),
      label: cleanName(r.label?.[0]),
      catno: r.catno && r.catno.toLowerCase() !== 'none' ? r.catno : '',
      thumb: r.thumb || r.cover_image || '',
    };
  });
}

const ROLE_LINES = [
  ['producer', 'Produced by'],
  ['co-producer', 'Co-produced by'],
  ['executive-producer', 'Executive producer:'],
  ['recorded by', 'Recorded by'],
  ['engineer', 'Engineered by'],
  ['mixed by', 'Mixed by'],
  ['mastered by', 'Mastered by'],
  ['written-by', 'Written by'],
  ['lyrics by', 'Lyrics by'],
  ['music by', 'Music by'],
  ['arranged by', 'Arranged by'],
  ['artwork', 'Artwork by'],
  ['design', 'Design by'],
  ['photography by', 'Photography by'],
  ['management', 'Management:'],
  ['a&r', 'A&R:'],
];

const COMPANY_LINES = {
  'phonographic copyright (p)': (names, year) => `℗ ${year ? `${year} ` : ''}${names}`,
  'copyright (c)': (names, year) => `© ${year ? `${year} ` : ''}${names}`,
  'recorded at': (names) => `Recorded at ${names}`,
  'mixed at': (names) => `Mixed at ${names}`,
  'mastered at': (names) => `Mastered at ${names}`,
  'produced for': (names) => `Produced for ${names}`,
  'licensed from': (names) => `Licensed from ${names}`,
  'licensed to': (names) => `Licensed to ${names}`,
  'marketed by': (names) => `Marketed by ${names}`,
  'distributed by': (names) => `Distributed by ${names}`,
  'manufactured by': (names) => `Manufactured by ${names}`,
  'published by': (names) => `Published by ${names}`,
};

// "Producer, Mixed By [Assistant]" -> [{ base: 'producer', qualified: false }, ...]
// Commas inside brackets do not split.
function splitRoles(role) {
  const out = [];
  let depth = 0;
  let current = '';
  for (const ch of String(role || '')) {
    if (ch === '[') depth += 1;
    if (ch === ']') depth -= 1;
    if (ch === ',' && depth === 0) {
      out.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current);
  return out
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => ({ base: r.replace(/\s*\[.*\]$/, '').trim().toLowerCase(), qualified: /\[.*\]/.test(r) }));
}

// Builds printable production notes from release + track credits and companies.
export function buildDiscogsProduction(release) {
  const year = release.year ? String(release.year) : '';
  const byRole = new Map();
  const credits = [
    ...(release.extraartists || []),
    ...(release.tracklist || []).flatMap((t) => [
      ...(t.extraartists || []),
      ...(t.sub_tracks || []).flatMap((s) => s.extraartists || []),
    ]),
  ];
  for (const credit of credits) {
    const name = cleanName(credit.anv || credit.name);
    if (!name) continue;
    for (const { base, qualified } of splitRoles(credit.role)) {
      if (qualified) continue;
      if (!byRole.has(base)) byRole.set(base, []);
      const list = byRole.get(base);
      if (!list.includes(name)) list.push(name);
    }
  }
  const lines = [];
  for (const [role, prefix] of ROLE_LINES) {
    const names = byRole.get(role);
    if (names?.length) lines.push(`${prefix} ${names.join(', ')}`);
  }

  const byCompanyType = new Map();
  for (const c of release.companies || []) {
    const type = String(c.entity_type_name || '').toLowerCase();
    if (!COMPANY_LINES[type]) continue;
    if (!byCompanyType.has(type)) byCompanyType.set(type, []);
    const list = byCompanyType.get(type);
    const name = cleanName(c.name);
    if (!list.includes(name)) list.push(name);
  }
  const companyLines = [];
  for (const [type, format] of Object.entries(COMPANY_LINES)) {
    const names = byCompanyType.get(type);
    if (names?.length) companyLines.push(format(names.join(' / '), year));
  }
  if (lines.length && companyLines.length) lines.push('');
  lines.push(...companyLines);
  return lines.join('\n');
}

function pickBarcode(identifiers = []) {
  const candidates = identifiers.filter((i) => /barcode/i.test(i.type || ''));
  for (const c of candidates) {
    const code = normalizeBarcode(c.value);
    if (code) return code;
  }
  return '';
}

export function mapDiscogsRelease(r) {
  const artist = joinArtists(r.artists);
  const rows = [];
  for (const t of r.tracklist || []) {
    const type = t.type_ || 'track';
    if (type === 'heading') {
      if (t.title) rows.push({ title: t.title, heading: true });
      continue;
    }
    let title = t.title || '';
    const trackArtist = t.artists?.length ? joinArtists(t.artists) : '';
    if (trackArtist && trackArtist !== artist) title = `${trackArtist} – ${title}`;
    rows.push({ title, duration: t.duration || '', position: t.position || '' });
  }
  const label = r.labels?.[0];
  const primary = (r.images || []).find((i) => i.type === 'primary') || r.images?.[0];
  const format = r.formats?.[0];
  return {
    source: 'discogs',
    id: String(r.id),
    url: r.uri || `https://www.discogs.com/release/${r.id}`,
    artist,
    album: r.title || '',
    year: r.year ? String(r.year) : '',
    country: r.country || '',
    format: format ? [format.name, ...(format.descriptions || [])].join(', ') : '',
    label: cleanName(label?.name),
    labelId: label?.id ? String(label.id) : null,
    catno: label?.catno && label.catno.toLowerCase() !== 'none' ? label.catno : '',
    barcode: pickBarcode(r.identifiers),
    tracks: withSides(rows),
    production: buildDiscogsProduction(r),
    coverUrl: primary?.uri || null,
    thumb: primary?.uri150 || r.thumb || '',
  };
}

// Discogs answers 401 for missing, wrong or revoked tokens.
async function discogsGet(url, token) {
  try {
    return await getJson(url, { headers: headers(token) });
  } catch (err) {
    if (err instanceof HttpError && err.status === 401) {
      const wrapped = new Error('Discogs rejected the token. Check it in Settings.');
      wrapped.code = 'DISCOGS_TOKEN';
      throw wrapped;
    }
    throw err;
  }
}

export async function searchDiscogs(query, token) {
  const params = new URLSearchParams({ type: 'release', per_page: '40' });
  const split = splitArtistAlbum(query);
  if (split) {
    params.set('artist', split.artist);
    params.set('release_title', split.album);
  } else {
    params.set('q', query);
  }
  return mapDiscogsSearch(await discogsGet(`${API}/database/search?${params}`, token));
}

export async function lookupDiscogs(id, type, token) {
  let releaseId = id;
  if (type === 'master') {
    const master = await discogsGet(`${API}/masters/${encodeURIComponent(id)}`, token);
    releaseId = master.main_release;
  }
  return mapDiscogsRelease(await discogsGet(`${API}/releases/${encodeURIComponent(releaseId)}`, token));
}

export async function discogsLabelImage(labelId, token) {
  const json = await discogsGet(`${API}/labels/${encodeURIComponent(labelId)}`, token);
  const image = (json.images || []).find((i) => i.type === 'primary') || json.images?.[0];
  return image?.uri || null;
}
