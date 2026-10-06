# NFL Showdown Projection

Single-game DraftKings Showdown calculator: Vegas lines → expected plays → market share → volume → DK points, with editable inputs and side-by-side game-flow scenarios. The model is described in [docs/model-notes.md](docs/model-notes.md).

## Setup

```sh
npm install          # installs client and server too
npm run data:setup   # one-time: Python venv with nflreadpy + polars
npm run data         # pull nflverse data → data/nflverse/<season>/*.csv
```

Averages cover each team's last 4 games of the current season; pass `--games N` to `pipeline/export_nflverse.py` to change the window. Re-run `npm run data` whenever new games, snap counts or injury reports are published. The server picks up new files without a restart.

## Run

```sh
npm run dev          # API on :3000, Angular on http://localhost:4200
```

The app breaks down one Showdown at a time. Export the Showdown contest's salaries from DraftKings (`DKSalaries.csv`) and put the file in `data/slates/` (any name ending in `.csv`), then reload the page. The newest file in that folder is the game shown; older files can stay. Main-slate (Classic) exports are skipped with a warning in the server log.

## Where things live

| Path | What |
|---|---|
| `pipeline/export_nflverse.py` | nflreadpy export: schedules/lines, player weekly + recent-game shares, DK points, team pace/TOP, defense, injuries |
| `server/src/` | Express API: `/api/current` (game from the newest file in `data/slates/`), `/api/games/:id` (matchup bundle with weather) |
| `client/src/app/projection/engine.ts` | Pure projection engine (tested in `engine.spec.ts`, including the original Google Sheet's numbers) |
| `client/src/app/showdown/` | UI: game bar, scenarios, injuries, stacks, projection table with editable shares, defense |

## Tests

```sh
npm test
```
