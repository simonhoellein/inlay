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
  const release = { tag_name: 'v0.3.0', html_url: 'https://github.com/simonhoellein/inlay/releases/tag/v0.3.0' };
  assert.equal(describeRelease('0.2.0', release).status, 'behind');
  assert.equal(describeRelease('0.2.0', release).latest, '0.3.0');
  assert.equal(describeRelease('0.3.0', release).status, 'current');
  assert.equal(describeRelease('0.4.0', release).status, 'current');
  assert.equal(describeRelease('0.2.0', null).status, 'none');
  assert.equal(describeRelease('0.2.0', { tag_name: 'v0.3.0', html_url: 'http://evil.example' }).url.startsWith('https://github.com/'), true);
});

function stubFetch(t, respond) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), auth: init.headers.Authorization });
    const { status = 200, body = {} } = respond(String(url));
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  };
  t.after(() => { globalThis.fetch = original; });
  return calls;
}

test('checkForUpdate works without a token and sends a stored one', async (t) => {
  const { checkForUpdate, resetUpdateCache } = await import('../src/main/updates.js');
  const calls = stubFetch(t, () => ({ body: { tag_name: 'v0.4.0', html_url: 'https://github.com/simonhoellein/inlay/releases/tag/v0.4.0' } }));
  resetUpdateCache();
  assert.equal((await checkForUpdate('0.3.0', '')).status, 'behind');
  assert.equal(calls[0].url, 'https://api.github.com/repos/simonhoellein/inlay/releases/latest');
  assert.equal(calls[0].auth, undefined);
  resetUpdateCache();
  await checkForUpdate('0.3.0', 'secret');
  assert.equal(calls[1].auth, 'Bearer secret');
});

test('checkForUpdate reports the anonymous rate limit instead of failing', async (t) => {
  const { checkForUpdate, resetUpdateCache } = await import('../src/main/updates.js');
  stubFetch(t, () => ({ status: 403, body: { message: 'API rate limit exceeded' } }));
  resetUpdateCache();
  assert.equal((await checkForUpdate('0.3.0', '')).status, 'rateLimited');
});
