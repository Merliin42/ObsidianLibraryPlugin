/**
 * "Main + Extra" time from HowLongToBeat. There is no public API: this follows
 * the site's own search, which changes often. If the site answers with a bot
 * check, the lookup fails and the field stays empty.
 */
import { getJson } from '../http';
import { sameTitle } from '../match';
import type { SourceResult } from '../types';

const SITE = 'https://howlongtobeat.com';
const SEARCH = `${SITE}/api/search/site`;

interface Entry {
	game_id: number;
	game_name: string;
	comp_plus: number;
}

function payload(title: string) {
	return {
		searchType: 'games',
		searchTerms: title.split(' '),
		searchPage: 1,
		size: 20,
		searchOptions: {
			games: {
				userId: 0,
				platform: { mode: 'include', values: [] },
				sortCategory: 'popular',
				rangeCategory: 'main',
				rangeTime: { min: null, max: null },
				gameplay: { perspective: '', flow: '', genre: '', difficulty: '' },
				rangeYear: { min: '', max: '' },
				modifier: '',
			},
			users: { sortCategory: 'postcount' },
			lists: { sortCategory: 'follows' },
			filter: '',
			sort: 0,
			randomizer: 0,
		},
		useCache: true,
	};
}

export async function readHowLongToBeat(
	title: string,
	knownId?: string,
): Promise<SourceResult | undefined> {
	const { token } = await getJson<{ token?: string }>({
		url: `${SEARCH}/init?t=${Date.now()}`,
		headers: { Referer: SITE },
	});
	if (!token) throw new Error('no search token');
	const found = await getJson<{ data?: Entry[] }>({
		url: SEARCH,
		method: 'POST',
		contentType: 'application/json',
		headers: { Referer: SITE, Origin: SITE, 'x-auth-token': token },
		body: JSON.stringify(payload(title)),
	});
	const entry =
		found.data?.find((g) => String(g.game_id) === knownId) ??
		found.data?.find((g) => sameTitle(g.game_name, title));
	// Times are in seconds; zero means nobody has reported one.
	if (!entry?.comp_plus) return undefined;
	return {
		link: `[HowLongToBeat](${SITE}/game/${entry.game_id})`,
		data: { howLongToBeat: Math.round(entry.comp_plus / 3600) },
	};
}
