import { getData, num, str, type Row } from '../data/nflverse-repo.js';
import { normalizeName } from '../data/teams.js';
import type {
  GameSummary,
  HistoryRow,
  InjuryRow,
  MatchupBundle,
  PlayerRow,
  TeamBundle,
} from '../types.js';
import { getWeather } from './weather.js';

const OFFENSE_POSITIONS = new Set(['QB', 'RB', 'FB', 'WR', 'TE', 'K', 'DST']);
const POSITION_ORDER: Record<string, number> = { QB: 0, RB: 1, FB: 1, WR: 2, TE: 3, K: 4, DST: 5 };

export function toGameSummary(g: Row): GameSummary {
  const gameId = String(g['game_id']);
  return {
    gameId,
    week: num(g, 'week') ?? 0,
    gameday: str(g, 'gameday') ?? '',
    gametime: str(g, 'gametime') ?? '',
    away: String(g['away_team']),
    home: String(g['home_team']),
    spread: num(g, 'spread_line'),
    total: num(g, 'total_line'),
    awayScore: num(g, 'away_score'),
    homeScore: num(g, 'home_score'),
    stadiumId: str(g, 'stadium_id') ?? '',
    stadium: str(g, 'stadium') ?? '',
    roof: str(g, 'roof'),
  };
}

export async function buildMatchup(gameId: string): Promise<MatchupBundle | null> {
  const data = getData();
  const g = data.schedules.find((r) => r['game_id'] === gameId);
  if (!g) return null;
  const game = toGameSummary(g);
  const injuryById = new Map(data.injuries.map((r) => [String(r['player_id']), r]));

  const teamBundle = (team: string, opponent: string, isHome: boolean): TeamBundle => ({
    team,
    opponent,
    isHome,
    season: data.teamSeason.get(team) ?? null,
    players: playersFor(team, injuryById),
  });

  const injuries = injuriesFor([game.away, game.home], data.injuries);
  const history: HistoryRow[] = data.playerWeekly
    .filter((r) => r['team'] === game.away || r['team'] === game.home)
    .map((r) => ({
      playerId: String(r['player_id']),
      name: String(r['name']),
      team: String(r['team']),
      position: String(r['position']),
      week: num(r, 'week') ?? 0,
      dkPoints: num(r, 'dk_points') ?? 0,
    }));

  const played = game.homeScore !== null;
  const weather = await getWeather(game, played ? { temp: num(g, 'temp'), wind: num(g, 'wind') } : undefined);

  return {
    meta: data.manifest,
    game,
    weather,
    teams: [teamBundle(game.away, game.home, false), teamBundle(game.home, game.away, true)],
    defense: [game.away, game.home].flatMap((t) => data.defense.get(t) ?? []),
    injuries,
    history,
  };
}

function playersFor(team: string, injuryById: Map<string, Row>): PlayerRow[] {
  return getData()
    .playerSeason.filter((r) => r['current_team'] === team && OFFENSE_POSITIONS.has(String(r['position'])))
    .map((r) => toPlayerRow(r, team, injuryById))
    .sort(
      (a, b) =>
        (POSITION_ORDER[a.position] ?? 9) - (POSITION_ORDER[b.position] ?? 9) || (b.dkAvg ?? 0) - (a.dkAvg ?? 0),
    );
}

function toPlayerRow(r: Row, team: string, injuryById: Map<string, Row>): PlayerRow {
  const playerId = str(r, 'player_id');
  const games = num(r, 'games') ?? 0;
  const attempts = num(r, 'attempts') ?? 0;
  const injury = playerId ? injuryById.get(playerId) : undefined;
  return {
    playerId,
    name: str(r, 'name') ?? '?',
    team,
    position: str(r, 'position') ?? '?',
    status: str(injury, 'report_status'),
    games,
    snapPct: num(r, 'snap_pct'),
    tgtShare: num(r, 'tgt_share'),
    carShare: num(r, 'car_share'),
    catchRate: num(r, 'catch_rate'),
    ypc: num(r, 'yds_per_catch'),
    ypr: num(r, 'yds_per_rush'),
    rzTgtShare: num(r, 'rz_tgt_share'),
    rzCarShare: num(r, 'rz_car_share'),
    rzTargetsPg: num(r, 'rz_targets_pg'),
    adot: num(r, 'adot'),
    maxTouches: num(r, 'max_touches'),
    passAttempts: games ? attempts / games : 0,
    intRate: attempts ? (num(r, 'passing_interceptions') ?? 0) / attempts : null,
    passTdRate: attempts ? (num(r, 'passing_tds') ?? 0) / attempts : null,
    dkAvg: num(r, 'dk_avg'),
    dkSd: num(r, 'dk_sd'),
    sample: {
      targets: num(r, 'targets') ?? 0,
      receptions: num(r, 'receptions') ?? 0,
      recYds: num(r, 'receiving_yards') ?? 0,
      carries: num(r, 'carries') ?? 0,
      rushYds: num(r, 'rushing_yards') ?? 0,
    },
  };
}

function injuriesFor(teams: string[], nflInjuries: Row[]): InjuryRow[] {
  const out: InjuryRow[] = [];
  const seen = new Set<string>();
  for (const r of nflInjuries) {
    const team = String(r['team']);
    const status = str(r, 'report_status');
    const name = String(r['name']);
    if (!teams.includes(team) || !status || seen.has(normalizeName(name))) continue;
    if (!OFFENSE_POSITIONS.has(String(r['position']))) continue;
    seen.add(normalizeName(name));
    out.push({
      team,
      name,
      position: String(r['position']),
      status,
      injury: str(r, 'report_primary_injury'),
    });
  }
  const rank: Record<string, number> = { Out: 0, IR: 0, Doubtful: 1, Questionable: 2 };
  return out.sort((a, b) => a.team.localeCompare(b.team) || (rank[a.status] ?? 3) - (rank[b.status] ?? 3));
}
