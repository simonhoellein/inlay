// Tracklist helpers shared by the renderer, the main process and the tests.
// A track is { title, duration, side: 'A' | 'B', heading?: boolean }.

const DURATION_RE = /^(?:(\d+):)?(\d{1,3}):(\d{2})$/;

export function parseDuration(value) {
  if (value == null) return null;
  const text = String(value).trim();
  if (!text) return null;
  const m = DURATION_RE.exec(text);
  if (!m) return null;
  const [, h, min, sec] = m;
  if (Number(sec) > 59) return null;
  return Number(h || 0) * 3600 + Number(min) * 60 + Number(sec);
}

export function formatDuration(seconds) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function msToDuration(ms) {
  if (ms == null || ms === '' || !Number.isFinite(Number(ms))) return '';
  return formatDuration(Math.floor(Number(ms) / 1000));
}

export function normalizeDuration(value) {
  const secs = parseDuration(value);
  return secs == null ? '' : formatDuration(secs);
}

export function playable(tracks) {
  return tracks.filter((t) => !t.heading);
}

// Sums known durations; `complete` is false when at least one track has none.
export function totalDuration(tracks) {
  let seconds = 0;
  let complete = true;
  let count = 0;
  for (const t of playable(tracks)) {
    count += 1;
    const d = parseDuration(t.duration);
    if (d == null) complete = false;
    else seconds += d;
  }
  return { seconds, complete: complete && count > 0, count };
}

export function sideTotals(tracks) {
  return {
    A: totalDuration(tracks.filter((t) => t.side !== 'B')),
    B: totalDuration(tracks.filter((t) => t.side === 'B')),
  };
}

// Splits the tracks into two contiguous sides with the smallest time difference.
// Falls back to splitting by track count when durations are missing.
export function autoSplitSides(tracks) {
  const songs = tracks.map((t, i) => ({ t, i })).filter(({ t }) => !t.heading);
  const n = songs.length;
  if (n < 2) return tracks.map((t) => ({ ...t, side: 'A' }));
  const durations = songs.map(({ t }) => parseDuration(t.duration));
  let splitAt = Math.ceil(n / 2);
  if (durations.every((d) => d != null)) {
    const total = durations.reduce((a, b) => a + b, 0);
    let prefix = 0;
    let best = Infinity;
    for (let k = 1; k < n; k += 1) {
      prefix += durations[k - 1];
      const diff = Math.abs(total - 2 * prefix);
      if (diff < best) {
        best = diff;
        splitAt = k;
      }
    }
  }
  const firstB = songs[splitAt].i;
  // A heading directly before the first B track moves to side B with it.
  let boundary = firstB;
  while (boundary > 0 && tracks[boundary - 1].heading) boundary -= 1;
  return tracks.map((t, i) => ({ ...t, side: i >= boundary ? 'B' : 'A' }));
}

// Maps release positions like A1/B2 (or C/D on double albums) to tape sides.
// Returns null when positions carry no usable side letters.
export function sidesFromPositions(positions) {
  const letters = positions.map((p) => {
    const m = /^([A-Z])(?=\d|$|[.\-\s])/.exec(String(p || '').trim());
    return m ? m[1] : null;
  });
  if (!letters.length || letters.some((l) => l == null)) return null;
  const distinct = [...new Set(letters)];
  if (distinct.length < 2) return null;
  const half = Math.ceil(distinct.length / 2);
  const sideOf = new Map(distinct.map((l, idx) => [l, idx < half ? 'A' : 'B']));
  return letters.map((l) => sideOf.get(l));
}

const SIDE_MARKER_RE = /^(?:side|seite)\s*([ab12])\s*:?$/i;
const SEPARATOR_RE = /^[-=_*]{3,}$/;
const TRAILING_DURATION_RE = /\s*[([]?(\d{1,2}:\d{2}(?::\d{2})?)[)\]]?\s*$/;
const LEADING_NUMBER_RE = /^(?:\d{1,3}[.)]\s*|\d{1,3}\s+[-–]\s+|([A-D])\d{1,2}[.)]?\s+)/;

