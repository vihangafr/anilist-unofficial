#!/usr/bin/env node
'use strict';
const anilist = require('./index');

const HELP = `Usage:
  anilist-unofficial search <title> [--json]
  anilist-unofficial trending [--json]
  anilist-unofficial info <id|link> [--json]`;

const json = process.argv.includes('--json');
const [cmd, ...rest] = process.argv.slice(2).filter((a) => a !== '--json');
const text = rest.join(' ');
const line = (a) => `${a.id}  ${a.title}  (${[a.year, a.format, a.episodes && `${a.episodes} ep`].filter(Boolean).join(', ')})`;
const print = (data, format) => console.log(json ? JSON.stringify(data, null, 2) : format(data));

(async () => {
  if (cmd === 'search' && text) print(await anilist.search(text), (list) => list.map(line).join('\n') || 'Nothing found.');
  else if (cmd === 'trending') print(await anilist.trending(), (list) => list.map(line).join('\n'));
  else if (cmd === 'info' && text) {
    print(await anilist.info(text), (a) => [
      line(a), a.url, `Score: ${a.score ?? 'none'}  Genres: ${a.genres.join(', ')}`, '', a.description ?? '', '',
      ...a.streaming.map((s) => `${s.site}: ${s.url}`),
    ].join('\n').trim());
  } else {
    console.log(HELP);
    process.exitCode = cmd && cmd !== '--help' ? 1 : 0;
  }
})().catch((e) => { console.error(`Error: ${e.message}`); process.exitCode = 1; });
