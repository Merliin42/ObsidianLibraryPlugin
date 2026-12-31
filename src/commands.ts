import { Notice, TFile } from 'obsidian';
import { collect } from './collect';
import { fillFrontmatter, Frontmatter, isEmpty, parseAliases } from './fill';
import type LibraryPlugin from './main';
import type { GameCandidate } from './types';
import { PickGameModal } from './ui/pick-game';
import { searchGames } from './sources/wikipedia';

function report(error: unknown): void {
	console.error(error);
	const message = error instanceof Error ? error.message : String(error);
	new Notice(`Game lookup failed: ${message}`);
}

/** Set while a lookup runs, so two can't write to notes at once. */
export let busy = false;

/** Keeps a notice on screen for as long as the task runs. */
export async function withProgress<T>(
	task: (show: (message: string) => void) => Promise<T>,
): Promise<T> {
	busy = true;
	const notice = new Notice('⏳ Working…', 0);
	try {
		return await task((message) => notice.setMessage(`⏳ ${message}`));
	} finally {
		notice.hide();
		busy = false;
	}
}

async function fill(
	plugin: LibraryPlugin,
	file: TFile,
	game?: GameCandidate,
): Promise<void> {
	const known =
		plugin.app.metadataCache.getFileCache(file)?.frontmatter ?? {};
	const { results, warnings } = await withProgress((show) =>
		collect({
			name: file.basename,
			game,
			steamGridDbKey: plugin.settings.steamGridDbKey.trim(),
			has: (property) => !isEmpty(known[property]),
			onProgress: (pending) =>
				show(
					pending.length
						? `Querying ${pending.join(', ')}…`
						: 'Working…',
				),
		}),
	);
	let changed: string[] = [];
	await plugin.app.fileManager.processFrontMatter(
		file,
		(frontmatter: Frontmatter) => {
			changed = fillFrontmatter(
				frontmatter,
				results,
				parseAliases(plugin.settings.aliases),
			);
		},
	);
	const summary = changed.length
		? `Filled: ${changed.join(', ')}`
		: 'Nothing to fill';
	new Notice([summary, ...warnings].join('\n'), warnings.length ? 15000 : 5000);
}

/** Finds the article named after the note (French first), then fills it. */
async function importGame(
	plugin: LibraryPlugin,
	file: TFile,
): Promise<void> {
	const games = await withProgress(async (show) => {
		show(`Searching for "${file.basename}"…`);
		const french = await searchGames(file.basename, 'fr').catch(() => []);
		return french.length ? french : searchGames(file.basename, 'en');
	});
	if (games.length <= 1) {
		if (!games.length) {
			new Notice('No Wikipedia article found, trying the other sources');
		}
		await fill(plugin, file, games[0]);
	} else {
		new PickGameModal(plugin.app, games, (game) => {
			if (busy) new Notice('A lookup is already running');
			else fill(plugin, file, game).catch(report);
		}).open();
	}
}

export function registerCommands(plugin: LibraryPlugin): void {
	plugin.addCommand({
		id: 'fill-game-data',
		name: 'Fill game data',
		checkCallback: (checking: boolean) => {
			const file = plugin.app.workspace.getActiveFile();
			if (file?.extension !== 'md') return false;
			if (!checking) {
				if (busy) new Notice('A lookup is already running');
				else importGame(plugin, file).catch(report);
			}
			return true;
		},
	});
}