// Parses pasted tracklists such as "1. Title (3:29)", "A1 Title 3:29" or "Title\t3:29".
// Lines like "Side B" or "---" switch to side B, lines starting with "#" become headings.
// Position letters (A1, C2...) map to tape sides the same way as imported releases.
export function parseTrackLines(text) {
  const tracks = [];
  const letters = [];
  let side = 'A';
  for (const raw of String(text || '').split(/\r?\n/)) {
    let line = raw.trim();
    if (!line) continue;
    const marker = SIDE_MARKER_RE.exec(line);
    if (marker) {
      side = /[b2]/i.test(marker[1]) ? 'B' : 'A';
      continue;
    }
    if (SEPARATOR_RE.test(line)) {
      side = 'B';
      continue;
    }
    if (line.startsWith('#')) {
      const title = line.replace(/^#+\s*/, '');
      if (title) {
        tracks.push({ title, duration: '', side, heading: true });
        letters.push(null);
      }
      continue;
    }
    let letter = null;
    const lead = LEADING_NUMBER_RE.exec(line);
    if (lead) {
      letter = lead[1] || null;
      line = line.slice(lead[0].length);
    }
    let duration = '';
    const dur = TRAILING_DURATION_RE.exec(line);
    if (dur && dur.index > 0) {
      duration = normalizeDuration(dur[1]);
      line = line.slice(0, dur.index);
    }
    line = line.replace(/\s*[-–|]\s*$/, '').trim();
    if (line) {
      tracks.push({ title: line, duration, side });
      letters.push(letter);
    }
  }

  const distinct = [...new Set(letters.filter(Boolean))];
  if (distinct.length) {
    const half = Math.ceil(distinct.length / 2);
    const sideOf = (l) => (distinct.length > 1 ? (distinct.indexOf(l) < half ? 'A' : 'B') : l === 'A' || l === 'C' ? 'A' : 'B');
    tracks.forEach((t, i) => {
      if (letters[i]) t.side = sideOf(letters[i]);
    });
  }
  return tracks;
}

export function tracksToText(tracks) {
  let side = 'A';
  const lines = [];
  for (const t of tracks) {
    const trackSide = t.side === 'B' ? 'B' : 'A';
    if (trackSide !== side) {
      lines.push(`Side ${trackSide}`);
      side = trackSide;
    }
    if (t.heading) lines.push(`# ${t.title}`);
    else lines.push(t.duration ? `${t.title} (${t.duration})` : t.title);
  }
  return lines.join('\n');
}

const TAPE_LENGTHS = [46, 54, 60, 64, 70, 74, 80, 90, 100, 110, 120];

// Smallest common cassette length whose sides fit the longer of the two sides.
export function recommendTape(tracks) {
  const { A, B } = sideTotals(tracks);
  if (!A.complete && !B.complete) return null;
  const longest = Math.max(A.seconds, B.seconds) / 60;
  const fit = TAPE_LENGTHS.find((len) => len / 2 >= longest);
  return fit ? `C${fit}` : null;
}

// Number labels for the tracks; headings get null and restart the count.
// With perSide the count also restarts when the side changes.
export function trackLabels(tracks, { style = 'num', perSide = false } = {}) {
  let n = 0;
  let lastSide = null;
  return tracks.map((t) => {
    if (perSide && t.side !== lastSide) {
      n = 0;
      lastSide = t.side;
    }
    if (t.heading) {
      n = 0;
      return null;
    }
    n += 1;
    switch (style) {
      case 'none':
        return '';
      case 'pad':
        return String(n).padStart(2, '0');
      case 'side':
        return `${t.side || 'A'}${n}`;
      default:
        return `${n}.`;
    }
  });
}
