/**
 * Steam's store endpoints. SteamDB forbids scraping and asks people to get the
 * data from Steam, so this stands in for it.
 */
import { getJson } from '../http';
import { earliestDate, sameTitle } from '../match';
import type { SourceResult } from '../types';

const STORE = 'https://store.steampowered.com';

interface AppDetails {
	success: boolean;
	data?: {
		developers?: string[];
		publishers?: string[];
		genres?: { description: string }[];
		platforms?: { windows?: boolean; mac?: boolean; linux?: boolean };
		release_date?: { date?: string };
	};
}

export async function findAppId(title: string): Promise<string | undefined> {
	const query = new URLSearchParams({ term: title, l: 'french', cc: 'FR' });
	const found = await getJson<{ items?: { id: number; name: string }[] }>({
		url: `${STORE}/api/storesearch/?${query.toString()}`,
	});
	return found.items?.find((i) => sameTitle(i.name, title))?.id.toString();
}

export async function readSteam(
	appId: string,
): Promise<SourceResult | undefined> {
	const response = await getJson<Record<string, AppDetails>>({
		url: `${STORE}/api/appdetails?appids=${appId}&l=french&cc=FR`,
	});
	const data = response[appId]?.data;
	if (!data) return undefined;
	const platforms = [
		data.platforms?.windows ? 'Windows' : '',
		data.platforms?.mac ? 'macOS' : '',
		data.platforms?.linux ? 'Linux' : '',
	].filter(Boolean);
	return {
		link: `[Steam](${STORE}/app/${appId}/)`,
		data: {
			developers: data.developers,
			publishers: data.publishers,
			genres: data.genres?.map((g) => g.description),
			platforms,
			releaseDate: earliestDate(data.release_date?.date ?? ''),
		},
	};
}
