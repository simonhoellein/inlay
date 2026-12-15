import { getJson, postForm, HttpError } from '../http.js';
import { msToDuration } from '../../shared/tracks.js';
import { normalizeBarcode } from '../../shared/barcode.js';
import { splitArtistAlbum, withSides } from './common.js';
import { labelFromCopyright } from './itunes.js';

const API = 'https://api.spotify.com/v1';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';

export const CREDENTIALS_HELP = 'Spotify needs a Client ID and Client Secret. Create an app at developer.spotify.com/dashboard and paste both in Settings.';

let cached = { key: null, token: null, expires: 0 };

function credentialsError(message = CREDENTIALS_HELP) {
  const err = new Error(message);
  err.code = 'SPOTIFY_CREDENTIALS';
  return err;
}

// Client credentials flow: an app token is enough for the public catalogue.
async function accessToken({ clientId, clientSecret }) {
  if (!clientId || !clientSecret) throw credentialsError();
  const key = `${clientId}:${clientSecret}`;
  if (cached.key === key && Date.now() < cached.expires) return cached.token;
  try {
    const basic = Buffer.from(key).toString('base64');
    const json = await postForm(TOKEN_URL, { grant_type: 'client_credentials' }, { headers: { Authorization: `Basic ${basic}` } });
    cached = { key, token: json.access_token, expires: Date.now() + (Number(json.expires_in) || 3600) * 1000 - 60000 };
    return cached.token;
  } catch (err) {
    if (err instanceof HttpError && (err.status === 400 || err.status === 401)) {
      throw credentialsError('Spotify rejected the Client ID or Client Secret. Check them in Settings.');
    }
    throw err;
  }
}

async function spotifyGet(url, credentials) {
  for (let attempt = 0; ; attempt += 1) {
    const token = await accessToken(credentials);
    try {
      return await getJson(url, { headers: { Authorization: `Bearer ${token}` } });
    } catch (err) {
      if (err instanceof HttpError && err.status === 401 && attempt === 0) {
        cached = { key: null, token: null, expires: 0 };
        continue;
      }
      if (err instanceof HttpError && err.status === 403) {
        throw credentialsError(`Spotify refused the request: ${err.message}. Since February 2026 the owner of a Spotify developer app needs Premium.`);
      }
      throw err;
    }
  }
}

// Spotify serves the original upload (usually 2000 px) under a different size key
// than the documented 640 px image; the 640 px URL is the fallback.
export function spotifyArtwork(images = []) {
  const best = [...images].sort((a, b) => (b.width || 0) - (a.width || 0))[0];
  if (!best?.url) return { coverUrl: null, coverFallbackUrl: null };
  const hires = best.url.replace(/ab67616d0000(b273|1e02|4851)/, 'ab67616d000082c1');
  const standard = best.url.replace(/ab67616d0000(1e02|4851)/, 'ab67616d0000b273');
  return { coverUrl: hires, coverFallbackUrl: hires === standard ? null : standard };
}

