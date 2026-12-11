import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSchemes, contrastRatio, ensureContrast, extractPalette, hexToRgb } from '../src/shared/colors.js';

function pixels(parts) {
  const data = [];
  for (const [hex, count] of parts) {
    const [r, g, b] = hexToRgb(hex);
    for (let i = 0; i < count; i += 1) data.push(r, g, b, 255);
  }
  return Uint8ClampedArray.from(data);
}

test('contrast ratio follows WCAG', () => {
  assert.equal(Math.round(contrastRatio('#ffffff', '#000000')), 21);
  assert.equal(contrastRatio('#777777', '#777777'), 1);
});

test('ensureContrast pushes a colour until it is readable', () => {
  const fixed = ensureContrast('#3a3aff', '#0000fe', 4.5);
  assert.ok(contrastRatio(fixed, '#0000fe') >= 4.5);
});

test('palette is ordered by coverage and keeps minority colours', () => {
  const palette = extractPalette(pixels([['#0000fe', 700], ['#ffffff', 200], ['#ff2200', 100]]));
  assert.equal(palette[0].hex, '#0000fe');
  assert.ok(palette.some((p) => contrastRatio(p.hex, '#ffffff') < 1.1), 'white is present');
  assert.ok(palette.some((p) => hexToRgb(p.hex)[0] > 240 && hexToRgb(p.hex)[2] < 20), 'red is present');
  assert.ok(Math.abs(palette[0].share - 0.7) < 0.01);
});

test('transparent pixels are ignored', () => {
  const data = pixels([['#00ff00', 10]]);
  for (let i = 3; i < data.length; i += 4) data[i] = 0;
  assert.deepEqual(extractPalette(data), []);
});

test('every generated scheme has readable text', () => {
  const palette = extractPalette(pixels([['#0000fe', 600], ['#ffffff', 250], ['#ffd400', 150]]));
  const schemes = buildSchemes(palette);
  assert.ok(schemes.length >= 3);
  assert.equal(schemes[0].id, 'artwork');
  for (const s of schemes) {
    assert.ok(contrastRatio(s.colors.text, s.colors.bg) >= 4.5, `${s.name} text`);
    assert.ok(contrastRatio(s.colors.spineText, s.colors.spineBg) >= 4.5, `${s.name} spine`);
  }
});
