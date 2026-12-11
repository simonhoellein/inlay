import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  autoSplitSides,
  formatDuration,
  msToDuration,
  parseDuration,
  parseTrackLines,
  recommendTape,
  sidesFromPositions,
  trackLabels,
  tracksToText,
} from '../src/shared/tracks.js';

const t = (title, duration = '', side = 'A', heading = false) => ({ title, duration, side, ...(heading ? { heading } : {}) });

test('parses and formats durations', () => {
  assert.equal(parseDuration('3:29'), 209);
  assert.equal(parseDuration('1:02:03'), 3723);
  assert.equal(parseDuration('3:75'), null);
  assert.equal(parseDuration('abc'), null);
  assert.equal(formatDuration(3723), '1:02:03');
  assert.equal(formatDuration(59), '0:59');
});

test('milliseconds are truncated like music players do', () => {
  assert.equal(msToDuration(118871), '1:58');
  assert.equal(msToDuration(''), '');
});

test('auto split balances the sides by running time', () => {
  const tracks = [t('a', '10:00'), t('b', '1:00'), t('c', '1:00'), t('d', '9:00'), t('e', '1:00')];
  assert.deepEqual(autoSplitSides(tracks).map((x) => x.side), ['A', 'A', 'B', 'B', 'B']);
});

test('auto split falls back to track count and keeps headings with their tracks', () => {
  const tracks = [t('Disc 1', '', 'A', true), t('a'), t('b'), t('Disc 2', '', 'A', true), t('c'), t('d')];
  assert.deepEqual(autoSplitSides(tracks).map((x) => x.side), ['A', 'A', 'A', 'B', 'B', 'B']);
});

test('side letters from release positions', () => {
  assert.deepEqual(sidesFromPositions(['A1', 'A2', 'B1', 'B2']), ['A', 'A', 'B', 'B']);
  assert.deepEqual(sidesFromPositions(['A1', 'B1', 'C1', 'D1']), ['A', 'A', 'B', 'B']);
  assert.equal(sidesFromPositions(['1', '2', '3']), null);
  assert.equal(sidesFromPositions(['A1', 'A2']), null);
  assert.equal(sidesFromPositions(['CD1-1', 'CD1-2']), null);
});

test('parses pasted tracklists without eating numeric titles', () => {
  const tracks = parseTrackLines([
    '1. Nicht die Musik (1:58)',
    '9010 (3:29)',
    '26 2:58',
    'Okay - 3:48',
    '---',
    'A1 Should be side A\t4:00',
    '# Bonus',
    'Untimed track',
  ].join('\n'));
  assert.deepEqual(tracks.map((x) => [x.title, x.duration, x.side, Boolean(x.heading)]), [
    ['Nicht die Musik', '1:58', 'A', false],
    ['9010', '3:29', 'A', false],
    ['26', '2:58', 'A', false],
    ['Okay', '3:48', 'A', false],
    ['Should be side A', '4:00', 'A', false],
    ['Bonus', '', 'B', true],
    ['Untimed track', '', 'B', false],
  ]);
});

test('text export round-trips through the parser, including sides that switch back', () => {
  const tracks = [t('One', '3:00'), t('Two', '4:00', 'B'), t('Three', '', 'B'), t('Four', '1:00', 'A')];
  assert.deepEqual(parseTrackLines(tracksToText(tracks)), tracks);
});

test('pasted double-album positions keep album order on the tape', () => {
  const sides = parseTrackLines('A1 One\nA2 Two\nB1 Three\nC1 Four\nC2 Five\nD1 Six').map((x) => x.side);
  assert.deepEqual(sides, ['A', 'A', 'A', 'B', 'B', 'B']);
});

test('track labels restart per side and after headings', () => {
  const tracks = [t('a'), t('b'), t('c', '', 'B'), t('H', '', 'B', true), t('d', '', 'B')];
  assert.deepEqual(trackLabels(tracks, { style: 'side', perSide: true }), ['A1', 'A2', 'B1', null, 'B1']);
  assert.deepEqual(trackLabels(tracks, { style: 'pad' }), ['01', '02', '03', null, '01']);
});

test('recommends the shortest tape that holds the longer side', () => {
  assert.equal(recommendTape([t('a', '22:00'), t('b', '20:00', 'B')]), 'C46');
  assert.equal(recommendTape([t('a', '31:00'), t('b', '20:00', 'B')]), 'C64');
});
