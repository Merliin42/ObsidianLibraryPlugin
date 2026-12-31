/** Helpers to compare titles and read dates across sources. */

/** Lower case, without accents, punctuation or a trailing "(video game)". */
export function normalize(text: string): string {
	return plainTitle(text)
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
}

export function plainTitle(title: string): string {
	return title.replace(/\s*\([^)]*\)\s*$/, '').trim();
}

/** Strict on purpose: a missing value is better than another game's value. */
export function sameTitle(a: string, b: string): boolean {
	return normalize(a) === normalize(b);
}

const MONTHS = [
	['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'],
	['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'],
];

function month(name: string): number {
	for (const names of MONTHS) {
		const index = names.findIndex((m) => m.startsWith(name));
		if (index >= 0) return index + 1;
	}
	return 0;
}

/** The earliest full date in a French or English text, as YYYY-MM-DD. */
export function earliestDate(text: string): string | undefined {
	const plain = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
	const found: string[] = [];
	const add = (day = '', name = '', year = '') => {
		const m = month(name);
		if (m) found.push(`${year}-${String(m).padStart(2, '0')}-${day.padStart(2, '0')}`);
	};
	for (const d of plain.matchAll(/(\d{1,2})(?:er)?\s+([a-z]{3,})\.?\s+(\d{4})/g)) {
		add(d[1], d[2], d[3]);
	}
	for (const d of plain.matchAll(/([a-z]{3,})\.?\s+(\d{1,2}),\s*(\d{4})/g)) {
		add(d[2], d[1], d[3]);
	}
	return found.sort()[0];
}
