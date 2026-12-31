/** Metascore from the structured data embedded in a Metacritic game page. */
import { getText, HttpError } from '../http';
import { normalize, sameTitle } from '../match';
import type { SourceResult } from '../types';

interface LdJson {
	name?: string;
	aggregateRating?: { ratingValue?: number | string };
}

export function parseMetascore(
	html: string,
): { name: string; score: number } | undefined {
	const document = new DOMParser().parseFromString(html, 'text/html');
	for (const script of Array.from(
		document.querySelectorAll('script[type="application/ld+json"]'),
	)) {
		try {
			const json = JSON.parse(script.textContent ?? '') as LdJson;
			const score = Number(json.aggregateRating?.ratingValue);
			if (score > 0 && score <= 100) {
				return { name: json.name ?? '', score: Math.round(score) };
			}
		} catch {
			// Not the block we want.
		}
	}
	return undefined;
}

export async function readMetacritic(
	title: string,
	knownPath?: string,
): Promise<SourceResult | undefined> {
	const slug = normalize(title.replace(/['’]/g, '')).replace(/ /g, '-');
	const path = (knownPath ?? `game/${slug}`).replace(/^\/|\/$/g, '');
	const url = `https://www.metacritic.com/${path}/`;
	let html: string;
	try {
		html = await getText({ url });
	} catch (error) {
		if (error instanceof HttpError && error.status === 404) return undefined;
		throw error;
	}
	const found = parseMetascore(html);
	// A guessed address could lead to another game.
	if (!found || (!knownPath && !sameTitle(found.name, title))) return undefined;
	return {
		link: `[Metacritic](${url})`,
		data: { metacritic: found.score },
	};
}
