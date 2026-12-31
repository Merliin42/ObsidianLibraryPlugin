/** A game article found on Wikipedia. */
export interface GameCandidate {
	lang: Lang;
	title: string;
	description: string;
	url: string;
	wikidataId: string;
}

export type Lang = 'fr' | 'en';

/** Values a source can provide, independent of how the vault names them. */
export interface GameData {
	releaseDate?: string;
	developers?: string[];
	publishers?: string[];
	genres?: string[];
	platforms?: string[];
	series?: string[];
	cover?: string;
	metacritic?: number;
	howLongToBeat?: number;
}

/** What one source returned, and the link to cite if any of it is used. */
export interface SourceResult {
	link: string;
	data: GameData;
}
