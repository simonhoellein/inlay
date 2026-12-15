import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDiscogsProduction, mapDiscogsRelease, mapDiscogsSearch } from '../src/main/sources/discogs.js';
import { itunesArtwork, labelFromCopyright, mapItunesLookup } from '../src/main/sources/itunes.js';
import { buildMbQuery, mapMbRelease } from '../src/main/sources/musicbrainz.js';
import { buildSpotifyQuery, mapSpotifyAlbum, mapSpotifySearch } from '../src/main/sources/spotify.js';
import { parseSourceUrl } from '../src/shared/urls.js';

// Shapes follow the public API responses (trimmed to the fields the mappers read).
const discogsRelease = {
  id: 249504,
  uri: 'https://www.discogs.com/release/249504',
  title: 'Split Tape',
  year: 1994,
  country: 'Germany',
  artists: [
    { name: 'Band (2)', anv: '', join: '&' },
    { name: 'Other Band', anv: 'The Others', join: '' },
  ],
  labels: [{ name: 'Tape Label (3)', catno: 'TL 007', id: 42 }],
  formats: [{ name: 'Cassette', qty: '1', descriptions: ['Album'] }],
  identifiers: [
    { type: 'Barcode', value: '12345' },
    { type: 'Barcode', value: '4 019589 004176' },
  ],
  companies: [
    { name: 'Tape Label (3)', entity_type_name: 'Phonographic Copyright (p)' },
    { name: 'Studio X', entity_type_name: 'Recorded At' },
    { name: 'Pressing Plant', entity_type_name: 'Pressed By' },
  ],
  extraartists: [
    { name: 'Producer One', anv: '', role: 'Producer, Mixed By', tracks: '' },
    { name: 'Helper', anv: '', role: 'Mixed By [Assistant]', tracks: '' },
    { name: 'Mastering Guy (4)', anv: 'M. Guy', role: 'Mastered By', tracks: '' },
  ],
  tracklist: [
    { position: '', type_: 'heading', title: 'Band', duration: '' },
    { position: 'A1', type_: 'track', title: 'First', duration: '3:10' },
    {
      position: 'A2',
      type_: 'track',
      title: 'Second',
      duration: '',
      extraartists: [{ name: 'Producer Two', anv: '', role: 'Producer' }],
    },
    { position: '', type_: 'heading', title: 'The Others', duration: '' },
    { position: 'B1', type_: 'track', title: 'Third', duration: '4:00', artists: [{ name: 'Guest', join: '' }] },
  ],
  images: [
    { type: 'secondary', uri: 'https://i.discogs.com/back.jpg', uri150: 'https://i.discogs.com/back-150.jpg' },
    { type: 'primary', uri: 'https://i.discogs.com/front.jpg', uri150: 'https://i.discogs.com/front-150.jpg' },
  ],
};

test('Discogs release maps to a project release', () => {
  const r = mapDiscogsRelease(discogsRelease);
  assert.equal(r.artist, 'Band & The Others');
  assert.equal(r.album, 'Split Tape');
  assert.equal(r.year, '1994');
  assert.equal(r.label, 'Tape Label');
  assert.equal(r.labelId, '42');
  assert.equal(r.catno, 'TL 007');
  assert.equal(r.barcode, '4019589004176');
  assert.equal(r.coverUrl, 'https://i.discogs.com/front.jpg');
  assert.equal(r.format, 'Cassette, Album');
  assert.deepEqual(r.tracks, [
    { title: 'Band', duration: '', side: 'A', heading: true },
    { title: 'First', duration: '3:10', side: 'A' },
    { title: 'Second', duration: '', side: 'A' },
    { title: 'The Others', duration: '', side: 'B', heading: true },
    { title: 'Guest – Third', duration: '4:00', side: 'B' },
  ]);
});

