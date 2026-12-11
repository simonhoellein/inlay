import { getJson } from '../http.js';
import { msToDuration } from '../../shared/tracks.js';
import { normalizeBarcode } from '../../shared/barcode.js';
import { splitArtistAlbum, withSides } from './common.js';

const API = 'https://musicbrainz.org/ws/2';
const CAA = 'https://coverartarchive.org';

export function artistCredit(credit = []) {
  return credit.map((c) => `${c.name || c.artist?.name || ''}${c.joinphrase || ''}`).join('').trim();
}

const luceneEscape = (s) => s.replace(/(["\\])/g, '\\$1');

export function buildMbQuery(query) {
  const split = splitArtistAlbum(query);
  if (!split) return query;
  return `artist:"${luceneEscape(split.artist)}" AND release:"${luceneEscape(split.album)}"`;
}

export function mapMbSearch(json) {
  return (json.releases || []).map((r) => {
    const media = r.media || [];
    const formats = [...new Set(media.map((m) => m.format).filter(Boolean))];
    const trackCount = media.reduce((n, m) => n + (m['track-count'] || 0), 0);
    const li = r['label-info']?.[0];
    return {
      source: 'musicbrainz',
      type: 'release',
      id: r.id,
      artist: artistCredit(r['artist-credit']),
      title: r.title || '',
      year: (r.date || '').slice(0, 4),
      country: r.country || '',
      format: [formats.join(' + ') || 'Unknown format', trackCount ? `${trackCount} tracks` : ''].filter(Boolean).join(' · '),
      label: li?.label?.name || '',
      catno: li?.['catalog-number'] || '',
      thumb: `${CAA}/release/${r.id}/front-250`,
    };
  });
}

const SIDED_FORMATS = /vinyl|cassette|tape|"|reel/i;

export function mapMbRelease(r) {
  const artist = artistCredit(r['artist-credit']);
  const media = [...(r.media || [])].sort((a, b) => (a.position || 0) - (b.position || 0));
  const rows = [];
  for (const m of media) {
    if (media.length > 1) {
      rows.push({ title: m.title || `${m.format || 'Disc'} ${m.position}`, heading: true });
    }
    const sided = SIDED_FORMATS.test(m.format || '');
    for (const t of m.tracks || []) {
      const trackArtist = artistCredit(t['artist-credit']);
      let title = t.title || t.recording?.title || '';
      if (trackArtist && trackArtist !== artist && /various artists/i.test(artist)) title = `${trackArtist} – ${title}`;
      rows.push({
        title,
        duration: msToDuration(t.length ?? t.recording?.length),
        position: sided ? t.number : '',
      });
    }
  }
  const li = r['label-info']?.[0];
  const discogs = (r.relations || []).find((rel) => rel.type === 'discogs')?.url?.resource || '';
  const discogsMatch = /discogs\.com\/release\/(\d+)/.exec(discogs);
  const caa = r['cover-art-archive'];
  const rg = r['release-group']?.id;
  let coverUrl = null;
  if (caa?.front) coverUrl = `${CAA}/release/${r.id}/front-1200`;
  else if (rg) coverUrl = `${CAA}/release-group/${rg}/front-1200`;
  const year = (r.date || r['release-group']?.['first-release-date'] || '').slice(0, 4);
  const label = li?.label?.name || '';
  return {
    source: 'musicbrainz',
    id: r.id,
    url: `https://musicbrainz.org/release/${r.id}`,
    artist,
    album: r.title || '',
    year,
    country: r.country || '',
    format: [...new Set(media.map((m) => m.format).filter(Boolean))].join(' + '),
    label,
    labelId: null,
    catno: li?.['catalog-number'] || '',
    barcode: normalizeBarcode(r.barcode) || '',
    tracks: withSides(rows),
    production: label ? `${year ? `℗ ${year} ` : ''}${label}` : '',
    coverUrl,
    thumb: `${CAA}/release/${r.id}/front-250`,
    discogsId: discogsMatch ? discogsMatch[1] : null,
  };
}

export async function searchMusicBrainz(query) {
  const params = new URLSearchParams({ query: buildMbQuery(query), fmt: 'json', limit: '40' });
  return mapMbSearch(await getJson(`${API}/release/?${params}`));
}

export async function lookupMusicBrainz(id, type = 'release') {
  let releaseId = id;
  if (type === 'release-group') {
    const group = await getJson(`${API}/release-group/${id}?inc=releases&fmt=json`);
    const releases = group.releases || [];
    const pick = releases.find((rel) => rel.status === 'Official') || releases[0];
    if (!pick) throw new Error('This release group has no releases');
    releaseId = pick.id;
  }
  const inc = 'recordings+artist-credits+labels+release-groups+url-rels';
  return mapMbRelease(await getJson(`${API}/release/${releaseId}?inc=${inc}&fmt=json`));
}
