import {
  autoSplitSides,
  formatDuration,
  normalizeDuration,
  parseTrackLines,
  recommendTape,
  sideTotals,
  totalDuration,
  tracksToText,
} from '../../shared/tracks.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function toolButton(text, title, onClick) {
  const b = el('button', '', text);
  b.type = 'button';
  b.title = title;
  b.addEventListener('click', onClick);
  return b;
}

// A CD holds up to 80 minutes.
const CD_MAX_SECONDS = 80 * 60;

export function initTracksPanel(app) {
  const { store } = app;
  const table = document.getElementById('trackTable');
  const summary = document.getElementById('trackSummary');
  const dialog = document.getElementById('pasteDialog');
  const pasteText = document.getElementById('pasteText');

  // Text edits come from the table itself, so the table is not rebuilt for them.
  const edit = (mutator, key) => store.update(mutator, { key, origin: 'tracks' });
  const restructure = (mutator) => store.update(mutator, { origin: 'tracks-structure' });

  function row(track, index, number) {
    const r = el('div', `track-row${track.heading ? ' heading' : ''}`);
    r.append(el('span', 'idx', track.heading ? '' : String(number)));

    const side = el('button', `side${track.side === 'B' ? ' b' : ''}`, track.side);
    side.type = 'button';
    side.title = 'Cassette side (click to switch)';
    side.addEventListener('click', () => restructure((d) => {
      d.tracks[index].side = d.tracks[index].side === 'B' ? 'A' : 'B';
    }));
    r.append(side);

    const title = el('input', 'title');
    title.value = track.title;
    title.placeholder = track.heading ? 'Heading (e.g. Disc 2)' : 'Title';
    title.addEventListener('input', () => edit((d) => {
      d.tracks[index].title = title.value;
    }, `tracks.${index}.title`));
    r.append(title);

    if (track.heading) {
      r.append(el('span'));
    } else {
      const dur = el('input', 'dur');
      dur.value = track.duration;
      dur.placeholder = '0:00';
      dur.addEventListener('input', () => edit((d) => {
        d.tracks[index].duration = dur.value.trim();
      }, `tracks.${index}.duration`));
      dur.addEventListener('change', () => {
        const normalized = normalizeDuration(dur.value);
        if (normalized && normalized !== dur.value) {
          dur.value = normalized;
          edit((d) => {
            d.tracks[index].duration = normalized;
          }, `tracks.${index}.duration`);
        }
      });
      r.append(dur);
    }

    const tools = el('div', 'tools');
    tools.append(
      toolButton('↑', 'Move up', () => index > 0 && restructure((d) => {
        [d.tracks[index - 1], d.tracks[index]] = [d.tracks[index], d.tracks[index - 1]];
      })),
      toolButton('↓', 'Move down', () => restructure((d) => {
        if (index < d.tracks.length - 1) [d.tracks[index + 1], d.tracks[index]] = [d.tracks[index], d.tracks[index + 1]];
      })),
      toolButton('✕', 'Remove', () => restructure((d) => {
        d.tracks.splice(index, 1);
      })),
    );
    r.append(tools);
    return r;
  }

  function renderTable(tracks) {
    if (!tracks.length) {
      table.replaceChildren(el('div', 'track-empty', 'No tracks yet. Import a release, add tracks, or paste a list.'));
      return;
    }
    let n = 0;
    table.replaceChildren(...tracks.map((t, i) => row(t, i, t.heading ? 0 : ++n)));
  }

  function renderSummary(tracks) {
    const total = totalDuration(tracks);
    if (!total.count) {
      summary.textContent = '';
      return;
    }
    const parts = [`<b>${total.count}</b> tracks`];
    if (total.seconds) parts.push(`total <b>${formatDuration(total.seconds)}</b>${total.complete ? '' : '+'}`);
    if (app.format === 'tape') {
      const { A, B } = sideTotals(tracks);
      if (B.count) parts.push(`side A <b>${formatDuration(A.seconds)}</b> · side B <b>${formatDuration(B.seconds)}</b>`);
      const tape = recommendTape(tracks);
      if (tape) parts.push(`fits a <b>${tape}</b> tape`);
    } else if (total.seconds > CD_MAX_SECONDS) {
      parts.push('<b>longer than the 80 minutes a CD holds</b>');
    }
    summary.innerHTML = parts.join(' · ');
  }

  function focusLastTitle() {
    const inputs = table.querySelectorAll('input.title');
    inputs[inputs.length - 1]?.focus();
  }

  document.getElementById('btnAddTrack').addEventListener('click', () => {
    restructure((d) => {
      const last = d.tracks[d.tracks.length - 1];
      d.tracks.push({ title: '', duration: '', side: last?.side || 'A' });
    });
    focusLastTitle();
  });

  document.getElementById('btnAddHeading').addEventListener('click', () => {
    restructure((d) => {
      const last = d.tracks[d.tracks.length - 1];
      d.tracks.push({ title: '', duration: '', side: last?.side || 'A', heading: true });
    });
    focusLastTitle();
  });

  document.getElementById('btnSplitSides').addEventListener('click', () => {
    restructure((d) => {
      d.tracks = autoSplitSides(d.tracks);
    });
    app.toast('Sides balanced by running time');
  });

  document.getElementById('btnClearTracks').addEventListener('click', () => {
    if (!store.get().tracks.length) return;
    if (window.confirm('Remove all tracks?')) restructure((d) => {
      d.tracks = [];
    });
  });

  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'apply') return;
    let tracks = parseTrackLines(pasteText.value);
    if (tracks.length && tracks.every((t) => t.side === 'A')) tracks = autoSplitSides(tracks);
    restructure((d) => {
      d.tracks = tracks;
    });
    app.toast(`${tracks.filter((t) => !t.heading).length} tracks read`);
  });

  let rendered = '';
  store.subscribe((state, meta) => {
    renderSummary(state.tracks);
    table.classList.toggle('no-sides', app.format !== 'tape');
    const snapshot = JSON.stringify(state.tracks);
    if (meta.origin !== 'tracks' && snapshot !== rendered) renderTable(state.tracks);
    rendered = snapshot;
  });
  renderTable(store.get().tracks);
  renderSummary(store.get().tracks);
  table.classList.toggle('no-sides', app.format !== 'tape');
  rendered = JSON.stringify(store.get().tracks);

  return {
    openPasteDialog() {
      pasteText.value = tracksToText(store.get().tracks);
      dialog.returnValue = '';
      dialog.showModal();
      pasteText.focus();
    },
  };
}
