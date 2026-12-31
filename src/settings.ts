import { App, PluginSettingTab, Setting } from 'obsidian';
import type LibraryPlugin from './main';

export interface LibrarySettings {
	/** Note whose properties every game should have, in order. */
	templateName: string;
	/** Personal key, required by SteamGridDB's API. */
	steamGridDbKey: string;
	/** One "Wikipedia name = vault name" pair per line. */
	aliases: string;
}

export const DEFAULT_SETTINGS: LibrarySettings = {
	templateName: 'Modèle de Jeu Vidéo',
	steamGridDbKey: '',
	aliases: [
		'PlayStation 5 = PS5',
		'PlayStation 4 = PS4',
		'Xbox Series = Xbox Series',
		'Xbox Series X et Series S = Xbox Series',
		'Xbox Series X et S = Xbox Series',
		'Xbox Series X/S = Xbox Series',
		'Xbox Series X|S = Xbox Series',
		'Microsoft Windows = PC',
		'PC = PC',
		'Windows = PC',
	].join('\n'),
};

export class LibrarySettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private plugin: LibraryPlugin,
	) {
		super(app, plugin);
	}

	display(): void {
		this.containerEl.empty();
		new Setting(this.containerEl)
			.setName('Game template')
			.setDesc('Name of the template note.')
			.addText((text) =>
				text
					.setValue(this.plugin.settings.templateName)
					.onChange(async (value) => {
						this.plugin.settings.templateName = value;
						await this.plugin.saveSettings();
					}),
			);
		new Setting(this.containerEl)
			.setName('SteamGridDB API key')
			.setDesc(
				'Needed for covers. Create one in your SteamGridDB preferences. It is stored unencrypted in the plugin folder.',
			)
			.addText((text) => {
				text.inputEl.type = 'password';
				text.setValue(this.plugin.settings.steamGridDbKey).onChange(
					async (value) => {
						this.plugin.settings.steamGridDbKey = value;
						await this.plugin.saveSettings();
					},
				);
			});
		new Setting(this.containerEl)
			.setName('Name replacements')
			.setDesc(
				'One per line: name on Wikipedia = name of your note. Applies to platforms, genres, companies and series.',
			)
			.addTextArea((area) => {
				area.inputEl.rows = 12;
				area.inputEl.cols = 40;
				area.setValue(this.plugin.settings.aliases).onChange(
					async (value) => {
						this.plugin.settings.aliases = value;
						await this.plugin.saveSettings();
					},
				);
			});
	}
}
