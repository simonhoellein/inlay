import { parseSourceUrl } from '../../shared/urls.js';

const SOURCE_LABELS = { discogs: 'Discogs', itunes: 'Apple Music', spotify: 'Spotify', musicbrainz: 'MusicBrainz' };

const NOTICES = {
  discogs: 'Discogs needs a personal access token.',
  spotify: 'Spotify search needs a Client ID and Client Secret. A pasted Spotify album link still brings in the title and cover art.',
};

const OPTION_LABELS = {
  cover: 'Cover art',
  tracks: 'Tracklist',
  meta: 'Artist, album and year',
  production: 'Production info and credits',
  label: 'Label, catalog no. and barcode',
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function thumbnail(src, className = '') {
  if (!src) return el('div', `noimg ${className}`);
  const img = el('img', className);
  img.src = src;
  img.alt = '';
  img.loading = 'lazy';
  img.addEventListener('error', () => img.replaceWith(el('div', `noimg ${className}`)));
  return img;
}

export function initImportPanel(app) {
  const { api, store } = app;
  const form = document.getElementById('searchForm');
  const query = document.getElementById('searchQuery');
  const picker = document.getElementById('sourcePicker');
  const resultsBox = document.getElementById('searchResults');
  const status = document.getElementById('searchStatus');
  const detailBox = document.getElementById('releaseDetail');
  const tokenNotice = document.getElementById('tokenNotice');
  const tokenNoticeText = document.getElementById('tokenNoticeText');

  let source = localStorage.getItem('cg.source') || 'discogs';
  // 'all' imports everything; 'production' preselects only credits and label data.
  let mode = 'all';
  let searchToken = 0;
  let applyToken = 0;

  const missingCredentials = (src) => (src === 'discogs' && !app.settings.hasDiscogsToken)
    || (src === 'spotify' && !app.settings.hasSpotify);

  function showNotice(src) {
    tokenNoticeText.textContent = NOTICES[src];
    tokenNotice.hidden = false;
  }

  function updateTokenNotice() {
    if (missingCredentials(source)) showNotice(source);
    else tokenNotice.hidden = true;
  }

  function selectSource(next) {
    source = next;
    localStorage.setItem('cg.source', next);
    for (const b of picker.querySelectorAll('button')) b.classList.toggle('active', b.dataset.source === next);
    updateTokenNotice();
  }

  function showError(err) {
    if (err.code === 'DISCOGS_TOKEN') showNotice('discogs');
    if (err.code === 'SPOTIFY_CREDENTIALS') showNotice('spotify');
    app.toast(err.message, 'error');
  }

  function renderResults(list) {
    resultsBox.replaceChildren();
    for (const r of list) {
      const btn = el('button', 'result');
      btn.type = 'button';
      const text = el('div');
      text.append(el('strong', '', r.title));
      if (r.artist) text.append(el('div', '', r.artist));
      const facts = [r.year, r.country, r.format].filter(Boolean).join(' · ');
      if (facts) text.append(el('div', 'muted', facts));
      const label = [r.label, r.catno].filter(Boolean).join(' – ');
      if (label) text.append(el('div', 'muted', label));
      btn.append(thumbnail(r.thumb), text);
      btn.addEventListener('click', () => openRelease(r.source, r.id, r.type));
      resultsBox.append(btn);
    }
  }

  async function search() {
    const q = query.value.trim();
    if (!q) return;
    const direct = parseSourceUrl(q);
    if (direct) {
      selectSource(direct.source);
      openRelease(direct.source, direct.id, direct.type);
      return;
    }
    if (missingCredentials(source)) {
      showNotice(source);
      return;
    }
    const token = ++searchToken;
    status.textContent = `Searching ${SOURCE_LABELS[source]}…`;
    resultsBox.replaceChildren();
    detailBox.hidden = true;
    try {
      const list = await api.search(source, q);
      if (token !== searchToken) return;
      renderResults(list);
      status.textContent = list.length
        ? `${list.length} result${list.length === 1 ? '' : 's'} from ${SOURCE_LABELS[source]}`
        : 'Nothing found. Try "Artist - Album" or fewer words.';
    } catch (err) {
      if (token !== searchToken) return;
      status.textContent = '';
      showError(err);
    }
  }

  async function openRelease(src, id, type) {
    const token = ++searchToken;
    detailBox.hidden = false;
    detailBox.replaceChildren(el('div', 'muted', `Loading from ${SOURCE_LABELS[src]}…`));
    detailBox.scrollIntoView({ block: 'nearest' });
    try {
      const release = await api.lookup(src, id, type);
      if (token !== searchToken) return;
      renderDetail(release);
    } catch (err) {
      if (token !== searchToken) return;
      detailBox.hidden = true;
      showError(err);
    }
  }

  function renderDetail(release) {
    const available = {
      cover: Boolean(release.coverUrl),
      tracks: release.tracks.length > 0,
      meta: Boolean(release.artist || release.album),
      production: Boolean(release.production),
      label: Boolean(release.label || release.catno || release.barcode),
    };
    const preselect = mode === 'production' ? new Set(['production', 'label']) : new Set(Object.keys(available));

    const head = el('div', 'release-head');
    const info = el('div');
    info.append(el('strong', '', release.album || 'Untitled'));
    info.append(el('div', '', release.artist));
    info.append(el('div', 'muted', [release.year, release.country, release.format].filter(Boolean).join(' · ')));
    const label = [release.label, release.catno].filter(Boolean).join(' – ');
    if (label) info.append(el('div', 'muted', label));
    if (release.barcode) info.append(el('div', 'muted', `Barcode ${release.barcode}`));
    head.append(thumbnail(release.thumb || release.coverUrl), info);

    const options = el('div', 'apply-options');
    const checks = {};
    for (const [key, text] of Object.entries(OPTION_LABELS)) {
      const row = el('label', 'check');
      const box = el('input');
      box.type = 'checkbox';
      box.disabled = !available[key];
      box.checked = available[key] && preselect.has(key);
      const suffix = key === 'tracks' && available.tracks
        ? ` (${release.tracks.filter((t) => !t.heading).length})`
        : '';
      row.append(box, document.createTextNode(` ${text}${suffix}`));
      checks[key] = box;
      options.append(row);
    }

    const parts = [head, options];
    if (release.production) {
      const details = el('details');
      details.append(el('summary', '', 'Show production info'), el('pre', '', release.production));
      parts.push(details);
    } else if (release.source !== 'discogs') {
      parts.push(el('p', 'hint', `${SOURCE_LABELS[release.source]} has no detailed credits. Discogs does.`));
    }
    if (release.limited) {
      parts.push(el('p', 'hint', 'Only the title and cover art are available without Spotify credentials. Add a Client ID and Secret in Settings to import the artist and tracklist.'));
    }

    const buttons = el('div', 'btn-row');
    const applyBtn = el('button', 'primary', 'Apply to project');
    applyBtn.type = 'button';
    applyBtn.addEventListener('click', async () => {
      applyBtn.disabled = true;
      const chosen = Object.fromEntries(Object.entries(checks).map(([k, box]) => [k, box.checked]));
      await apply(release, chosen);
      applyBtn.disabled = false;
    });
    buttons.append(applyBtn);
    if (release.discogsId && release.source !== 'discogs') {
      const linked = el('button', '', 'Credits from linked Discogs release');
      linked.type = 'button';
      linked.addEventListener('click', () => {
        mode = 'production';
        selectSource('discogs');
        if (!app.settings.hasDiscogsToken) {
          showNotice('discogs');
          return;
        }
        openRelease('discogs', release.discogsId, 'release');
      });
      buttons.append(linked);
    }
    const close = el('button', '', 'Close');
    close.type = 'button';
    close.addEventListener('click', () => {
      detailBox.hidden = true;
    });
    buttons.append(close);
    parts.push(buttons);
    detailBox.replaceChildren(...parts);
  }

  async function apply(release, chosen) {
    const token = ++applyToken;
    store.update((d) => {
      if (chosen.meta) {
        d.meta.artist = release.artist || d.meta.artist;
        d.meta.album = release.album || d.meta.album;
        d.meta.year = release.year || d.meta.year;
      }
      if (chosen.label) {
        if (release.label) d.meta.label = release.label;
        if (release.catno) d.meta.catno = release.catno;
        if (release.barcode) d.meta.barcode = release.barcode;
      }
      if (chosen.tracks) d.tracks = release.tracks;
      if (chosen.production) d.meta.production = release.production;
      if (release.source === 'discogs') {
        d.source.discogsId = release.id;
        d.source.discogsLabelId = release.labelId || d.source.discogsLabelId;
      } else if (release.source === 'itunes') {
        d.source.itunesId = release.id;
      } else if (release.source === 'musicbrainz') {
        d.source.mbid = release.id;
      }
    }, { origin: 'import' });

    if (chosen.cover) {
      try {
        app.toast('Downloading cover art…');
        let dataUrl;
        try {
          dataUrl = await api.fetchImage(release.coverUrl);
        } catch (err) {
          if (!release.coverFallbackUrl) throw err;
          dataUrl = await api.fetchImage(release.coverFallbackUrl);
        }
        // A newer import started while this download was running; its data wins.
        if (token !== applyToken) return;
        await app.applyArtwork(dataUrl);
      } catch (err) {
        if (token !== applyToken) return;
        app.toast(`Cover art: ${err.message}`, 'error');
      }
    }
    mode = 'all';
    const next = chosen.cover && store.get().palette.length
      ? { label: 'Choose colors', run: () => app.showPanel('style') }
      : { label: 'Check the text', run: () => app.showPanel('text') };
    app.toast(`Imported "${release.album}" from ${SOURCE_LABELS[release.source]}`, 'success', next);
  }

  picker.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-source]');
    if (btn) selectSource(btn.dataset.source);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    mode = 'all';
    search();
  });

  selectSource(source);

  return {
    updateTokenNotice,
    // Searches Discogs for the current artist/album and preselects only credits.
    findOnDiscogs() {
      const { artist, album } = store.get().meta;
      selectSource('discogs');
      query.value = [artist, album].filter(Boolean).join(' - ');
      mode = 'production';
      if (query.value) search();
      else query.focus();
    },
  };
}
