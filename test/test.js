'use strict';
const { test, mock, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const anilist = require('..');

const media = {
  id: 1, idMal: 1, siteUrl: 'https://anilist.co/anime/1', format: 'TV', status: 'FINISHED', episodes: 26, season: 'SPRING', seasonYear: 1998,
  averageScore: 86, genres: ['Action'], startDate: { year: 1998, month: 4, day: 3 }, title: { english: null, romaji: 'Cowboy Bebop', native: 'x' },
  coverImage: { extraLarge: null, large: 'cover' }, description: 'One<br><br>\n<i>two</i> &amp; &#39;three&#39; &constructor;', duration: 24, synonyms: [], bannerImage: null,
  studios: { nodes: [{ name: 'Sunrise' }] }, nextAiringEpisode: { episode: 3, airingAt: 0 }, trailer: { id: 'abc', site: 'youtube' },
  externalLinks: [{ site: 'A', url: 'a', type: 'STREAMING', language: null }, { site: 'B', url: 'b', type: 'STREAMING', isDisabled: true }, { site: 'C', url: 'c', type: 'INFO' }],
};
const answer = (body, status = 200, headers) => new Response(JSON.stringify(body), { status, headers });
const stub = (...replies) => mock.method(globalThis, 'fetch', async () => {
  const reply = replies.length > 1 ? replies.shift() : replies[0];
  return reply();
});
afterEach(() => mock.restoreAll());

test('parseId reads ids and links, and rejects the rest', () => {
  assert.equal(anilist.parseId(154587), 154587);
  assert.equal(anilist.parseId('https://anilist.co/anime/154587/Frieren/'), 154587);
  for (const bad of ['', null, 0, -1, 1.5, 'abc', 'https://evil.example/anilist.co/anime/1', 99999999999]) {
    assert.throws(() => anilist.parseId(bad), { code: 'BAD_INPUT' });
  }
});

test('info returns clean details', async () => {
  stub(() => answer({ data: { Media: media } }));
  const a = await anilist.info(1);
  assert.equal(a.title, 'Cowboy Bebop');
  assert.equal(a.startDate, '1998-04-03');
  assert.equal(a.image, 'cover');
  assert.equal(a.description, "One\n\ntwo & 'three' &constructor;");
  assert.deepEqual(a.streaming, [{ site: 'A', url: 'a', language: null }]);
  assert.deepEqual(a.nextEpisode, { number: 3, airsAt: '1970-01-01T00:00:00.000Z' });
  assert.equal(a.trailer, 'https://www.youtube.com/watch?v=abc');
});

test('bad input never reaches the network', async () => {
  const calls = stub(() => answer({}));
  await assert.rejects(anilist.search('  '), { code: 'BAD_INPUT' });
  await assert.rejects(anilist.search('a', { limit: 51 }), { code: 'BAD_INPUT' });
  await assert.rejects(anilist.info('x'), { code: 'BAD_INPUT' });
  await assert.rejects(anilist.infoByMalId('x'), { code: 'BAD_INPUT' });
  assert.equal(calls.mock.callCount(), 0);
});

test('errors say what happened, and only brief ones are tried again', async () => {
  let calls = stub(() => answer({ errors: [{ message: 'Not Found.' }] }, 404));
  await assert.rejects(anilist.info(1), { name: 'AniListError', code: 'NOT_FOUND', status: 404 });
  assert.equal(calls.mock.callCount(), 1);
  mock.restoreAll();
  calls = stub(() => answer({}, 429, { 'retry-after': '60' }));
  await assert.rejects(anilist.info(1), { code: 'RATE_LIMITED', retryAfter: 60 });
  assert.equal(calls.mock.callCount(), 1);
  mock.restoreAll();
  calls = stub(() => { throw new TypeError('fetch failed'); }, () => answer({ data: { Page: { media: [media] } } }));
  assert.equal((await anilist.search('bebop')).length, 1);
  assert.equal(calls.mock.callCount(), 2);
});
