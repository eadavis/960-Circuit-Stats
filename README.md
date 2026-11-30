# Chess960 League Stats

A static page that reads season spreadsheets full of Lichess game links and reports stats for all games, each season, each group, each player, and each Chess960 starting position.

## How it reads your data

- One spreadsheet (.xlsx or .csv) per season. The season is named after the file.
- Each tab in a workbook is a group. A CSV counts as a single group.
- Every Lichess link on a tab is picked up, whether it is a visible URL, a hyperlink behind text, or inside a `HYPERLINK()` formula. Link shapes can vary (`lichess.org/abcd1234`, `/abcd1234/black`, 12-character ids, `/game/export/...`).
- Games are fetched from the Lichess API in the browser, in batches. Lichess rate limits are handled by waiting and retrying.
- The Chess960 position number comes from each game's `initialFen`, using the standard Scharnagl numbering (518 is the normal chess setup, `RNBQKBNR`). Numbers run 0 to 959, matching Mark Weeks' table (mark-weeks.com/cfaa/chess960/c960strt.htm).
- Fetched games are cached in the browser's localStorage so reloads do not hit Lichess again. "Clear saved data" empties the cache.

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
- `index.html`: the page and its views (Overview, Seasons, Groups, Players, Positions).
- `core.js`: position numbering, link extraction, Lichess fetching and all statistics. Used by the page and by the tests.
