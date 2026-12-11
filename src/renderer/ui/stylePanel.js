import { buildSchemes } from '../../shared/colors.js';
import { BUNDLED_FONTS } from '../../shared/fonts.js';
import { readFileAsDataUrl } from '../lib/images.js';

const MAIN_COLORS = [
  ['bg', 'Background'],
  ['text', 'Text'],
  ['accent', 'Accent'],
  ['bg2', 'Gradient end'],
];
const SPINE_COLORS = [
  ['spineBg', 'Spine background'],
  ['spineText', 'Spine text'],
];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

// "BrandonGrotesque-BoldItalic.otf" -> "BrandonGrotesque"
export function familyFromFileName(name) {
  return name
    .replace(/\.(ttf|otf|woff2?)$/i, '')
    .replace(/[-_ ]?(regular|bold|italic|light|medium|black|semibold|thin|book|heavy|variable|vf)+$/gi, '')
    .replace(/[_]+/g, ' ')
    .trim() || 'Custom Font';
}

export function initStylePanel(app) {
  const { api, store } = app;
  const paletteView = document.getElementById('paletteView');
  const schemeList = document.getElementById('schemeList');
  const paletteHint = document.getElementById('paletteHint');
  const fontSelects = [...document.querySelectorAll('.font-select')];
  const fontFile = document.getElementById('fontFile');
  let systemFonts = [];

  const rows = new Map();
  function buildRows(container, list) {
    for (const [key, label] of list) {
      const row = el('div', 'color-row');
      const input = el('input');
      input.type = 'color';
      input.addEventListener('input', () => store.update((d) => {
        d.colors[key] = input.value;
      }, { key: `colors.${key}` }));
      const chips = el('div', 'chips');
      chips.addEventListener('click', (e) => {
        const chip = e.target.closest('button[data-color]');
        if (chip) store.update((d) => {
          d.colors[key] = chip.dataset.color;
        });
      });
      row.append(el('span', '', label), input, chips);
      container.append(row);
      rows.set(key, { row, input, chips });
    }
  }
  buildRows(document.getElementById('colorRows'), MAIN_COLORS);
  buildRows(document.getElementById('spineColorRows'), SPINE_COLORS);

  let paletteKey = null;
  function renderPalette(state) {
    const key = JSON.stringify(state.palette);
    if (key === paletteKey) return;
    paletteKey = key;
    const colors = [...state.palette.map((p) => p.hex), '#ffffff', '#000000'];
    for (const { chips } of rows.values()) {
      chips.replaceChildren(...colors.map((c) => {
        const b = el('button');
        b.type = 'button';
        b.dataset.color = c;
        b.title = c;
        b.style.background = c;
        return b;
      }));
    }
    paletteView.replaceChildren(...state.palette.map((p) => {
      const s = el('span');
      s.style.background = p.hex;
      s.title = `${p.hex} (${Math.round(p.share * 100)} %)`;
      return s;
    }));
    const schemes = buildSchemes(state.palette);
    paletteHint.hidden = schemes.length > 0;
    schemeList.replaceChildren(...schemes.map((scheme) => {
      const b = el('button', 'scheme');
      b.type = 'button';
      b.title = `Apply the "${scheme.name}" scheme`;
      const swatch = el('div', 'swatch', 'Aa');
      swatch.style.background = scheme.colors.bg;
      swatch.style.color = scheme.colors.text;
      const stripe = el('i');
      stripe.style.background = scheme.colors.spineMatch ? scheme.colors.accent : scheme.colors.spineBg;
      swatch.append(stripe);
      b.append(swatch, el('span', 'name', scheme.name));
      b.addEventListener('click', () => store.update((d) => {
        Object.assign(d.colors, scheme.colors);
      }));
      return b;
    }));
  }

  function syncColors(state) {
    for (const [key, { input }] of rows) {
      if (input.value !== state.colors[key]) input.value = state.colors[key];
    }
    rows.get('bg2').row.hidden = state.background.mode !== 'gradient';
  }

  let fontKey = null;
  function renderFontOptions(state) {
    const custom = state.customFonts.map((f) => f.family);
    const key = JSON.stringify([custom, systemFonts.length]);
    if (key === fontKey) return;
    fontKey = key;
    for (const select of fontSelects) {
      const groups = [];
      const bundled = el('optgroup');
      bundled.label = 'Included fonts';
      bundled.append(...BUNDLED_FONTS.map((f) => new Option(f.family, f.family)));
      groups.push(bundled);
      if (custom.length) {
        const g = el('optgroup');
        g.label = 'Loaded font files';
        g.append(...custom.map((f) => new Option(f, f)));
        groups.push(g);
      }
      if (systemFonts.length) {
        const g = el('optgroup');
        g.label = 'System fonts';
        g.append(...systemFonts.map((f) => new Option(f, f)));
        groups.push(g);
      }
      select.replaceChildren(...groups);
    }
    app.syncBindings?.(store.get());
  }

  document.getElementById('btnLoadFont').addEventListener('click', () => fontFile.click());
  fontFile.addEventListener('change', async () => {
    const file = fontFile.files[0];
    fontFile.value = '';
    if (file) await addFontFile(file);
  });

  async function addFontFile(file) {
    try {
      const data = await readFileAsDataUrl(file);
      const family = familyFromFileName(file.name);
      const face = new FontFace(family, `url(${data})`);
      await face.load();
      document.fonts.add(face);
      store.update((d) => {
        d.customFonts = d.customFonts.filter((f) => f.family !== family);
        d.customFonts.push({ family, data });
        d.fonts.title.family = family;
      });
      app.toast(`Loaded "${family}" and set it as the title font`, 'success');
    } catch {
      app.toast(`${file.name} is not a font file the app can read`, 'error');
    }
  }

  document.getElementById('btnSystemFonts').addEventListener('click', async (e) => {
    e.target.disabled = true;
    try {
      systemFonts = await api.systemFonts();
      renderFontOptions(store.get());
      app.toast(`${systemFonts.length} system fonts added to the font lists`);
    } catch (err) {
      app.toast(`Could not list system fonts: ${err.message}`, 'error');
      e.target.disabled = false;
    }
  });

  const sync = (state) => {
    renderFontOptions(state);
    renderPalette(state);
    syncColors(state);
  };
  store.subscribe(sync);
  sync(store.get());

  return { addFontFile };
}
