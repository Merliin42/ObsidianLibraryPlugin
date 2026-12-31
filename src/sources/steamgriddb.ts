/** Square cover art from SteamGridDB's official API (needs a free key). */
import { getJson, HttpError } from '../http';
import { sameTitle } from '../match';
import type { SourceResult } from '../types';

const API = 'https://www.steamgriddb.com/api/v2';

interface Game {
	id: number;
	name: string;
}

interface Grid {
	url: string;
	width: number;
}

export async function readCover(
	key: string,
	title: string,
	steamId?: string,
): Promise<SourceResult | undefined> {
	const get = async <T>(path: string) =>
		(
			await getJson<{ data?: T }>({
				url: `${API}${path}`,
				headers: { Authorization: `Bearer ${key}` },
			})
		).data;

	let game: Game | undefined;
	if (steamId) {
		try {
			game = await get<Game>(`/games/steam/${steamId}`);
		} catch (error) {
			// Unknown Steam id: fall back to the name search.
			if (!(error instanceof HttpError && error.status === 404)) throw error;
		}
	}
	if (!game) {
		const found = await get<Game[]>(
			`/search/autocomplete/${encodeURIComponent(title)}`,
		);
		game = found?.find((g) => sameTitle(g.name, title));
	}
	if (!game) return undefined;

	const grids = await get<Grid[]>(
		`/grids/game/${game.id}?dimensions=1024x1024,512x512&types=static&nsfw=false&humor=false`,
	);
	// Results are ranked by SteamGridDB; prefer the larger size.
	const grid = grids?.find((g) => g.width === 1024) ?? grids?.[0];
	if (!grid) return undefined;
	return {
		link: `[SteamGridDB](https://www.steamgriddb.com/game/${game.id})`,
		data: { cover: grid.url },
	};
}
