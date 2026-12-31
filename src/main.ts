import { Plugin } from 'obsidian';
import { registerCommands } from './commands';
import {
	DEFAULT_SETTINGS,
	LibrarySettings,
	LibrarySettingTab,
} from './settings';
import { registerUpdateAll } from './update-all';

export default class LibraryPlugin extends Plugin {
	settings!: LibrarySettings;

	async onload() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			(await this.loadData()) as Partial<LibrarySettings>,
		);
		registerCommands(this);
		registerUpdateAll(this);
		this.addSettingTab(new LibrarySettingTab(this.app, this));
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
