# @vihangayt_npm/anilist-unofficial

Unofficial anime client for AniList, for Node.js 18+. No API key, no login, zero dependencies.

```bash
npm i @vihangayt_npm/anilist-unofficial
```

```js
const anilist = require('@vihangayt_npm/anilist-unofficial');

const results = await anilist.search('frieren');
const anime = await anilist.info(results[0].id);
console.log(anime.title, anime.score, anime.streaming);
```

## Functions

| Function | Returns |
| --- | --- |
| `search(title, options)` | matching anime: titles, year, format, episodes, score, genres, image |
| `trending(options)` | anime that are popular right now |
| `info(idOrUrl)` | the same plus description, studios, next episode, trailer and official streaming links |
| `infoByMalId(malId)` | the same, by MyAnimeList id |
| `parseId(input)` | the id from an AniList link |

Options: `page`, `limit` (1 to 50, default 10) and `timeout` (ms). Adult titles are left out of `search` and `trending`.

Errors are `AniListError` with a `code` (`BAD_INPUT`, `NOT_FOUND`, `RATE_LIMITED`, `NETWORK`, `TIMEOUT`, `HTTP`, `BAD_RESPONSE`), and `retryAfter` in seconds when the rate limit is reached.

## Command line

```bash
npx @vihangayt_npm/anilist-unofficial search frieren
```

```bash
npx @vihangayt_npm/anilist-unofficial info 154587
```

## Notes

- Not made or supported by AniList. It uses the official [AniList API](https://docs.anilist.co/).
- Requests are sent at least 2 seconds apart, because AniList currently allows 30 per minute.
- AniList's [terms](https://docs.anilist.co/guide/terms-of-use) apply to you too: no mass collection of data, no competing anime list or tracker service, and a license for commercial use above $150 of revenue per month.

## Links

- GitHub: [vihangafr/anilist-unofficial](https://github.com/vihangafr/anilist-unofficial)
- Website: [vihangayt.com](https://vihangayt.com)

MIT licensed.
