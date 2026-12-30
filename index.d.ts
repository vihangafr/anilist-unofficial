export interface Anime {
  id: number; malId: number | null; title: string;
  titles: { english: string | null; romaji: string | null; native: string | null };
  format: string | null; status: string | null; episodes: number | null;
  season: string | null; year: number | null; startDate: string | null;
  score: number | null; genres: string[]; image: string | null; url: string;
}
export interface AnimeInfo extends Anime {
  description: string | null; synonyms: string[]; studios: string[]; episodeMinutes: number | null;
  nextEpisode: { number: number; airsAt: string } | null;
  trailer: string | null; banner: string | null;
  streaming: { site: string; url: string; language: string | null }[];
}
export interface Options { timeout?: number }
export interface ListOptions extends Options { page?: number; limit?: number }

export class AniListError extends Error {
  status?: number;
  code: 'BAD_INPUT' | 'NOT_FOUND' | 'RATE_LIMITED' | 'NETWORK' | 'TIMEOUT' | 'HTTP' | 'BAD_RESPONSE';
  retryAfter?: number;
}
export function search(title: string, options?: ListOptions): Promise<Anime[]>;
export function trending(options?: ListOptions): Promise<Anime[]>;
export function info(idOrUrl: number | string, options?: Options): Promise<AnimeInfo>;
export function infoByMalId(malId: number | string, options?: Options): Promise<AnimeInfo>;
export function parseId(input: number | string): number;
