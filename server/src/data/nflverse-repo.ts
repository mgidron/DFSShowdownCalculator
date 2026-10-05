import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parse } from 'csv-parse/sync';

import type { DefenseRow, Manifest, TeamSeason } from '../types.js';

export type Cell = string | number | null;
export type Row = Record<string, Cell>;

const NUMERIC = /^-?\d+(\.\d+)?$/;

/** Repo-root `data/` directory (same depth from src/ and dist/). */
export const DATA_DIR =
  process.env['DATA_DIR'] ??
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../data');

function readCsv(file: string): Row[] {
  if (!existsSync(file)) return [];
  return parse(readFileSync(file), {
    columns: true,
    skip_empty_lines: true,
    cast: (value: string) => (value === '' ? null : NUMERIC.test(value) ? Number(value) : value),
  }) as Row[];
}

export function num(row: Row | undefined, key: string): number | null {
  const v = row?.[key];
  return typeof v === 'number' ? v : null;
}

export function str(row: Row | undefined, key: string): string | null {
  const v = row?.[key];
  return v === null || v === undefined ? null : String(v);
}

export interface NflverseData {
  manifest: Manifest;
  schedules: Row[];
  playerSeason: Row[];
  playerWeekly: Row[];
  teamSeason: Map<string, TeamSeason>;
  defense: Map<string, DefenseRow>;
  injuries: Row[];
  playerSeasonById: Map<string, Row>;
}

let cache: { dir: string; mtimeMs: number; data: NflverseData } | null = null;

function seasonDir(): string {
  const root = path.join(DATA_DIR, 'nflverse');
  const wanted = process.env['SEASON'];
  if (wanted) return path.join(root, wanted);
  if (!existsSync(root)) throw new Error(`No nflverse data at ${root}. Run \`npm run data\`.`);
  const seasons = readdirSync(root).filter((d) => /^\d{4}$/.test(d)).sort();
  const latest = seasons.at(-1);
  if (!latest) throw new Error(`No season folders in ${root}. Run \`npm run data\`.`);
  return path.join(root, latest);
}

/** Load (or reuse) the exported CSVs. Reloads when `npm run data` rewrites the manifest. */
export function getData(): NflverseData {
  const dir = seasonDir();
  const manifestPath = path.join(dir, 'manifest.json');
  if (!existsSync(manifestPath)) throw new Error(`Missing ${manifestPath}. Run \`npm run data\`.`);
  const mtimeMs = statSync(manifestPath).mtimeMs;
  if (cache && cache.dir === dir && cache.mtimeMs === mtimeMs) return cache.data;

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Manifest;
  const playerSeason = readCsv(path.join(dir, 'player_season.csv'));
  const data: NflverseData = {
    manifest,
    schedules: readCsv(path.join(dir, 'schedules.csv')),
    playerSeason,
    playerWeekly: readCsv(path.join(dir, 'player_weekly.csv')),
    teamSeason: new Map(
      readCsv(path.join(dir, 'team_season.csv')).map((r) => [String(r['team']), r as unknown as TeamSeason]),
    ),
    defense: new Map(
      readCsv(path.join(dir, 'team_defense.csv')).map((r) => [String(r['team']), r as unknown as DefenseRow]),
    ),
    injuries: readCsv(path.join(dir, 'injuries.csv')),
    playerSeasonById: new Map(playerSeason.map((r) => [String(r['player_id']), r])),
  };
  cache = { dir, mtimeMs, data };
  return data;
}
