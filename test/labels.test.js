import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coverSize, formatKinds, formatOf, getLayout, labelGeometry } from '../src/shared/templates.js';
import { PAPER, buildPrintPlan, packItems } from '../src/shared/layout.js';
import { createProject, normalizeProject } from '../src/shared/model.js';

const withLabel = (opts) => {
  const p = createProject();
  Object.assign(p.layout.label, opts);
  return p;
};

test('label geometry: HERMA 5115 by default, standard and custom printable areas', () => {
  assert.deepEqual(labelGeometry(createProject()), { outer: 116, hole: 18.5, inner: 18.5, r: 58, rHole: 9.25, rInner: 9.25 });
  assert.equal(labelGeometry(withLabel({ area: 'standard' })).inner, 41);
  assert.equal(labelGeometry(withLabel({ area: 'custom', inner: 30 })).inner, 30);
  // A custom inner diameter can't be smaller than the hole.
  assert.equal(labelGeometry(withLabel({ area: 'custom', inner: 5 })).inner, 18.5);
  const layout = getLayout('label', createProject());
  assert.deepEqual([layout.width, layout.height, layout.shape, layout.folds], [116, 116, 'disc', []]);
});

const label = (id) => ({ id, kind: 'label', w: 120, h: 120 });

test('HERMA plan fills both slots, honours the start slot and continues on a new sheet', () => {
  const pages = buildPrintPlan([label('a'), label('b'), label('c')], { labelSheet: 'herma5115', startSlot: 2 });
  assert.deepEqual(pages.map((p) => [p.type, p.placements.map((x) => `${x.id}@${x.slot}`)]), [
    ['labels', ['a@2']],
    ['labels', ['b@1', 'c@2']],
  ]);
  const centre = (x) => [x.x + x.w / 2, x.y + x.h / 2];
  assert.deepEqual(centre(pages[0].placements[0]), [105, 222.5]);
  assert.deepEqual(centre(pages[1].placements[0]), [105, 74.5]);
  assert.equal(pages[1].paper.name, 'A4');
});

test('covers print on plain pages first; without a label sheet labels are packed too', () => {
  const tray = { id: 't', kind: 'tray', w: 169, h: 136 };
  const herma = buildPrintPlan([label('a'), tray], { labelSheet: 'herma5115', paper: 'Letter' });
  assert.deepEqual(herma.map((p) => [p.type, p.paper.name]), [['plain', 'Letter'], ['labels', 'A4']]);
  const plain = buildPrintPlan([label('a'), tray], { labelSheet: null });
  assert.deepEqual(plain.map((p) => p.placements.map((x) => x.id).sort()), [['a', 't']]);
});

test('a front-only CD insert and a tray card share one A4 sheet', () => {
  const pages = packItems([{ id: 'insert', w: 138, h: 138 }, { id: 'tray', w: 169, h: 136 }], PAPER.A4, { margin: 5, gap: 2 });
  assert.equal(pages.length, 1);
});

test('version 1 projects keep their artwork position on every cover', () => {
  const p = normalizeProject({
    version: 1,
    images: { art: 'data:x', artFit: 'contain', artZoom: 1.5, artX: 10, artY: -5 },
    overlays: { label: [{ ref: 'limited', x: 1, y: 2 }] },
  });
  for (const kind of ['insert', 'jcard', 'label']) {
    assert.deepEqual(p.layout[kind].art, { fit: 'contain', zoom: 1.5, x: 10, y: -5, rotate: 0, opacity: 1 });
  }
  assert.equal(p.layout.tray.art.opacity, 0.25);
  assert.equal(p.images.art, 'data:x');
  assert.equal('artFit' in p.images, false);
  // Stickers were removed; old files with them still open.
  assert.equal('overlays' in p, false);
});

test('older projects keep CD labels switched off', () => {
  const p = normalizeProject({ version: 1, export: { templates: { insert: true, tray: false, jcard: false } } });
  assert.deepEqual(p.export.templates, { insert: true, tray: false, jcard: false, label: false });
  assert.equal(normalizeProject({}).export.templates.label, true);
});

test('a project is either CD or tape and only has the covers of its format', () => {
  assert.equal(createProject().format, 'cd');
  assert.deepEqual(formatKinds(createProject()), ['insert', 'tray', 'label']);
  assert.deepEqual(formatKinds({ format: 'tape' }), ['jcard']);
  assert.equal(formatOf({ format: 'nonsense' }), 'cd');
  // Files from before the split: only the J-card ticked means a tape project.
  const old = (templates) => normalizeProject({ version: 2, export: { templates } }).format;
  assert.equal(old({ insert: false, tray: false, label: false, jcard: true }), 'tape');
  assert.equal(old({ insert: true, tray: false, label: false, jcard: true }), 'cd');
  assert.equal(normalizeProject({ format: 'tape', export: { templates: { insert: true } } }).format, 'tape');
});

test('measured case sizes change the cover dimensions and are clamped', () => {
  const p = createProject();
  assert.deepEqual([getLayout('insert', p).width, getLayout('insert', p).height], [240, 120]);
  assert.deepEqual([getLayout('tray', p).width, getLayout('tray', p).height], [151, 118]);
  p.layout.insert.size = { width: 121.5, height: 120.5 };
  p.layout.tray.size = { back: 139, spine: 6.8, height: 117.5 };
  p.layout.jcard.size = { front: 64, spine: 13, flap: 16, inner: 60, height: 102 };
  const insert = getLayout('insert', p);
  assert.deepEqual([insert.width, insert.height, insert.folds], [243, 120.5, [121.5]]);
  const tray = getLayout('tray', p);
  assert.deepEqual([tray.width, tray.height, tray.folds], [152.6, 117.5, [6.8, 145.8]]);
  const jcard = getLayout('jcard', p);
  assert.deepEqual([jcard.width, jcard.height], [153, 102]);
  // Typos fall back to the standard or are held inside sane limits.
  assert.deepEqual(coverSize('tray', { layout: { tray: { size: { back: 'x', spine: 50, height: 1 } } } }),
    { back: 138, spine: 12, height: 100 });
});

