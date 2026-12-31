import { App, SuggestModal } from 'obsidian';
import type { GameCandidate } from '../types';

/** Lets the user choose between several matching games. */
export class PickGameModal extends SuggestModal<GameCandidate> {
	constructor(
		app: App,
		private games: GameCandidate[],
		private onPick: (game: GameCandidate) => void,
	) {
		super(app);
		this.setPlaceholder('Choose the matching game');
	}

	getSuggestions(query: string): GameCandidate[] {
		const needle = query.toLowerCase();
		return this.games.filter((g) =>
			g.title.toLowerCase().includes(needle),
		);
	}

	renderSuggestion(game: GameCandidate, el: HTMLElement): void {
		el.createDiv({ text: game.title });
		el.createEl('small', { text: game.description });
	}

	onChooseSuggestion(game: GameCandidate): void {
		this.onPick(game);
	}
}
