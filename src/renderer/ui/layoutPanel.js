// Layout tab: settings of the cover shown in the preview, its own image and moved items.

import { createProject, coverImage } from '../../shared/model.js';
import { formatKinds } from '../../shared/templates.js';
import { readFileAsDataUrl } from '../lib/images.js';

const SPINE_STYLES = [
  ['classic', 'Artist • Album, catalog no. at the end'],
  ['centered', 'Centered'],
  ['split', 'Artist and album at opposite ends'],
  ['stacked', 'Artist above album'],
  ['album', 'Album title only'],
];

const SECTIONS_KEY = 'cover-generator.sections';

export function initLayoutPanel(app) {
  const { store } = app;
  const $ = (id) => document.getElementById(id);
  const file = $('coverImageFile');

  for (const select of document.querySelectorAll('.spine-style-select')) {
    select.append(...SPINE_STYLES.map(([value, label]) => new Option(label, value)));
  }

  // Sections remember whether they were open.
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(SECTIONS_KEY)) || {};
  } catch {
    saved = {};
  }
  for (const section of document.querySelectorAll('details[data-section]')) {
    const name = section.dataset.section;
    if (name in saved) section.open = Boolean(saved[name]);
    section.addEventListener('toggle', () => {
      saved[name] = section.open;
      localStorage.setItem(SECTIONS_KEY, JSON.stringify(saved));
    });
  }

  let shownImage;
  function sync(state = store.get()) {
    const kind = app.template;
    const opts = state.layout[kind];
    const own = Boolean(opts.image);
    const src = coverImage(state, kind);
    if (src !== shownImage) {
      shownImage = src;
      const thumb = $('coverImageThumb');
      if (src) {
        const img = document.createElement('img');
        img.src = src;
        img.alt = '';
        thumb.replaceChildren(img);
      } else {
        thumb.replaceChildren(document.createTextNode('No image'));
      }
    }
    $('coverImageSource').textContent = own ? 'Own image for this cover' : src ? 'Album cover' : 'No image yet';
    $('btnCoverImageReset').hidden = !own;

    const trayWithoutArt = kind === 'tray' && !opts.showArt && opts.style !== 'art-left';
    $('trayArtHint').hidden = !trayWithoutArt;
    $('artControls').hidden = trayWithoutArt || !src;

    const moved = Object.keys(opts.items).length;
    $('movedSummary').textContent = moved
      ? `${moved} item${moved === 1 ? '' : 's'} moved, resized or turned on this cover.`
      : 'Nothing moved yet. Click an item in the preview to move, resize or turn it.';
    $('btnResetPositions').disabled = !moved;
  }

  $('btnCoverImage').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const chosen = file.files[0];
    file.value = '';
    if (!chosen) return;
    const kind = app.template;
    try {
      const data = await app.prepareImage(await readFileAsDataUrl(chosen));
      store.update((d) => {
        d.layout[kind].image = data;
        Object.assign(d.layout[kind].art, { zoom: 1, x: 0, y: 0, rotate: 0 });
      });
      app.toast(`${chosen.name} is now the image of this cover`, 'success');
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  $('btnCoverImageReset').addEventListener('click', () => {
    const kind = app.template;
    store.update((d) => {
      d.layout[kind].image = null;
    });
  });

  $('btnResetArt').addEventListener('click', () => {
    const kind = app.template;
    store.update((d) => {
      const defaults = createProject().layout[kind].art;
      Object.assign(d.layout[kind].art, { x: defaults.x, y: defaults.y, zoom: defaults.zoom, rotate: defaults.rotate });
    });
  });

  $('btnArtToAll').addEventListener('click', () => {
    const kind = app.template;
    store.update((d) => {
      for (const other of formatKinds(d)) {
        if (other !== kind) d.layout[other].art = { ...d.layout[kind].art };
      }
    });
    app.toast(`Every ${app.format === 'tape' ? 'tape' : 'CD'} cover now uses these artwork settings`);
  });

  $('btnResetPositions').addEventListener('click', () => {
    const kind = app.template;
    store.update((d) => {
      d.layout[kind].items = {};
    });
    app.toast('Everything on this cover is back in its place');
  });

  store.subscribe((state) => sync(state));
  app.on('template', () => sync());
  sync();
}
