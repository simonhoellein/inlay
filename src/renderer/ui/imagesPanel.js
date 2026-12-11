import { loadImage, paletteFromImage, readFileAsDataUrl } from '../lib/images.js';
import { createProject } from '../../shared/model.js';
import { formatKinds } from '../../shared/templates.js';

const INSERT_INCHES = 120 / 25.4;

export function initImagesPanel(app) {
  const { api, store } = app;
  const artThumb = document.getElementById('artThumb');
  const artInfo = document.getElementById('artInfo');
  const logoThumb = document.getElementById('logoThumb');
  const logoFile = document.getElementById('logoFile');
  const discogsLogoBtn = document.getElementById('btnDiscogsLogo');

  function thumb(box, src, empty) {
    if (!src) {
      box.replaceChildren(document.createTextNode(empty));
      return;
    }
    const img = document.createElement('img');
    img.src = src;
    img.alt = '';
    box.replaceChildren(img);
  }

  let lastArt;
  let lastLogo;
  async function sync(state) {
    discogsLogoBtn.disabled = !state.source.discogsLabelId;
    discogsLogoBtn.title = state.source.discogsLabelId ? '' : 'Import a release from Discogs first';
    if (state.images.logo !== lastLogo) {
      lastLogo = state.images.logo;
      thumb(logoThumb, lastLogo, 'No logo');
    }
    if (state.images.art !== lastArt) {
      lastArt = state.images.art;
      thumb(artThumb, lastArt, 'No cover art');
      artInfo.textContent = '';
      if (lastArt) {
        const current = lastArt;
        const img = await loadImage(current).catch(() => null);
        if (img && current === lastArt) {
          const dpi = Math.round(Math.min(img.naturalWidth, img.naturalHeight) / INSERT_INCHES);
          artInfo.textContent = `${img.naturalWidth} × ${img.naturalHeight} px, about ${dpi} dpi on a CD insert${dpi < 200 ? ' (low for print)' : ''}`;
        }
      }
    }
  }

  document.getElementById('btnRemoveArt').addEventListener('click', () => store.update((d) => {
    d.images.art = null;
    d.palette = [];
  }));

  document.getElementById('btnResetArt').addEventListener('click', () => store.update((d) => {
    const kind = app.template;
    d.layout[kind].art = { ...createProject().layout[kind].art };
  }));

  document.getElementById('btnArtToAll').addEventListener('click', () => {
    const kind = app.template;
    store.update((d) => {
      for (const other of formatKinds(d)) {
        if (other !== kind) d.layout[other].art = { ...d.layout[kind].art };
      }
    });
    app.toast(`These artwork settings now apply to every ${app.format === 'tape' ? 'tape' : 'CD'} cover`);
  });

  document.getElementById('btnExtractColors').addEventListener('click', async () => {
    const { art } = store.get().images;
    if (!art) {
      app.toast('Load cover art first', 'error');
      return;
    }
    const palette = await paletteFromImage(art);
    store.update((d) => {
      d.palette = palette;
    });
    app.toast('Colors extracted. Pick a scheme in the Style tab.');
  });

  document.getElementById('btnLoadLogo').addEventListener('click', () => logoFile.click());
  logoFile.addEventListener('change', async () => {
    const file = logoFile.files[0];
    logoFile.value = '';
    if (!file) return;
    try {
      const data = await readFileAsDataUrl(file);
      await loadImage(data);
      store.update((d) => {
        d.images.logo = data;
      });
    } catch (err) {
      app.toast(err.message, 'error');
    }
  });

  discogsLogoBtn.addEventListener('click', async () => {
    const labelId = store.get().source.discogsLabelId;
    if (!labelId) return;
    discogsLogoBtn.disabled = true;
    try {
      const data = await api.labelLogo(labelId);
      // Discogs label images are usually scans with a background, so tinting would fill a box.
      store.update((d) => {
        d.images.logo = data;
        d.images.logoTint = false;
      });
      app.toast('Label logo loaded from Discogs', 'success');
    } catch (err) {
      app.toast(err.message, 'error');
    } finally {
      discogsLogoBtn.disabled = false;
    }
  });

  document.getElementById('btnRemoveLogo').addEventListener('click', () => store.update((d) => {
    d.images.logo = null;
  }));

  store.subscribe(sync);
  sync(store.get());
}
