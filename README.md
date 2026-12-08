# NFL Showdown Matchup

Single-game DraftKings Showdown matchup tool. A side panel lists the upcoming week's games; each matchup shows Vegas lines and implied totals, weather, injuries, each team's top weekly scorers, and DraftKings points allowed by position with line pressure and sacks.

## Setup

```sh
npm install          # installs client and server too
npm run data:setup   # one-time: Python venv with nflreadpy + polars
npm run data         # pull nflverse data → data/nflverse/<season>/*.csv
```

Averages cover each team's last 4 games of the current season; pass `--games N` to `pipeline/export_nflverse.py` to change the window. DraftKings points allowed by position cover the last 4 weeks instead (`--defense-weeks N`), so a team with a bye in that span has fewer games. Weekly scores (Top Scorers) cover every week of the season. Re-run `npm run data` whenever new games, snap counts or injury reports are published. The server picks up new files without a restart.

## Run

```sh
npm run dev          # API on :3000, Angular on http://localhost:4200
```

The side panel lists every game of the upcoming week: the earliest week whose last game day is after today, so on the Monday night of week 13 it already shows week 14. Each game opens at `/games/<game_id>`; the home page opens the week's first game.

## Where things live

| Path | What |
|---|---|
| `pipeline/export_nflverse.py` | nflreadpy export: schedules/lines, player weekly + recent-game shares, DK points, team pace/TOP, defense, injuries |
| `server/src/` | Express API: `/api/weeks/upcoming` (the upcoming week's games), `/api/games/:id` (matchup bundle with weather) |
| `client/src/app/showdown/` | UI: side navigation of the week's games, game bar (lines, implied totals, weather), injuries, top scorers, defense |

## Tests

```sh
npm test
```
