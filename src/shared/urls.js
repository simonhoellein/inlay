// Recognises release URLs pasted into the search box.

const MBID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

export function parseSourceUrl(input) {
  const text = String(input || '').trim();
  if (!text) return null;

  let m = /discogs\.com\/(?:[^?#]*\/)?(release|master)\/(\d+)/i.exec(text);
  if (m) return { source: 'discogs', type: m[1].toLowerCase(), id: m[2] };
  m = /^\[?([rm])(\d+)\]?$/i.exec(text);
  if (m) return { source: 'discogs', type: m[1].toLowerCase() === 'm' ? 'master' : 'release', id: m[2] };

  m = /(?:music|itunes)\.apple\.com\/[^?#]*\/album\/(?:[^/?#]*\/)?(?:id)?(\d+)/i.exec(text);
  if (m) return { source: 'itunes', type: 'album', id: m[1] };

  m = new RegExp(`musicbrainz\\.org/(release|release-group)/(${MBID})`, 'i').exec(text);
  if (m) return { source: 'musicbrainz', type: m[1].toLowerCase(), id: m[2].toLowerCase() };

  m = /open\.spotify\.com\/(?:intl-[a-z-]+\/)?album\/([0-9A-Za-z]{10,40})/i.exec(text) || /^spotify:album:([0-9A-Za-z]{10,40})$/i.exec(text);
  if (m) return { source: 'spotify', type: 'album', id: m[1] };

  return null;
}
