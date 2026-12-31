/** Writes fetched data into a note's properties without overwriting any. */
import type { GameData, SourceResult } from './types';

export type Frontmatter = Record<string, unknown>;

/** Parses one "Wikipedia name = vault name" pair per line. */
export function parseAliases(text: string): Map<string, string> {
	const aliases = new Map<string, string>();
	for (const line of text.split('\n')) {
		const [from, to] = line.split('=').map((part) => part.trim());
		if (from && to) aliases.set(from.toLowerCase(), to);
	}
	return aliases;
}

export function isEmpty(value: unknown): boolean {
	if (Array.isArray(value)) return value.every(isEmpty);
	return value === undefined || value === null || value === '';
}

/** Turns names into wikilinks, applying aliases and removing duplicates. */
function links(names: string[], aliases: Map<string, string>): string[] {
	const linked = names.map((name) => {
		const target = aliases.get(name.toLowerCase()) ?? name;
		// These characters are not allowed inside a wikilink target.
		const safe = target.replace(/[[\]|#^]/g, '').replace(/:/g, ' -');
		return `[[${safe.replace(/\s+/g, ' ').trim()}]]`;
	});
	return [...new Set(linked)];
}

/**
 * Fills empty properties and returns the names of those it changed. For each
 * one, the first result that has a value wins, and only the sources actually
 * used are added to Sources.
 */
export function fillFrontmatter(
	frontmatter: Frontmatter,
	results: SourceResult[],
	aliases: Map<string, string>,
): string[] {
	const changed: string[] = [];
	const used = new Set<string>();
	const set = <K extends keyof GameData>(
		key: string,
		field: K,
		format: (value: NonNullable<GameData[K]>) => unknown = (v) => v,
	) => {
		if (!isEmpty(frontmatter[key])) return;
		for (const { data, link } of results) {
			const raw = data[field];
			if (raw === undefined || isEmpty(raw)) continue;
			frontmatter[key] = format(raw);
			changed.push(key);
			used.add(link);
			return;
		}
	};
	const many = (names: string[]) => links(names, aliases);
	const oneOrMany = (names: string[]) => {
		const values = links(names, aliases);
		return values.length === 1 ? values[0] : values;
	};

	set('Date de sortie', 'releaseDate');
	set('Développeur', 'developers', oneOrMany);
	set('Éditeur', 'publishers', oneOrMany);
	set('Série', 'series', oneOrMany);
	set('Genre', 'genres', many);
	set('Plateforme', 'platforms', many);
	set('Couverture', 'cover');
	set('Metacritic', 'metacritic');
	set('HowLongToBeat', 'howLongToBeat');

	const current = frontmatter['Sources'];
	const sources: unknown[] = isEmpty(current)
		? []
		: Array.isArray(current)
			? current
			: [current];
	const added = [...used].filter((link) => !sources.includes(link));
	if (added.length) {
		frontmatter['Sources'] = [...sources, ...added];
		changed.push('Sources');
	}
	return changed;
}
