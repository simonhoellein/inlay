// Font picker: a button that shows the current font in its own face. Scrolling over it
// steps through the fonts one at a time; clicking opens a searchable list with previews.

import { BUNDLED_FONTS, FONT_CATEGORIES, cssFontStack } from '../../shared/fonts.js';
import { getPath, setPath } from '../lib/store.js';

// Wheel distance (px) for one step. A mouse notch is 100 to 120 px; touchpads send small
// deltas that add up, so one swipe does not race through the whole list.
const WHEEL_STEP = 60;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export function initFontPickers(app) {
  const { store } = app;
  let groups = [];
  let flat = [];
  let extrasKey = null;

  function buildGroups({ custom = [], system = [] }) {
    const key = JSON.stringify([custom, system.length]);
    if (key === extrasKey) return;
    extrasKey = key;
    groups = FONT_CATEGORIES.map(([id, label]) => ({
      label,
      fonts: BUNDLED_FONTS.filter((f) => f.category === id).map((f) => f.family),
    }));
    if (custom.length) groups.push({ label: 'Loaded font files', fonts: custom });
    if (system.length) groups.push({ label: 'System fonts', fonts: system });
    flat = [...new Set(groups.flatMap((g) => g.fonts))];
  }

  const pickers = [...document.querySelectorAll('.font-picker')].map((root) => {
    const path = root.dataset.fontPath;
    const button = el('button', 'font-button');
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'listbox');
    button.title = 'Click for the list, or scroll to try the fonts one by one';
    const name = el('span', 'font-name');
    const pos = el('span', 'font-pos');
    button.append(name, pos, el('span', 'font-caret', '⇅'));
    root.append(button);

    const current = () => getPath(store.get(), path);
    const set = (family, key) => store.update((d) => setPath(d, path, family), { key, origin: 'font' });

    function step(dir) {
      const index = flat.indexOf(current());
      const next = flat[Math.min(flat.length - 1, Math.max(0, index + dir))];
      if (next && next !== current()) set(next, `font-scroll:${path}`);
    }

    let wheel = 0;
    let wheelTimer = null;
    button.addEventListener('wheel', (e) => {
      if (popup.owner) return;
      e.preventDefault();
      wheel += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => {
        wheel = 0;
      }, 250);
      if (Math.abs(wheel) >= WHEEL_STEP) {
        step(Math.sign(wheel));
        wheel = 0;
      }
    }, { passive: false });

    button.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        step(e.key === 'ArrowDown' ? 1 : -1);
      }
    });
    button.addEventListener('click', () => (popup.owner === picker ? closePopup() : openPopup(picker)));

    const picker = {
      path,
      button,
      current,
      set,
      sync() {
        const family = current();
        name.textContent = family;
        name.style.fontFamily = cssFontStack(family);
        const index = flat.indexOf(family);
        pos.textContent = index >= 0 ? `${index + 1}/${flat.length}` : '';
      },
    };
    return picker;
  });

  // One shared popup for both pickers.
  const popup = { owner: null, node: el('div', 'font-pop'), active: -1, rows: [] };
  popup.node.hidden = true;
  popup.node.setAttribute('role', 'listbox');
  const search = el('input', 'font-search');
  search.type = 'search';
  search.placeholder = 'Search fonts';
  const list = el('div', 'font-list');
  popup.node.append(search, list);
  document.body.append(popup.node);

  function renderList() {
    const q = search.value.trim().toLowerCase();
    const value = popup.owner.current();
    const nodes = [];
    popup.rows = [];
    for (const group of groups) {
      const fonts = group.fonts.filter((f) => !q || f.toLowerCase().includes(q));
      if (!fonts.length) continue;
      nodes.push(el('div', 'font-group', group.label));
      for (const family of fonts) {
        const row = el('button', `font-option${family === value ? ' current' : ''}`, family);
        row.type = 'button';
        row.setAttribute('role', 'option');
        row.dataset.family = family;
        row.style.fontFamily = cssFontStack(family);
        popup.rows.push(row);
        nodes.push(row);
      }
    }
    if (!nodes.length) nodes.push(el('div', 'font-empty', 'No font matches'));
    list.replaceChildren(...nodes);
    setActive(popup.rows.findIndex((r) => r.dataset.family === value));
  }

  function setActive(index) {
    popup.rows[popup.active]?.classList.remove('active');
    popup.active = index;
    const row = popup.rows[index];
    if (row) {
      row.classList.add('active');
      row.scrollIntoView({ block: 'nearest' });
    }
  }

  function openPopup(picker) {
    popup.owner = picker;
    search.value = '';
    const rect = picker.button.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom - 12;
    const above = rect.top - 12;
    const height = Math.min(440, Math.max(below, above));
    Object.assign(popup.node.style, {
      left: `${rect.left}px`,
      width: `${Math.max(rect.width, 280)}px`,
      maxHeight: `${height}px`,
      top: below >= Math.min(300, above) ? `${rect.bottom + 4}px` : `${Math.max(8, rect.top - height - 4)}px`,
    });
    popup.node.hidden = false;
    picker.button.classList.add('open');
    renderList();
    search.focus();
  }

  function closePopup(focusButton = false) {
    if (!popup.owner) return;
    const { button } = popup.owner;
    button.classList.remove('open');
    const hadFocus = popup.node.contains(document.activeElement);
    popup.node.hidden = true;
    popup.owner = null;
    if (focusButton) button.focus();
    else if (hadFocus) document.activeElement.blur();
  }

  function choose(family) {
    popup.owner.set(family);
    closePopup(true);
  }

  search.addEventListener('input', renderList);
  list.addEventListener('click', (e) => {
    const row = e.target.closest('.font-option');
    if (row) choose(row.dataset.family);
  });
  popup.node.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closePopup(true);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const dir = e.key === 'ArrowDown' ? 1 : -1;
      setActive(Math.min(popup.rows.length - 1, Math.max(0, popup.active + dir)));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const row = popup.rows[popup.active] || popup.rows[0];
      if (row) choose(row.dataset.family);
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (popup.owner && !popup.node.contains(e.target) && !popup.owner.button.contains(e.target)) closePopup();
  });
  window.addEventListener('resize', () => closePopup());
  // The pickers live in the Style step, so leaving it dismisses an open popup.
  app.on('panel', () => closePopup());
  document.getElementById('panels').addEventListener('scroll', () => closePopup(), true);

  return {
    update(state, extras) {
      buildGroups(extras);
      for (const p of pickers) p.sync(state);
      if (popup.owner) renderList();
    },
  };
}
