# Chess960 League Stats

A static page that reads season spreadsheets full of Lichess game links and reports stats for all games, each season, each group, each player, and each Chess960 starting position.

## How it reads your data

- One spreadsheet (.xlsx or .csv) per season. The season is named after the file.
- Each tab in a workbook is a group. A CSV counts as a single group.
- Every Lichess link on a tab is picked up, whether it is a visible URL, a hyperlink behind text, or inside a `HYPERLINK()` formula. Link shapes can vary (`lichess.org/abcd1234`, `/abcd1234/black`, 12-character ids, `/game/export/...`).
- Games are fetched from the Lichess API in the browser, in batches. Lichess rate limits are handled by waiting and retrying.
- The Chess960 position number comes from each game's `initialFen`, using the standard Scharnagl numbering (518 is the normal chess setup, `RNBQKBNR`). Numbers run 0 to 959, matching Mark Weeks' table (mark-weeks.com/cfaa/chess960/c960strt.htm).
- Fetched games are cached in the browser's localStorage so reloads do not hit Lichess again. "Clear saved data" empties the cache.

Results bars in the tables (and the Overview) show the counts and percentages when you hover over them. In the Positions table, the Results column sorts by White's win rate (or by the chosen player's win rate).

Position 518 (the normal chess starting setup) is not used by the league, so it is left off the grid and not required when checking which positions have been played, which makes 959 positions in all. If a game ever does start from 518, the status line says so and the game is not counted in the position stats.

Seasons are listed in numeric order (Season 2 before Season 10), taken from the first number in the file name. Groups are listed M first, then CM, then the rest alphabetically. White Win Rate is the share of finished games that White won, with draws not counted as wins.

The Players and Positions tabs each have a "Choose a player" box: type part of a name, pick from the suggestions, and only names that appear in the data are accepted. On Players it opens that player's details. On Positions it limits the grid, totals and table to that player's games, and the table's results bars show their own wins, draws and losses.

Games that are aborted or unfinished are left out of the stats. Games that do not start from a Chess960 position are counted but have no position number, and the status line says how many there are.

## Sharing the stats with everyone

The site shows whatever is in `data.json` in the repository, so visitors need no login and no spreadsheets. To update it:

1. Open the site on your computer (see "Run it locally") and expand "Update the data".
2. Choose the spreadsheet(s) for the season(s) that changed. A season you upload replaces the saved one with the same file name, and other seasons stay.
3. Click "Download data.json".
4. Replace `data.json` in the repository with the new file and commit. GitHub Pages republishes in a minute or two.

Fetched games are stored in `data.json`, so visitors never contact Lichess.

## Run it locally

Lichess blocks nothing by origin, but browsers will not let a page opened as `file://` reach it, so serve the folder:

```
cd chess960-stats
python3 -m http.server 8000
# open http://localhost:8000
```

"Try sample data" works without any network access.

## Tests

```
node --test tests/core.test.js
```

The tests cover position numbering for all 960 setups, link extraction, batching and retry, and the statistics.

## Publish on GitHub Pages

1. Push this folder to a repository (`index.html`, `core.js`, `tests/`, this README).
2. In the repository, open Settings, then Pages.
3. Under Build and deployment, choose "Deploy from a branch", pick `main` and `/ (root)`, and save.
4. The site appears at `https://<user>.github.io/<repo>/`.

The spreadsheet library (SheetJS) loads from cdnjs. Spreadsheets are read in the visitor's browser and are never uploaded anywhere.

## Files

- `data.json`: the saved league data that visitors see (you create it with the Download button).
- `index.html`: the page and its views (Overview, Seasons with expandable groups, Players, Positions).
- `core.js`: position numbering, link extraction, Lichess fetching and all statistics. Used by the page and by the tests.

## Castling stats

The Overview tab has a Castling card, worked out from each game's move list (fetched from Lichess along with the game).

- **On move 1:** White's first move or Black's first move is a castle. Rows are split by side and by `O-O` or `O-O-O` (`0-0` and `0-0-0` spellings are read the same way), plus a row for either side.
- **Longest castles:** the starting position has rooks on both corner files and the king next to one of them (`R K _ _ _ _ _ R` or `R _ _ _ _ _ K R`, 36 of the 959 positions), and the king castles toward the other rook: `O-O` when the king started on b, `O-O-O` when it started on g. Any move in the game counts. Shares are out of games that started from such a position.
- Click a row to list the games, with the position number and which castling happened (and on which move).
- Only finished games with a move list are counted. `data.json` stores just each side's first castle (ply and direction), not the full move list. Games saved before this feature have no move data, so upload those seasons again once to add it.