test('Discogs credits become production lines', () => {
  assert.equal(buildDiscogsProduction(discogsRelease), [
    'Produced by Producer One, Producer Two',
    'Mixed by Producer One',
    'Mastered by M. Guy',
    '',
    '℗ 1994 Tape Label',
    'Recorded at Studio X',
  ].join('\n'));
});

test('Discogs search results split "Artist - Title"', () => {
  const [r] = mapDiscogsSearch({
    results: [{
      id: 1, type: 'release', title: 'Nine Inch Nails (2) - The Slip', year: '2008', country: 'US',
      format: ['CD', 'Album', 'CD'], label: ['The Null Corporation'], catno: 'none', thumb: 't.jpg',
    }],
  });
  assert.deepEqual(r, {
    source: 'discogs', type: 'release', id: '1', artist: 'Nine Inch Nails', title: 'The Slip', year: '2008',
    country: 'US', format: 'CD, Album', label: 'The Null Corporation', catno: '', thumb: 't.jpg',
  });
});

test('iTunes lookup maps album, multi-disc headings and artwork size', () => {
  const r = mapItunesLookup({
    results: [
      {
        wrapperType: 'collection', collectionId: 1862007907, artistName: 'Nine Inch Nails', collectionName: 'The Slip',
        copyright: '℗ 2008 The Null Corporation', releaseDate: '2008-05-05T07:00:00Z', country: 'USA',
        artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/x/cover.jpg/100x100bb.jpg',
      },
      { wrapperType: 'track', trackName: 'B', trackTimeMillis: 209999, discNumber: 2, trackNumber: 1, artistName: 'Nine Inch Nails' },
      { wrapperType: 'track', trackName: 'A', trackTimeMillis: 118871, discNumber: 1, trackNumber: 1, artistName: 'Nine Inch Nails' },
    ],
  });
  assert.equal(r.label, 'The Null Corporation');
  assert.equal(r.year, '2008');
  assert.equal(r.production, '℗ 2008 The Null Corporation');
  assert.equal(r.coverUrl, 'https://is1-ssl.mzstatic.com/image/thumb/x/cover.jpg/2400x2400bb.jpg');
  assert.deepEqual(r.tracks.map((x) => [x.title, x.duration, Boolean(x.heading)]), [
    ['Disc 1', '', true], ['A', '1:58', false], ['Disc 2', '', true], ['B', '3:29', false],
  ]);
  assert.equal(mapItunesLookup({ results: [] }), null);
});

test('copyright strings reduce to the label name', () => {
  assert.equal(labelFromCopyright('℗ 2008 The Null Corporation'), 'The Null Corporation');
  assert.equal(labelFromCopyright('(P) 2001 Columbia Records'), 'Columbia Records');
  assert.equal(labelFromCopyright('Capitol Records'), 'Capitol Records');
  assert.equal(itunesArtwork('https://x/y.jpg/100x100bb.png', 1200), 'https://x/y.jpg/1200x1200bb.jpg');
});

test('MusicBrainz release keeps cassette sides and links Discogs', () => {
  const r = mapMbRelease({
    id: 'abc',
    title: 'OK Computer',
    date: '1997-06-16',
    country: 'GB',
    barcode: '724385522949',
    'artist-credit': [{ name: 'Radiohead', joinphrase: '' }],
    'label-info': [{ 'catalog-number': 'TCNODATA 02', label: { name: 'Parlophone' } }],
    'cover-art-archive': { front: true },
    'release-group': { id: 'rg' },
    relations: [{ type: 'discogs', url: { resource: 'https://www.discogs.com/release/12345' } }],
    media: [{
      format: 'Cassette',
      position: 1,
      tracks: [
        { number: 'A1', title: 'Airbag', length: 284000 },
        { number: 'B1', title: 'Karma Police', length: 261000 },
      ],
    }],
  });
  assert.equal(r.barcode, '0724385522949');
  assert.equal(r.discogsId, '12345');
  assert.equal(r.coverUrl, 'https://coverartarchive.org/release/abc/front-1200');
  assert.deepEqual(r.tracks, [
    { title: 'Airbag', duration: '4:44', side: 'A' },
    { title: 'Karma Police', duration: '4:21', side: 'B' },
  ]);
});

