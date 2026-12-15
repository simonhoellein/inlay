import { getJson } from '../http.js';
import { msToDuration } from '../../shared/tracks.js';
import { withSides } from './common.js';

const API = 'https://itunes.apple.com';

// Apple serves any size up to the original when the size segment is changed.
export function itunesArtwork(url, size = 2400) {
  if (!url) return null;
  return url.replace(/\/\d+x\d+(bb)?(-\d+)?\.(jpg|png|webp)$/i, `/${size}x${size}bb.jpg`);
}

// "℗ 2008 The Null Corporation" -> "The Null Corporation"
export function labelFromCopyright(copyright) {
  return String(copyright || '')
    .replace(/^(?:\s*(?:℗|©|\([pc]\))\s*)+/iu, '')
    .replace(/^\d{4}\s*/, '')
    .replace(/,?\s*(under exclusive licen[cs]e.*)$/i, '')
    .trim();
}

export function mapItunesSearch(json) {
  return (json.results || [])
    .filter((r) => r.wrapperType === 'collection')
    .map((r) => ({
      source: 'itunes',
      type: 'album',
      id: String(r.collectionId),
      artist: r.artistName || '',
      title: r.collectionName || '',
      year: (r.releaseDate || '').slice(0, 4),
      country: r.country || '',
      format: `${r.collectionType || 'Album'} · ${r.trackCount || '?'} tracks`,
      label: labelFromCopyright(r.copyright),
      catno: '',
      thumb: r.artworkUrl100 || '',
    }));
}

export function mapItunesLookup(json) {
  const results = json.results || [];
  const album = results.find((r) => r.wrapperType === 'collection');
  if (!album) return null;
  const songs = results
    .filter((r) => r.wrapperType === 'track')
    .sort((a, b) => (a.discNumber - b.discNumber) || (a.trackNumber - b.trackNumber));
  const multiDisc = new Set(songs.map((s) => s.discNumber)).size > 1;
  const compilation = /^various artists$/i.test(album.artistName || '');
  const rows = [];
  let disc = null;
  for (const s of songs) {
    if (multiDisc && s.discNumber !== disc) {
      disc = s.discNumber;
      rows.push({ title: `Disc ${disc}`, heading: true });
    }
    const title = compilation ? `${s.artistName} – ${s.trackName}` : s.trackName;
    rows.push({ title, duration: msToDuration(s.trackTimeMillis) });
  }
  return {
    source: 'itunes',
    id: String(album.collectionId),
    url: album.collectionViewUrl || '',
    artist: album.artistName || '',
    album: album.collectionName || '',
    year: (album.releaseDate || '').slice(0, 4),
    country: album.country || '',
    format: 'Digital',
    label: labelFromCopyright(album.copyright),
    labelId: null,
    catno: '',
    barcode: '',
    tracks: withSides(rows),
    production: album.copyright || '',
    coverUrl: itunesArtwork(album.artworkUrl100),
    thumb: album.artworkUrl100 || '',
  };
}

export async function searchItunes(query, country = 'US') {
  const params = new URLSearchParams({ term: query, media: 'music', entity: 'album', limit: '40', country });
  return mapItunesSearch(await getJson(`${API}/search?${params}`));
}

export async function lookupItunes(id, country = 'US') {
  const countries = [...new Set([country, 'US'])];
  for (const c of countries) {
    const params = new URLSearchParams({ id, entity: 'song', limit: '200', country: c });
    const release = mapItunesLookup(await getJson(`${API}/lookup?${params}`));
    if (release) return release;
  }
  throw new Error('Album not found in the iTunes store');
}
