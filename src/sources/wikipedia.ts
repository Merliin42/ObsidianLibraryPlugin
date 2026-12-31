/**
 * French and English Wikipedia. Fields come from the article's infobox.
 * Wikidata is only used to recognise games and to find the matching article
 * and ids on other services.
 */
import { getJson } from '../http';
import { earliestDate } from '../match';
import type { GameCandidate, GameData, Lang, SourceResult } from '../types';

/** Wikimedia asks API clients to identify themselves. */
const HEADERS = {
	'Api-User-Agent':
		'ObsidianLibraryPlugin/1.1 (https://github.com/Merliin42/ObsidianLibraryPlugin)',
};
const VIDEO_GAME = 'Q7889';

interface SearchResponse {
	query?: {
		pages?: {
			title: string;
			index?: number;
			fullurl: string;
			pageprops?: { wikibase_item?: string };
		}[];
	};
}

interface Entity {
	claims?: Record<
		string,
		{ rank: string; mainsnak: { datavalue?: { value: unknown } } }[]
	>;
	descriptions?: Record<string, { value: string }>;
	sitelinks?: Record<string, { title: string }>;
}

/** What Wikidata knows about where else to find a game. */
export interface GameIds {
	steam?: string;
	metacritic?: string;
	howLongToBeat?: string;
	frTitle?: string;
	enTitle?: string;
}

async function api<T>(
	host: string,
	params: Record<string, string>,
): Promise<T> {
	const query = new URLSearchParams({ ...params, format: 'json' });
	const json = await getJson<T & { error?: { info?: string } }>({
		url: `https://${host}/w/api.php?${query.toString()}`,
		headers: HEADERS,
	});
	if (json.error) throw new Error(json.error.info ?? 'API error');
	return json;
}

async function getEntities(ids: string[]): Promise<Record<string, Entity>> {
	if (!ids.length) return {};
	const response = await api<{ entities?: Record<string, Entity> }>(
		'www.wikidata.org',
		{
			action: 'wbgetentities',
			ids: ids.join('|'),
			props: 'claims|descriptions|sitelinks',
			languages: 'fr|en',
			sitefilter: 'frwiki|enwiki',
		},
	);
	return response.entities ?? {};
}

function values(entity: Entity | undefined, property: string): unknown[] {
	const claims = entity?.claims?.[property] ?? [];
	return [...claims]
		.filter((c) => c.rank !== 'deprecated')
		.sort((a, b) => Number(b.rank === 'preferred') - Number(a.rank === 'preferred'))
		.flatMap((c) => c.mainsnak.datavalue?.value ?? []);
}

/** Articles about video games matching a name, best match first. */
export async function searchGames(
	name: string,
	lang: Lang,
): Promise<GameCandidate[]> {
	const search = await api<SearchResponse>(`${lang}.wikipedia.org`, {
		action: 'query',
		formatversion: '2',
		generator: 'search',
		gsrsearch: name,
		gsrlimit: '10',
		prop: 'pageprops|info',
		ppprop: 'wikibase_item',
		inprop: 'url',
	});
	const pages = [...(search.query?.pages ?? [])].sort(
		(a, b) => (a.index ?? 0) - (b.index ?? 0),
	);
	const entities = await getEntities(
		pages.flatMap((p) => p.pageprops?.wikibase_item ?? []),
	);
	return pages.flatMap((page) => {
		const wikidataId = page.pageprops?.wikibase_item ?? '';
		const entity = entities[wikidataId];
		const isGame =
			values(entity, 'P31').some(
				(v) => (v as { id?: string }).id === VIDEO_GAME,
			) || values(entity, 'P400').length > 0;
		if (!isGame) return [];
		const description =
			entity?.descriptions?.fr ?? entity?.descriptions?.en;
		return [
			{
				lang,
				title: page.title,
				description: description?.value ?? '',
				url: page.fullurl,
				wikidataId,
			},
		];
	});
}

export async function getIds(game: GameCandidate): Promise<GameIds> {
	const entity = (await getEntities([game.wikidataId]))[game.wikidataId];
	const first = (property: string) => {
		const value = values(entity, property)[0];
		return typeof value === 'string' ? value : undefined;
	};
	return {
		steam: first('P1733'),
		metacritic: first('P1712'),
		howLongToBeat: first('P2816'),
		frTitle: entity?.sitelinks?.frwiki?.title,
		enTitle: entity?.sitelinks?.enwiki?.title,
	};
}

/** The lines of an infobox cell: list items, line breaks or commas. */
function cellValues(cell: Element): string[] {
	const copy = cell.cloneNode(true) as Element;
	copy
		.querySelectorAll('sup, style, .reference, .mw-editsection')
		.forEach((el) => el.remove());
	copy.querySelectorAll('br, li, p, div').forEach((el) => el.before('\n'));
	const lines = (copy.textContent ?? '')
		.replace(/\([^)]*\)|\[[^\]]*\]/g, '')
		// Keep "Co., Ltd." and similar in one piece.
		.split(/\n|,(?!\s*(?:Inc|Ltd|LLC)\b)|;|·|•/)
		.map((line) => line.replace(/\s+/g, ' ').trim())
		// "PS5:" style lines introduce a group and are not values.
		.filter((line) => line && !line.endsWith(':'));
	return [...new Set(lines)];
}

const LABELS = {
	developers: /^(developpeur|developer)/,
	publishers: /^(editeur|publisher)/,
	genres: /^genre/,
	platforms: /^(plate|platform)/,
	series: /^serie/,
	releaseDate: /^(date de sortie|sortie|release)/,
} as const;

export function parseInfobox(html: string): GameData {
	const document = new DOMParser().parseFromString(html, 'text/html');
	const data: GameData = {};
	for (const row of Array.from(
		document.querySelectorAll('[class*="infobox"] tr'),
	)) {
		const header = row.querySelector(':scope > th');
		const cell = row.querySelector(':scope > td');
		if (!header || !cell) continue;
		const label = (header.textContent ?? '')
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.trim()
			.toLowerCase();
		for (const [field, pattern] of Object.entries(LABELS)) {
			const key = field as keyof typeof LABELS;
			if (data[key] || !pattern.test(label)) continue;
			if (key === 'releaseDate') {
				data.releaseDate = earliestDate(cell.textContent?.replace(/\u00a0/g, ' ') ?? '');
			} else {
				const found = cellValues(cell);
				if (found.length) data[key] = found;
			}
		}
	}
	return data;
}

export async function readArticle(
	lang: Lang,
	title: string,
): Promise<SourceResult> {
	const response = await api<{ parse?: { text: string } }>(
		`${lang}.wikipedia.org`,
		{
			action: 'parse',
			formatversion: '2',
			page: title,
			prop: 'text',
			redirects: '1',
		},
	);
	const path = encodeURIComponent(title.replace(/ /g, '_'));
	return {
		link: `[Wikipedia ${lang.toUpperCase()}](https://${lang}.wikipedia.org/wiki/${path.replace(/\(/g, '%28').replace(/\)/g, '%29')})`,
		data: parseInfobox(response.parse?.text ?? ''),
	};
}