test('MusicBrainz query uses fields for "Artist - Album"', () => {
  assert.equal(buildMbQuery('Nine Inch Nails - The Slip'), 'artist:"Nine Inch Nails" AND release:"The Slip"');
  assert.equal(buildMbQuery('nine inch nails the slip'), 'nine inch nails the slip');
});

test('Spotify album maps tracks, discs, copyrights and the hi-res cover', () => {
  const album = {
    id: 'abc',
    name: 'The Slip',
    album_type: 'album',
    artists: [{ name: 'Nine Inch Nails' }, { name: 'Atticus Ross' }],
    release_date: '2008-05-05',
    external_ids: { upc: '766929934719' },
    copyrights: [{ text: '2008 The Null Corporation', type: 'C' }, { text: '(P) 2008 The Null Corporation', type: 'P' }],
    images: [
      { url: 'https://i.scdn.co/image/ab67616d00004851aaa', width: 64 },
      { url: 'https://i.scdn.co/image/ab67616d0000b273aaa', width: 640 },
    ],
  };
  const tracks = [
    { name: 'B', duration_ms: 209999, disc_number: 2, track_number: 1, artists: [{ name: 'Nine Inch Nails' }] },
    { name: 'A', duration_ms: 118871, disc_number: 1, track_number: 1, artists: [{ name: 'Nine Inch Nails' }] },
  ];
  const r = mapSpotifyAlbum(album, tracks);
  assert.equal(r.artist, 'Nine Inch Nails & Atticus Ross');
  assert.equal(r.year, '2008');
  assert.equal(r.label, 'The Null Corporation');
  assert.equal(r.barcode, '0766929934719');
  assert.equal(r.production, '℗ 2008 The Null Corporation\n© 2008 The Null Corporation');
  assert.equal(r.coverUrl, 'https://i.scdn.co/image/ab67616d000082c1aaa');
  assert.equal(r.coverFallbackUrl, 'https://i.scdn.co/image/ab67616d0000b273aaa');
  assert.deepEqual(r.tracks.map((t) => [t.title, t.duration, Boolean(t.heading)]), [
    ['Disc 1', '', true], ['A', '1:58', false], ['Disc 2', '', true], ['B', '3:29', false],
  ]);
});

test('Spotify search results and query filters', () => {
  assert.equal(buildSpotifyQuery('Nine Inch Nails - "The Slip"'), 'album:"The Slip" artist:"Nine Inch Nails"');
  assert.equal(buildSpotifyQuery('nine inch nails the slip'), 'nine inch nails the slip');
  const [r] = mapSpotifySearch({
    albums: {
      items: [{ id: 'x', name: 'The Slip', album_type: 'album', total_tracks: 10, release_date: '2008', artists: [{ name: 'Nine Inch Nails' }], images: [{ url: 'big', width: 640 }, { url: 'small', width: 64 }] }, null],
    },
  });
  assert.deepEqual(r, {
    source: 'spotify', type: 'album', id: 'x', artist: 'Nine Inch Nails', title: 'The Slip', year: '2008', country: '',
    format: 'Album · 10 tracks', label: '', catno: '', thumb: 'small',
  });
});

test('Spotify album links are recognised', () => {
  assert.deepEqual(parseSourceUrl('https://open.spotify.com/intl-de/album/6dVIqQ8qmQ5GBnJ9shOYGE?si=1'), { source: 'spotify', type: 'album', id: '6dVIqQ8qmQ5GBnJ9shOYGE' });
  assert.deepEqual(parseSourceUrl('spotify:album:6dVIqQ8qmQ5GBnJ9shOYGE'), { source: 'spotify', type: 'album', id: '6dVIqQ8qmQ5GBnJ9shOYGE' });
});
