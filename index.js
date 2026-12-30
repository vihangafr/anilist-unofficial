'use strict';

const API = 'https://graphql.anilist.co';
const MIN_INTERVAL_MS = 2000; // AniList currently allows 30 requests per minute
const MAX_WAIT_MS = 10000;

class AniListError extends Error {
  constructor(message, { status, code, retryAfter, cause } = {}) {
    super(message, { cause });
    this.name = 'AniListError';
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let nextSlot = 0;
async function waitForSlot() {
  const now = Date.now();
  const slot = Math.max(now, nextSlot);
  nextSlot = slot + MIN_INTERVAL_MS;
  if (slot > now) await sleep(slot - now);
}

async function send(query, variables, { timeout = 15000 } = {}) {
  await waitForSlot();
  let res;
  let body;
  try {
    res = await fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': 'anilist-unofficial/1.0' },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(timeout),
    });
    body = await res.text();
  } catch (cause) {
    const timedOut = cause.name === 'TimeoutError';
    throw new AniListError(timedOut ? `AniList did not answer within ${timeout} ms` : 'Could not connect to AniList', { code: timedOut ? 'TIMEOUT' : 'NETWORK', cause });
  }
  let json;
  try { json = JSON.parse(body); } catch { /* handled below */ }
  if (res.status === 429) {
    const seconds = Number(res.headers.get('retry-after')) || 60;
    throw new AniListError(`AniList rate limit reached, try again in ${seconds}s`, { status: 429, code: 'RATE_LIMITED', retryAfter: seconds });
  }
  if (res.status === 404) throw new AniListError('Not found on AniList', { status: 404, code: 'NOT_FOUND' });
  if (!res.ok || json?.errors?.length) {
    throw new AniListError(json?.errors?.[0]?.message || `AniList answered HTTP ${res.status}`, { status: res.status, code: 'HTTP' });
  }
  if (!json?.data) throw new AniListError('AniList returned an unexpected answer', { status: res.status, code: 'BAD_RESPONSE' });
  return json.data;
}

/** Run a GraphQL query. Reading is safe to repeat, so a brief failure is tried once more. */
async function request(query, variables, options) {
  try {
    return await send(query, variables, options);
  } catch (error) {
    const wait = error.retryAfter ? error.retryAfter * 1000 : 1000;
    const brief = ['NETWORK', 'TIMEOUT', 'RATE_LIMITED'].includes(error.code) || error.status >= 500;
    if (!brief || wait > MAX_WAIT_MS) throw error;
    await sleep(wait);
    return send(query, variables, options);
  }
}

const SUMMARY = `id idMal siteUrl format status episodes season seasonYear averageScore genres
  startDate { year month day } title { english romaji native } coverImage { extraLarge large }`;
const LIST = (args, params) => `query (${params}$page: Int, $perPage: Int) {
  Page(page: $page, perPage: $perPage) { media(type: ANIME, isAdult: false, ${args}) { ${SUMMARY} } } }`;
const SEARCH = LIST('search: $search, sort: SEARCH_MATCH', '$search: String, ');
const TRENDING = LIST('sort: TRENDING_DESC', '');
const INFO = `query ($id: Int, $idMal: Int) { Media(id: $id, idMal: $idMal, type: ANIME) { ${SUMMARY}
  description(asHtml: false) duration synonyms bannerImage studios(isMain: true) { nodes { name } }
  nextAiringEpisode { episode airingAt } trailer { id site }
  externalLinks { site url type language isDisabled } } }`;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };

function plainText(html) {
  return String(html || '')
    .replace(/<br\s*\/?>\n?/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d{1,6});/g, (all, code) => (Number(code) <= 0x10ffff ? String.fromCodePoint(Number(code)) : all))
    .replace(/&(\w+);/g, (all, name) => (Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : all))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim() || null;
}

function date({ year, month, day } = {}) {
  if (!year) return null;
  return [year, month, day].filter(Boolean).map((n) => String(n).padStart(2, '0')).join('-');
}

const summary = (m) => ({
  id: m.id,
  malId: m.idMal,
  title: m.title.english || m.title.romaji || m.title.native,
  titles: { english: m.title.english, romaji: m.title.romaji, native: m.title.native },
  format: m.format,
  status: m.status,
  episodes: m.episodes,
  season: m.season,
  year: m.seasonYear ?? m.startDate?.year ?? null,
  startDate: date(m.startDate ?? undefined),
  score: m.averageScore,
  genres: m.genres,
  image: m.coverImage?.extraLarge || m.coverImage?.large || null,
  url: m.siteUrl,
});

function pageOptions({ page = 1, limit = 10 } = {}) {
  if (!Number.isInteger(page) || page < 1) throw new AniListError('page must be a whole number from 1', { code: 'BAD_INPUT' });
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new AniListError('limit must be a whole number from 1 to 50', { code: 'BAD_INPUT' });
  return { page, perPage: limit };
}

/** Search anime by title. */
async function search(title, options = {}) {
  const text = typeof title === 'string' ? title.trim() : '';
  if (!text) throw new AniListError('Give a title to search for', { code: 'BAD_INPUT' });
  const data = await request(SEARCH, { search: text, ...pageOptions(options) }, options);
  return data.Page.media.map(summary);
}

/** Anime that are popular right now. */
async function trending(options = {}) {
  const data = await request(TRENDING, pageOptions(options), options);
  return data.Page.media.map(summary);
}

/** `154587`, `'154587'` or an anilist.co/anime link. */
function parseId(input) {
  const text = String(input ?? '').trim();
  const id = Number(/^\d+$/.test(text) ? text : /^(?:https?:\/\/)?(?:www\.)?anilist\.co\/anime\/(\d+)/i.exec(text)?.[1]);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) throw new AniListError('Give an AniList anime id or link', { code: 'BAD_INPUT' });
  return id;
}

async function details(variables, options) {
  const { Media: m } = await request(INFO, variables, options);
  if (!m) throw new AniListError('Not found on AniList', { status: 404, code: 'NOT_FOUND' });
  return {
    ...summary(m),
    description: plainText(m.description),
    synonyms: m.synonyms,
    studios: m.studios.nodes.map((s) => s.name),
    episodeMinutes: m.duration,
    nextEpisode: m.nextAiringEpisode
      ? { number: m.nextAiringEpisode.episode, airsAt: new Date(m.nextAiringEpisode.airingAt * 1000).toISOString() }
      : null,
    trailer: m.trailer?.site === 'youtube' ? `https://www.youtube.com/watch?v=${m.trailer.id}` : null,
    banner: m.bannerImage,
    streaming: m.externalLinks
      .filter((l) => l.type === 'STREAMING' && !l.isDisabled)
      .map((l) => ({ site: l.site, url: l.url, language: l.language })),
  };
}

/** Full details by AniList id or link. */
const info = async (idOrUrl, options) => details({ id: parseId(idOrUrl) }, options);

/** Full details by MyAnimeList id. */
async function infoByMalId(malId, options) {
  const id = Number(malId);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) throw new AniListError('Give a MyAnimeList id', { code: 'BAD_INPUT' });
  return details({ idMal: id }, options);
}

module.exports = { search, trending, info, infoByMalId, parseId, AniListError };
