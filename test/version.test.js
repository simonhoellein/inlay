import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareVersions } from '../src/shared/version.js';
import { describeRelease } from '../src/main/updates.js';

test('compareVersions orders releases numerically', () => {
  assert.equal(compareVersions('0.2.0', '0.10.0'), -1);
  assert.equal(compareVersions('v1.0.0', '1.0.0'), 0);
  assert.equal(compareVersions('2.0.0', '1.9.9'), 1);
  assert.equal(compareVersions('1.0.0-beta.2', '1.0.0'), -1);
  assert.equal(compareVersions('1.0.0-beta.2', '1.0.0-beta.10'), -1);
  assert.equal(compareVersions('nightly', '1.0.0'), null);
});

test('describeRelease reports behind, current, ahead and missing releases', () => {
  const release = { tag_name: 'v0.3.0', html_url: 'https://github.com/simonhoellein/cover-generator/releases/tag/v0.3.0' };
  assert.equal(describeRelease('0.2.0', release).status, 'behind');
  assert.equal(describeRelease('0.2.0', release).latest, '0.3.0');
  assert.equal(describeRelease('0.3.0', release).status, 'current');
  assert.equal(describeRelease('0.4.0', release).status, 'current');
  assert.equal(describeRelease('0.2.0', null).status, 'none');
  assert.equal(describeRelease('0.2.0', { tag_name: 'v0.3.0', html_url: 'http://evil.example' }).url.startsWith('https://github.com/'), true);
});

test('checkForUpdate asks for a token instead of calling GitHub without one', async () => {
  const { checkForUpdate } = await import('../src/main/updates.js');
  assert.equal((await checkForUpdate('0.2.0', '')).status, 'needsToken');
});