export function joinArtists(artists = []) {
  const names = artists.map((a) => a.name).filter(Boolean);
  if (names.length <= 1) return names[0] || '';
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

export function buildSpotifyQuery(query) {
  const split = splitArtistAlbum(query);
  if (!split) return query;
  const clean = (s) => s.replace(/"/g, '');
  return `album:"${clean(split.album)}" artist:"${clean(split.artist)}"`;
}

export function mapSpotifySearch(json) {
  return (json.albums?.items || []).filter(Boolean).map((a) => ({
    source: 'spotify',
    type: 'album',
    id: a.id,
    artist: joinArtists(a.artists),
    title: a.name || '',
    year: (a.release_date || '').slice(0, 4),
    country: '',
    format: [a.album_type ? a.album_type[0].toUpperCase() + a.album_type.slice(1) : 'Album', a.total_tracks ? `${a.total_tracks} tracks` : ''].filter(Boolean).join(' · '),
    label: '',
    catno: '',
    thumb: [...(a.images || [])].sort((x, y) => (x.width || 0) - (y.width || 0))[0]?.url || '',
  }));
}

const COPYRIGHT_SYMBOL = { P: '℗', C: '©' };

// Spotify sends "2008 The Null Corporation" or "(P) 2019 …"; print it with the proper symbol.
function copyrightLine({ text, type }) {
  const value = String(text || '').trim();
  if (!value) return '';
  if (/^(℗|©|\([pc]\))/iu.test(value)) return value.replace(/^\(p\)/i, '℗').replace(/^\(c\)/i, '©');
  return `${COPYRIGHT_SYMBOL[type] || '©'} ${value}`;
}

// album: GET /albums/{id} response; tracks: every track item after paging.
export function mapSpotifyAlbum(album, tracks = album.tracks?.items || []) {
  const artist = joinArtists(album.artists);
  const compilation = album.album_type === 'compilation' || /^various artists$/i.test(artist);
  const sorted = [...tracks].sort((a, b) => (a.disc_number - b.disc_number) || (a.track_number - b.track_number));
  const multiDisc = new Set(sorted.map((t) => t.disc_number)).size > 1;
  const rows = [];
  let disc = null;
  for (const t of sorted) {
    if (multiDisc && t.disc_number !== disc) {
      disc = t.disc_number;
      rows.push({ title: `Disc ${disc}`, heading: true });
    }
    const title = compilation && t.artists?.length ? `${joinArtists(t.artists)} – ${t.name}` : t.name;
    rows.push({ title, duration: msToDuration(t.duration_ms) });
  }
  const copyrights = [...(album.copyrights || [])].sort((a, b) => (a.type === 'P' ? -1 : 1) - (b.type === 'P' ? -1 : 1));
  const phonographic = copyrights.find((c) => c.type === 'P') || copyrights[0];
  return {
    source: 'spotify',
    id: album.id,
    url: album.external_urls?.spotify || `https://open.spotify.com/album/${album.id}`,
    artist,
    album: album.name || '',
    year: (album.release_date || '').slice(0, 4),
    country: '',
    format: 'Digital',
    label: album.label || labelFromCopyright(phonographic?.text),
    labelId: null,
    catno: '',
    barcode: normalizeBarcode(album.external_ids?.upc) || '',
    tracks: withSides(rows),
    production: [...new Set(copyrights.map(copyrightLine).filter(Boolean))].join('\n'),
    ...spotifyArtwork(album.images),
    thumb: [...(album.images || [])].sort((a, b) => (a.width || 0) - (b.width || 0))[0]?.url || '',
  };
}

// Without credentials a Spotify link still gives the album title and the cover via oEmbed.
export function mapSpotifyOembed(id, json) {
  const { coverUrl, coverFallbackUrl } = spotifyArtwork([{ url: json.thumbnail_url, width: json.thumbnail_width }]);
  return {
    source: 'spotify',
    id,
    url: `https://open.spotify.com/album/${id}`,
    artist: '',
    album: json.title || '',
    year: '',
    country: '',
    format: 'Digital',
    label: '',
    labelId: null,
    catno: '',
    barcode: '',
    tracks: [],
    production: '',
    coverUrl,
    coverFallbackUrl,
    thumb: json.thumbnail_url || '',
    limited: true,
  };
}

export async function searchSpotify(query, credentials, market = 'US') {
  const params = new URLSearchParams({ q: buildSpotifyQuery(query), type: 'album', limit: '10', market });
  return mapSpotifySearch(await spotifyGet(`${API}/search?${params}`, credentials));
}

export async function lookupSpotify(id, credentials, market = 'US') {
  if (!/^[0-9A-Za-z]{10,40}$/.test(id)) throw new Error('This is not a Spotify album ID');
  if (!credentials.clientId || !credentials.clientSecret) {
    const url = `https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/album/${id}`)}`;
    return mapSpotifyOembed(id, await getJson(url));
  }
  const album = await spotifyGet(`${API}/albums/${id}?market=${encodeURIComponent(market)}`, credentials);
  const tracks = [...(album.tracks?.items || [])];
  let next = album.tracks?.next;
  for (let page = 0; next && page < 20; page += 1) {
    if (!next.startsWith(`${API}/`)) break;
    const json = await spotifyGet(next, credentials);
    tracks.push(...(json.items || []));
    next = json.next;
  }
  return mapSpotifyAlbum(album, tracks);
}
