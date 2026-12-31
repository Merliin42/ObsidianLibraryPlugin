/** Reapplies the template to every game note and fills the blanks. */
import { App, Modal, Notice, TFile } from 'obsidian';
import { collect } from './collect';
import { busy, withProgress } from './commands';
import { fillFrontmatter, Frontmatter, isEmpty, parseAliases } from './fill';
import type LibraryPlugin from './main';
import { sameTitle } from './match';
import { searchGames } from './sources/wikipedia';
import type { GameCandidate, Lang } from './types';

/** Properties a lookup can fill: if none is blank, the web is not queried. */
const FILLABLE = [
	'Date de sortie',
	'Développeur',
	'Éditeur',
	'Série',
	'Genre',
	'Plateforme',
	'Couverture',
	'Metacritic',
	'HowLongToBeat',
];
/** Pause between two lookups, to go easy on the sites. */
const DELAY_MS = 1500;

let stopRequested = false;

/** Puts properties in the template's order, adding the missing ones. */
export function applyTemplate(note: Frontmatter, template: Frontmatter): void {
	const previous = { ...note };
	for (const key of Object.keys(note)) delete note[key];
	for (const [key, value] of Object.entries(template)) {
		note[key] = isEmpty(previous[key]) ? (value ?? null) : previous[key];
	}
	// Properties the template doesn't know are kept, after the others.
	for (const [key, value] of Object.entries(previous)) {
		if (!(key in note)) note[key] = value;
	}
}

/**
 * The article for a note, without asking: the one already cited in Sources,
 * else the only one with the same title. "ambiguous" means a human must choose.
 */
export async function findArticle(
	name: string,
	sources: unknown,
): Promise<GameCandidate | 'ambiguous' | undefined> {
	const cited = /https:\/\/(fr|en)\.wikipedia\.org\/wiki\/([^)\s"]+)/.exec(
		JSON.stringify(sources ?? ''),
	);
	if (cited) {
		const title = decodeURIComponent(cited[2] ?? '').replace(/_/g, ' ');
		const found = await searchGames(title, cited[1] as Lang);
		const match = found.find((g) => g.title === title);
		if (match) return match;
	}
	let any = false;
	for (const lang of ['fr', 'en'] as const) {
		const found = await searchGames(name, lang);
		const exact = found.filter((g) => sameTitle(g.title, name));
		if (exact.length === 1) return exact[0];
		any ||= found.length > 0;
	}
	return any ? 'ambiguous' : undefined;
}

/** Updates one note and returns what the user should know about it. */
async function updateNote(
	plugin: LibraryPlugin,
	file: TFile,
	template: Frontmatter,
): Promise<string[]> {
	let note: Frontmatter = {};
	await plugin.app.fileManager.processFrontMatter(
		file,
		(frontmatter: Frontmatter) => {
			applyTemplate(frontmatter, template);
			note = { ...frontmatter };
		},
	);
	if (FILLABLE.every((key) => !(key in note) || !isEmpty(note[key]))) {
		return [];
	}

	const game = await findArticle(file.basename, note['Sources']);
	if (game === 'ambiguous') {
		return ['not filled, no certain match: run "Fill game data" on it'];
	}
	const { results, warnings } = await collect({
		name: file.basename,
		game,
		steamGridDbKey: plugin.settings.steamGridDbKey.trim(),
		has: (property) => !isEmpty(note[property]),
		onProgress: () => {},
	});
	await plugin.app.fileManager.processFrontMatter(
		file,
		(frontmatter: Frontmatter) => {
			fillFrontmatter(
				frontmatter,
				results,
				parseAliases(plugin.settings.aliases),
			);
		},
	);
	return warnings;
}

class ConfirmModal extends Modal {
	constructor(
		app: App,
		private count: number,
		private onConfirm: () => void,
	) {
		super(app);
	}

	onOpen(): void {
		this.setTitle(`Update ${this.count} game notes?`);
		this.contentEl.createEl('p', {
			text: 'Properties will be reordered and blanks filled. Back up your vault first.',
		});
		const button = this.contentEl.createEl('button', { text: 'Update' });
		button.addEventListener('click', () => {
			this.close();
			this.onConfirm();
		});
	}
}

class ReportModal extends Modal {
	constructor(
		app: App,
		private summary: string,
		private lines: string[],
	) {
		super(app);
	}

	onOpen(): void {
		this.setTitle(this.summary);
		const list = this.contentEl.createEl('ul');
		for (const line of this.lines) list.createEl('li', { text: line });
	}
}

async function updateAll(
	plugin: LibraryPlugin,
	files: TFile[],
	template: Frontmatter,
): Promise<void> {
	stopRequested = false;
	const lines: string[] = [];
	let done = 0;
	await withProgress(async (show) => {
		for (const file of files) {
			if (stopRequested) break;
			show(`${done + 1}/${files.length}: ${file.basename}`);
			try {
				const notes = await updateNote(plugin, file, template);
				lines.push(...notes.map((n) => `${file.basename}: ${n}`));
			} catch (error) {
				console.error(file.path, error);
				const reason = error instanceof Error ? error.message : String(error);
				lines.push(`${file.basename}: ${reason}`);
			}
			done++;
			await new Promise((resolve) => window.setTimeout(resolve, DELAY_MS));
		}
	});
	new ReportModal(plugin.app, `${done}/${files.length} notes processed`, lines).open();
}

/** Finds the template and the game notes, then asks before changing them. */
function start(plugin: LibraryPlugin): void {
	const { metadataCache, vault } = plugin.app;
	const templateFile = metadataCache.getFirstLinkpathDest(
		plugin.settings.templateName,
		'',
	);
	const template =
		templateFile && metadataCache.getFileCache(templateFile)?.frontmatter;
	if (!templateFile || !template?.['base']) {
		new Notice(
			`Template "${plugin.settings.templateName}" not found, or it has no "base" property`,
		);
		return;
	}
	// A game note is one that belongs to the same base as the template.
	const files = vault.getMarkdownFiles().filter(
		(file) =>
			file.path !== templateFile.path &&
			metadataCache.getFileCache(file)?.frontmatter?.['base'] ===
				template['base'],
	);
	new ConfirmModal(plugin.app, files.length, () => {
		if (busy) new Notice('A lookup is already running');
		else void updateAll(plugin, files, { ...template });
	}).open();
}

export function registerUpdateAll(plugin: LibraryPlugin): void {
	plugin.addCommand({
		id: 'update-all-games',
		name: 'Update all games from template',
		callback: () => start(plugin),
	});
	plugin.addCommand({
		id: 'stop-update-all',
		name: 'Stop updating all games',
		callback: () => {
			stopRequested = true;
		},
	});
}
