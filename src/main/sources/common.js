import { autoSplitSides, sidesFromPositions } from '../../shared/tracks.js';

// Discogs disambiguates artists as "Name (2)" and marks name variations with "*".
export function cleanName(name) {
  return String(name || '').replace(/\s*\(\d+\)$/, '').replace(/\*$/, '').trim();
}

// rows: [{ title, duration, position?, heading? }] -> project tracks with tape sides.
// Side letters in positions (A1, B2...) win; otherwise the sides get balanced by time.
export function withSides(rows) {
  const songs = rows.filter((r) => !r.heading);
  const sides = sidesFromPositions(songs.map((s) => s.position));
  let tracks = rows.map((r) => ({
    title: r.title,
    duration: r.duration || '',
    side: 'A',
    ...(r.heading ? { heading: true } : {}),
  }));
  if (!sides) return autoSplitSides(tracks);
  let k = 0;
  tracks = tracks.map((t) => (t.heading ? t : { ...t, side: sides[k++] }));
  for (let i = tracks.length - 1; i >= 0; i -= 1) {
    if (tracks[i].heading) {
      const next = tracks.slice(i + 1).find((t) => !t.heading);
      tracks[i].side = next ? next.side : (tracks[i - 1]?.side || 'A');
    }
  }
  return tracks;
}

export function splitArtistAlbum(query) {
  const parts = String(query || '').split(/\s+[-–]\s+/);
  if (parts.length < 2) return null;
  return { artist: parts[0].trim(), album: parts.slice(1).join(' - ').trim() };
}
