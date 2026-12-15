import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barcodeSvg, ean13Modules, normalizeBarcode } from '../src/shared/barcode.js';
import { getLayout } from '../src/shared/templates.js';
import { PAPER, packItems } from '../src/shared/layout.js';
import { parseSourceUrl } from '../src/shared/urls.js';
import { createProject, normalizeProject, coverImage } from '../src/shared/model.js';
import { BUNDLED_FONTS, FONT_CATEGORIES } from '../src/shared/fonts.js';
import { readFileSync } from 'node:fs';

test('barcodes: valid EAN-13, UPC-A padding, bad checksum', () => {
  assert.equal(normalizeBarcode('4 019589 004176'), '4019589004176');
  assert.equal(normalizeBarcode('724385522949'), '0724385522949');
  assert.equal(normalizeBarcode('4019589004177'), null);
  assert.equal(normalizeBarcode('12345'), null);
});

test('EAN-13 module pattern', () => {
  const bits = ean13Modules('4019589004176');
  assert.equal(bits.length, 95);
  assert.equal(bits.slice(0, 3), '101');
  assert.equal(bits.slice(45, 50), '01010');
  assert.equal(bits.slice(-3), '101');
  // First digit 4 -> parity LGLLGG, so the 2nd digit (0) uses the L code.
  assert.equal(bits.slice(3, 10), '0001101');
  assert.match(barcodeSvg('4019589004176'), /^<svg/);
});

test('template sizes', () => {
  const p = createProject();
  assert.deepEqual([getLayout('insert', p).width, getLayout('insert', p).height], [240, 120]);
  assert.deepEqual([getLayout('tray', p).width, getLayout('tray', p).folds], [151, [6.5, 144.5]]);
  p.layout.jcard.panels = 3;
  assert.equal(getLayout('jcard', p).width, 91.2);
  p.layout.jcard.panels = 5;
  assert.deepEqual(getLayout('jcard', p).panels.map((x) => x.id), ['flap2', 'flap', 'spine', 'front', 'inner']);
});

test('packing rotates the CD insert onto A4 and shares pages', () => {
  const pages = packItems([
    { id: 'insert', w: 258, h: 138 },
    { id: 'tray', w: 169, h: 136 },
    { id: 'jcard', w: 171.2, h: 119.6 },
  ], PAPER.A4, { margin: 5, gap: 2 });
  assert.equal(pages.length, 2);
  assert.deepEqual(pages[0].map((p) => [p.id, p.rotated]), [['insert', true]]);
  assert.deepEqual(pages[1].map((p) => p.id).sort(), ['jcard', 'tray']);
  for (const page of pages) {
    for (const p of page) {
      assert.ok(p.x + p.w <= PAPER.A4.w && p.y + p.h <= PAPER.A4.h, `${p.id} stays on the paper`);
    }
  }
});

test('packing puts items larger than the paper on their own page', () => {
  const pages = packItems([{ id: 'big', w: 400, h: 400 }, { id: 'small', w: 50, h: 50 }], PAPER.A4);
  assert.equal(pages.length, 2);
  assert.equal(pages[0][0].oversize, true);
});

test('recognises release URLs', () => {
  assert.deepEqual(parseSourceUrl('https://www.discogs.com/de/release/1460518-Nine-Inch-Nails-The-Slip'), { source: 'discogs', type: 'release', id: '1460518' });
  assert.deepEqual(parseSourceUrl('https://www.discogs.com/Nine-Inch-Nails-The-Slip/master/4714'), { source: 'discogs', type: 'master', id: '4714' });
  assert.deepEqual(parseSourceUrl('[r1460518]'), { source: 'discogs', type: 'release', id: '1460518' });
  assert.deepEqual(parseSourceUrl('https://music.apple.com/us/album/the-slip/1862007907?i=1'), { source: 'itunes', type: 'album', id: '1862007907' });
  assert.deepEqual(
    parseSourceUrl('https://musicbrainz.org/release/34A70242-4ea6-4a42-9910-db5452b88f1e'),
    { source: 'musicbrainz', type: 'release', id: '34a70242-4ea6-4a42-9910-db5452b88f1e' },
  );
  assert.equal(parseSourceUrl('Nine Inch Nails - The Slip'), null);
});

test('normalizeProject fills gaps in older files', () => {
  const p = normalizeProject({
    meta: { artist: 'X' },
    colors: { bg: '#123456' },
    tracks: [{ title: 'a', duration: 61, side: 'C' }, null, { title: 'b', heading: 1 }],
    layout: { jcard: { panels: 5 } },
  });
  assert.equal(p.meta.artist, 'X');
  assert.equal(p.meta.album, '');
  assert.equal(p.colors.bg, '#123456');
  assert.equal(p.colors.text, createProject().colors.text);
  assert.equal(p.layout.jcard.panels, 5);
  assert.equal(p.layout.jcard.front, 'square-top');
  assert.deepEqual(p.tracks, [
    { title: 'a', duration: '61', side: 'A' },
    { title: 'b', duration: '', side: 'A', heading: true },
  ]);
});

test('moved items and own cover images survive a round trip, bad values do not', () => {
  const p = normalizeProject({
    version: 3,
    layout: {
      tray: { items: { tracks: { x: '4.5', y: -2, scale: 99 }, 'x y': { x: 1 }, logo: { x: 0, y: 0 }, title: 'nope' } },
      label: { image: 'data:image/png;base64,AAAA' },
      insert: { image: 'https://example.com/a.png' },
    },
  });
  assert.deepEqual(p.layout.tray.items, { tracks: { x: 4.5, y: -2, scale: 4, rotate: 0 } });
  assert.equal(p.layout.tray.style, 'classic');
  assert.equal(p.layout.insert.image, null);
  // Stretched artwork was removed; such files fill the frame instead.
  const old = normalizeProject({ layout: { jcard: { front: 'stretch', art: { fit: 'stretch' } } } });
  assert.deepEqual([old.layout.jcard.front, old.layout.jcard.art.fit], ['fill', 'cover']);
  p.images.art = 'data:image/jpeg;base64,BBBB';
  assert.equal(coverImage(p, 'label'), 'data:image/png;base64,AAAA');
  assert.equal(coverImage(p, 'insert'), 'data:image/jpeg;base64,BBBB');
});

test('every bundled font and weight is loaded by fonts.css', () => {
  const css = readFileSync(new URL('../src/renderer/fonts.css', import.meta.url), 'utf8');
  for (const f of BUNDLED_FONTS) {
    for (const w of f.weights) assert.ok(css.includes(`@fontsource/${f.pkg}/${w}.css`), `${f.family} ${w}`);
    assert.ok(FONT_CATEGORIES.some(([id]) => id === f.category), `${f.family} has a known category`);
  }
});
