import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import { parse } from 'csv-parse/sync';

import { DATA_DIR, getData, str, type Row } from './nflverse-repo.js';
import { DST_NICKNAMES, normalizeName, toNflverseTeam } from './teams.js';

export interface DkEntry {
  dkId: string;
  name: string;
  position: string;
  team: string;
  salary: number | null;
  cptSalary: number | null;
  avgPoints: number | null;
  status: string | null;
  /** nflverse player_id (or TEAM_DST) when matched. */
  playerId: string | null;
}

export interface DkSlate {
  kind: 'showdown';
  gameId: string;
  entries: DkEntry[];
  unmatched: string[];
}

interface IngestResult {
  games: { gameId: string; label: string; players: number }[];
  unmatched: { name: string; team: string }[];
}

/**
 * DraftKings Showdown exports are dropped into this folder by hand (any file name ending in .csv).
 * The newest file decides which game the app shows.
 */
export const SLATE_DIR = path.join(DATA_DIR, 'slates');

const slatesByGame = new Map<string, DkSlate>();
let latest: string | null = null;
let loadedSignature = '';

export function getSlate(gameId: string): DkSlate | null {
  refresh();
  return slatesByGame.get(gameId) ?? null;
}

export function gamesWithSalaries(): Set<string> {
  refresh();
  return new Set(slatesByGame.keys());
}

/** The game from the newest Showdown file in data/slates/ — the one the app shows. */
export function latestGameId(): string | null {
  refresh();
  return latest;
}

/** Re-read the slate folder whenever a file is added or changed, or the nflverse data is refreshed. */
function refresh(): void {
  const files = existsSync(SLATE_DIR)
    ? readdirSync(SLATE_DIR)
        .filter((f) => f.toLowerCase().endsWith('.csv'))
        .map((f) => ({ file: path.join(SLATE_DIR, f), mtimeMs: statSync(path.join(SLATE_DIR, f)).mtimeMs }))
        // Oldest first, so the newest file ends up as `latest`.
        .sort((a, b) => a.mtimeMs - b.mtimeMs)
    : [];
  const signature = [getData().manifest.generated_at, ...files.map((f) => `${f.file}:${f.mtimeMs}`)].join('|');
  if (signature === loadedSignature) return;
  loadedSignature = signature;

  slatesByGame.clear();
  latest = null;
  for (const { file } of files) {
    try {
      const result = ingest(readFileSync(file, 'utf8'));
      const unmatched = result.unmatched.map((u) => `${u.name} (${u.team})`).join(', ');
      console.log(
        `Loaded ${path.basename(file)}: ${result.games.map((g) => g.label).join(', ')}` +
          (unmatched ? ` — no nflverse stats for ${unmatched}` : ''),
      );
    } catch (err) {
      console.warn(`Skipping ${path.basename(file)}: ${err instanceof Error ? err.message : err}`);
    }
  }
}

function ingest(csv: string): IngestResult {
  const rows = parse(csv, { columns: true, skip_empty_lines: true, bom: true, trim: true }) as Record<
    string,
    string
  >[];
  if (!rows.length || !('Roster Position' in rows[0]!) || !('Game Info' in rows[0]!)) {
    throw new Error('Not a DraftKings salary export (missing "Roster Position" / "Game Info" columns).');
  }
  if (!rows.some((r) => r['Roster Position'] === 'CPT')) {
    throw new Error(
      'This is a main-slate (Classic) file. Export the Showdown salaries for the game you want broken down instead.',
    );
  }

  const data = getData();
  const nameIndex = buildNameIndex(data.playerSeason);
  const byGame = new Map<string, Map<string, DkEntry>>();
  const labels = new Map<string, string>();
  const unmatched: IngestResult['unmatched'] = [];
  const unmatchedByGame = new Map<string, string[]>();

  for (const r of rows) {
    const gameInfo = r['Game Info'] ?? '';
    const gameId = findGameId(data.schedules, gameInfo);
    if (!gameId) continue;
    labels.set(gameId, gameInfo.split(' ')[0] ?? gameId);

    const name = r['Name'] ?? '';
    const team = toNflverseTeam(r['TeamAbbrev'] ?? '');
    const position = r['Position'] ?? '';
    const salary = Number(r['Salary']) || null;
    const dkId = r['ID'] ?? '';
    const key = `${normalizeName(name)}|${team}`;

    const players = byGame.get(gameId) ?? new Map<string, DkEntry>();
    byGame.set(gameId, players);
    let entry = players.get(key);
    if (!entry) {
      const playerId = matchPlayer(nameIndex, name, team, position);
      entry = {
        dkId,
        name,
        position,
        team,
        salary: null,
        cptSalary: null,
        avgPoints: r['AvgPointsPerGame'] ? Number(r['AvgPointsPerGame']) : null,
        status: r['Status'] ? r['Status'] : null,
        playerId,
      };
      players.set(key, entry);
      const avg = entry.avgPoints ?? 0;
      if (!playerId && avg !== 0) {
        unmatched.push({ name, team });
        unmatchedByGame.set(gameId, [...(unmatchedByGame.get(gameId) ?? []), name]);
      }
    }
    // Each player is listed twice: once at the Captain price, once at the FLEX price.
    if (r['Roster Position'] === 'CPT') {
      entry.cptSalary = salary;
    } else {
      entry.salary = salary;
      entry.dkId = dkId;
    }
  }

  if (!byGame.size) throw new Error('No game in this file matches the nflverse schedule. Run `npm run data` and retry.');

  const games: IngestResult['games'] = [];
  for (const [gameId, players] of byGame) {
    slatesByGame.set(gameId, {
      kind: 'showdown',
      gameId,
      entries: [...players.values()],
      unmatched: unmatchedByGame.get(gameId) ?? [],
    });
    games.push({ gameId, label: labels.get(gameId) ?? gameId, players: players.size });
  }
  latest = games[0]!.gameId;
  return { games, unmatched };
}

/** "LAC@SEA 10/04/2026 04:25PM ET" → nflverse game_id. */
function findGameId(schedules: Row[], gameInfo: string): string | null {
  const m = /^(\w+)@(\w+)\s+(\d{2})\/(\d{2})\/(\d{4})/.exec(gameInfo);
  if (!m) return null;
  const [, away, home, mm, dd, yyyy] = m;
  const away_ = toNflverseTeam(away!);
  const home_ = toNflverseTeam(home!);
  const date = `${yyyy}-${mm}-${dd}`;
  const game =
    schedules.find((g) => g['away_team'] === away_ && g['home_team'] === home_ && g['gameday'] === date) ??
    schedules.find((g) => g['away_team'] === away_ && g['home_team'] === home_);
  return str(game, 'game_id');
}

type NameIndex = Map<string, Row[]>;

function buildNameIndex(playerSeason: Row[]): NameIndex {
  const index: NameIndex = new Map();
  for (const r of playerSeason) {
    const key = normalizeName(String(r['name'] ?? ''));
    index.set(key, [...(index.get(key) ?? []), r]);
  }
  return index;
}

function matchPlayer(index: NameIndex, name: string, team: string, position: string): string | null {
  if (position === 'DST') {
    const dstTeam = DST_NICKNAMES[name.trim().toLowerCase()] ?? team;
    return `${dstTeam}_DST`;
  }
  const candidates = index.get(normalizeName(name)) ?? [];
  const sameTeam = candidates.filter((c) => c['current_team'] === team);
  const pick = sameTeam.length === 1 ? sameTeam[0] : candidates.length === 1 ? candidates[0] : undefined;
  return pick ? str(pick, 'player_id') : null;
}
