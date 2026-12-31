# Videogame Library

Fills the empty properties of a videogame note from web sources.

## Use

1. Create a note named after the game.
2. Insert your game template.
3. Run **Fill game data** from the command palette, and choose the game if asked.
4. Set **État**.

Existing values are never replaced.

## Sources

| Properties | Source, in order |
| --- | --- |
| Date de sortie, Développeur, Éditeur, Genre, Plateforme | Wikipedia FR, then Wikipedia EN, then Steam |
| Série | Wikipedia FR, then Wikipedia EN |
| Couverture | SteamGridDB, 1024x1024 or 512x512 (needs an API key, see settings) |
| Metacritic | Metacritic |
| HowLongToBeat | HowLongToBeat, Main + Extra, rounded to the hour |

Steam replaces SteamDB, which has no API and forbids scraping. Metacritic and HowLongToBeat have no public API, so these two can stop working when the sites change, and their terms may limit automated access.

## Network use

The command sends the game's name or ids to fr/en.wikipedia.org, www.wikidata.org (to identify the game), store.steampowered.com, www.steamgriddb.com (with your key), www.metacritic.com and howlongtobeat.com. Nothing else from your vault is sent.

## Install

Run `npm install` and `npm run build`, then copy `main.js` and `manifest.json` to `<Vault>/.obsidian/plugins/videogame-library/`.
