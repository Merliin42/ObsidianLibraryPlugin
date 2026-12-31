/** Queries the sources in order of preference. */
import { plainTitle } from './match';
import { readHowLongToBeat } from './sources/howlongtobeat';
import { readMetacritic } from './sources/metacritic';
import { findAppId, readSteam } from './sources/steam';
import { readCover } from './sources/steamgriddb';
import { GameIds, getIds, readArticle } from './sources/wikipedia';
import type { GameCandidate, GameData, SourceResult } from './types';

export interface CollectOptions {
	/** The note's name, used when Wikipedia has no article. */
	name: string;
	game?: GameCandidate;
	steamGridDbKey: string;
	/** Whether the note already has a value, to skip needless requests. */
	has: (property: string) => boolean;
	/** Called with the sources still being queried, each time that changes. */
	onProgress: (pending: string[]) => void;
}

export interface Collected {
	/** Ordered by preference: the first value found for a field wins. */
	results: SourceResult[];
	warnings: string[];
}

/** Steam can stand in for these; it has nothing about series. */
const BASE_FIELDS = [
	'releaseDate',
	'developers',
	'publishers',
	'genres',
	'platforms',
] as const;

function missing(
	results: SourceResult[],
	fields: readonly (keyof GameData)[],
): boolean {
	return fields.some((field) =>
		results.every((r) => {
			const value = r.data[field];
			return Array.isArray(value) ? !value.length : !value;
		}),
	);
}

export async function collect(options: CollectOptions): Promise<Collected> {
	const { game, name, has } = options;
	const results: SourceResult[] = [];
	const warnings: string[] = [];

	const pending: string[] = [];

	/** One source failing must not stop the others. */
	const attempt = async <T>(
		source: string,
		task: () => Promise<T>,
	): Promise<T | undefined> => {
		pending.push(source);
		options.onProgress(pending);
		try {
			return await task();
		} catch (error) {
			console.error(source, error);
			const reason = error instanceof Error ? error.message : String(error);
			warnings.push(`${source}: ${reason}`);
			return undefined;
		} finally {
			pending.splice(pending.indexOf(source), 1);
			options.onProgress(pending);
		}
	};
	const add = (result: SourceResult | undefined) => {
		if (result) results.push(result);
	};

	const ids: GameIds =
		(game && (await attempt('Wikidata', () => getIds(game)))) ?? {};
	const frTitle = game?.lang === 'fr' ? game.title : ids.frTitle;
	const enTitle = game?.lang === 'en' ? game.title : ids.enTitle;

	if (frTitle) {
		add(await attempt('Wikipedia FR', () => readArticle('fr', frTitle)));
	}
	if (enTitle && missing(results, [...BASE_FIELDS, 'series'])) {
		add(await attempt('Wikipedia EN', () => readArticle('en', enTitle)));
	}

	// Other services mostly list games under their English title.
	const title = plainTitle(enTitle ?? frTitle ?? name);
	let steamId = ids.steam;
	if (missing(results, BASE_FIELDS)) {
		steamId ??= await attempt('Steam', () => findAppId(title));
		if (steamId) {
			const id = steamId;
			add(await attempt('Steam', () => readSteam(id)));
		}
	}

	const extras: Promise<SourceResult | undefined>[] = [];
	if (!has('Couverture')) {
		if (options.steamGridDbKey) {
			extras.push(
				attempt('SteamGridDB', () =>
					readCover(options.steamGridDbKey, title, steamId),
				),
			);
		} else {
			warnings.push('SteamGridDB: add your API key in the plugin settings');
		}
	}
	if (!has('Metacritic')) {
		extras.push(
			attempt('Metacritic', () => readMetacritic(title, ids.metacritic)),
		);
	}
	if (!has('HowLongToBeat')) {
		extras.push(
			attempt('HowLongToBeat', () =>
				readHowLongToBeat(title, ids.howLongToBeat),
			),
		);
	}
	(await Promise.all(extras)).forEach(add);

	return { results, warnings };
}
