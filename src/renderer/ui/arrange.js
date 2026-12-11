// Direct editing in the cover preview: click an item to select it, drag it to move it,
// and resize or turn it with the item bar or the keyboard. Offsets are stored per cover in
// layout[kind].items; the artwork keeps using its own position, zoom and rotation settings.

import { applyItemTransform, layoutArt } from '../lib/render.js';
import { ITEM_LIMITS } from '../../shared/model.js';

const PX_PER_MM = 96 / 25.4;
const ART_OFFSET = 200;
const ART_ZOOM = [0.3, 4];
const IDENTITY = { x: 0, y: 0, scale: 1, rotate: 0 };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round = (v, digits = 1) => Math.round(v * 10 ** digits) / 10 ** digits;
const normalizeAngle = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;

function isEditable(node) {
  if (!node) return false;
  return node.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName);
}

export function initArrange(app, { stage, isActive }) {
  const { store } = app;
  const $ = (id) => document.getElementById(id);
  const bar = $('itemBar');
  const hint = $('arrangeHint');
  let selected = null;
  let hovered = null;
  let drag = null;

  const kind = () => app.template;
  const sheet = () => stage.querySelector('.preview-frame > .sheet');
  const nodeFor = (id) => sheet()?.querySelector(`[data-item="${CSS.escape(id)}"]`);
  const isArt = (node) => node?.dataset.art === '1';
  const itemOf = (state, id) => ({ ...IDENTITY, ...(state.layout[kind()].items[id] || {}) });

  // The topmost item under the pointer, also when it lies under a text block (the artwork).
  function pick(x, y) {
    const root = sheet();
    if (!root) return null;
    for (const node of document.elementsFromPoint(x, y)) {
      if (!root.contains(node)) continue;
      const item = node.closest('[data-item]');
      if (item && root.contains(item)) return item;
    }
    return null;
  }

  function setHover(node) {
    if (hovered === node) return;
    hovered?.classList.remove('item-hover');
    hovered = node;
    if (node && node.dataset.item !== selected) node.classList.add('item-hover');
  }

  function updateBar(node) {
    const active = isActive();
    bar.hidden = !node || !active;
    hint.hidden = Boolean(node) || !active || !sheet()?.querySelector('[data-item]');
    if (!node || !active) return;
    const state = store.get();
    $('itemName').textContent = node.dataset.itemLabel;
    const t = isArt(node) ? state.layout[kind()].art : itemOf(state, node.dataset.item);
    $('itemScale').textContent = `${Math.round((isArt(node) ? t.zoom : t.scale) * 100)} %`;
    $('itemRotate').textContent = `${Math.round(t.rotate || 0)}°`;
  }

  // A faint copy behind the selected artwork shows the parts its frame hides.
  function showGhost(node) {
    sheet()?.querySelectorAll('.art-ghost').forEach((n) => n.remove());
    if (!isArt(node)) return;
    const ghost = node.cloneNode(true);
    ghost.classList.remove('item-selected', 'item-hover');
    ghost.classList.add('art-ghost');
    delete ghost.dataset.item;
    delete ghost.dataset.art;
    node.before(ghost);
  }

  // Called after every render: the sheet is rebuilt, so the marks are put back.
  function refresh() {
    hovered = null;
    const node = selected ? nodeFor(selected) : null;
    if (selected && !node) selected = null;
    node?.classList.add('item-selected');
    showGhost(node);
    updateBar(node);
  }

  function select(id) {
    sheet()?.querySelectorAll('.item-selected').forEach((n) => n.classList.remove('item-selected'));
    selected = id;
    if (id) nodeFor(id)?.classList.remove('item-hover');
    refresh();
  }

  function writeItem(layout, id, change) {
    const next = { ...IDENTITY, ...(layout.items[id] || {}), ...change };
    next.x = round(clamp(next.x, -ITEM_LIMITS.offset, ITEM_LIMITS.offset));
    next.y = round(clamp(next.y, -ITEM_LIMITS.offset, ITEM_LIMITS.offset));
    next.scale = round(clamp(next.scale, ...ITEM_LIMITS.scale), 2);
    next.rotate = round(normalizeAngle(next.rotate));
    if (!next.x && !next.y && next.scale === 1 && !next.rotate) delete layout.items[id];
    else layout.items[id] = next;
  }

  function writeArt(layout, change) {
    const art = { ...layout.art, ...change };
    layout.art.x = round(clamp(art.x, -ART_OFFSET, ART_OFFSET));
    layout.art.y = round(clamp(art.y, -ART_OFFSET, ART_OFFSET));
    layout.art.zoom = round(clamp(art.zoom, ...ART_ZOOM), 2);
    layout.art.rotate = round(clamp(art.rotate, -180, 180));
  }

  function update(fn, key) {
    const k = kind();
    store.update((d) => fn(d.layout[k]), { origin: 'arrange', key });
  }

  // Moves by dx/dy mm. The artwork offset is a share of its box, so mm are converted.
  function moveBy(node, dx, dy, key) {
    const id = node.dataset.item;
    if (isArt(node)) {
      const w = node.offsetWidth / PX_PER_MM || 1;
      const h = node.offsetHeight / PX_PER_MM || 1;
      update((layout) => writeArt(layout, { x: layout.art.x + (dx / w) * 100, y: layout.art.y + (dy / h) * 100 }), key);
    } else {
      update((layout) => {
        const t = itemOf({ layout: { [kind()]: layout } }, id);
        writeItem(layout, id, { x: t.x + dx, y: t.y + dy });
      }, key);
    }
  }

  function act(action, fine = false) {
    const node = selected && nodeFor(selected);
    if (!node) return;
    const id = node.dataset.item;
    const art = isArt(node);
    if (action === 'done') {
      select(null);
      return;
    }
    const key = `item:${kind()}:${id}:${action}`;
    update((layout) => {
      const t = art ? layout.art : itemOf({ layout: { [kind()]: layout } }, id);
      const write = (change) => (art ? writeArt(layout, change) : writeItem(layout, id, change));
      const size = art ? 'zoom' : 'scale';
      if (action === 'bigger') write({ [size]: t[size] * 1.1 });
      else if (action === 'smaller') write({ [size]: t[size] / 1.1 });
      else if (action === 'cw') write({ rotate: (t.rotate || 0) + (fine ? 1 : 15) });
      else if (action === 'ccw') write({ rotate: (t.rotate || 0) - (fine ? 1 : 15) });
      else if (action === 'reset') {
        if (art) writeArt(layout, { x: 0, y: 0, zoom: 1, rotate: 0 });
        else delete layout.items[id];
      }
    }, action === 'reset' ? undefined : key);
  }

  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-item-act]');
    if (b) act(b.dataset.itemAct, e.shiftKey);
  });

  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !isActive()) return;
    const node = pick(e.clientX, e.clientY);
    if (!node) {
      if (sheet()?.contains(e.target)) select(null);
      return;
    }
    e.preventDefault();
    select(node.dataset.item);
    const root = sheet();
    const art = isArt(node);
    drag = {
      node,
      art,
      startX: e.clientX,
      startY: e.clientY,
      pxPerMm: root.getBoundingClientRect().width / (root.offsetWidth / PX_PER_MM),
      base: art ? { ...store.get().layout[kind()].art } : itemOf(store.get(), node.dataset.item),
      moved: false,
      dx: 0,
      dy: 0,
    };
    stage.setPointerCapture(e.pointerId);
  });

  stage.addEventListener('pointermove', (e) => {
    if (!drag) {
      if (isActive()) setHover(pick(e.clientX, e.clientY));
      return;
    }
    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 3) return;
    drag.moved = true;
    let dx = (e.clientX - drag.startX) / drag.pxPerMm;
    let dy = (e.clientY - drag.startY) / drag.pxPerMm;
    // Shift keeps the item on a straight horizontal or vertical line.
    if (e.shiftKey) {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0;
      else dx = 0;
    }
    drag.dx = dx;
    drag.dy = dy;
    // Live feedback without a full re-render; the store is updated on release.
    if (drag.art) {
      const w = drag.node.offsetWidth / PX_PER_MM || 1;
      const h = drag.node.offsetHeight / PX_PER_MM || 1;
      const settings = { ...drag.base, x: drag.base.x + (dx / w) * 100, y: drag.base.y + (dy / h) * 100 };
      const ghost = drag.node.previousElementSibling?.classList.contains('art-ghost') ? drag.node.previousElementSibling : null;
      for (const box of [drag.node, ghost]) {
        if (box) layoutArt(box.querySelector('img'), settings);
      }
    } else {
      applyItemTransform(drag.node, { ...drag.base, x: drag.base.x + dx, y: drag.base.y + dy });
    }
  });

  const endDrag = () => {
    if (!drag) return;
    const { node, moved, dx, dy } = drag;
    drag = null;
    if (moved && (dx || dy)) moveBy(node, dx, dy);
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('pointerleave', () => setHover(null));

  document.addEventListener('keydown', (e) => {
    if (!selected || !isActive() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (isEditable(document.activeElement) || document.querySelector('dialog[open]')) return;
    // Controls that use the arrow keys themselves (font pickers, the font list).
    if (document.activeElement?.closest('.font-picker, .font-pop')) return;
    const node = nodeFor(selected);
    if (!node) return;
    const step = e.shiftKey ? 5 : 0.5;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) {
      e.preventDefault();
      moveBy(node, ...moves[e.key], `nudge:${kind()}:${selected}`);
    } else if (e.key === 'Escape') {
      select(null);
    } else if (e.key === '+' || e.key === '=') {
      act('bigger');
    } else if (e.key === '-') {
      act('smaller');
    }
  });

  app.on('template', () => select(null));

  return { refresh, select, get selected() { return selected; } };
}
