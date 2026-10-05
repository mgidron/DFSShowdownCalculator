import { gamesWithSalaries, getSlate, type DkEntry } from '../data/dk-salaries.js';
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

function toGameSummary(g: Row, dkGames: Set<string>): GameSummary {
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
    hasDkSalaries: dkGames.has(gameId),
  };
}

export async function buildMatchup(gameId: string): Promise<MatchupBundle | null> {
  const data = getData();
  const g = data.schedules.find((r) => r['game_id'] === gameId);
  if (!g) return null;
  const game = toGameSummary(g, gamesWithSalaries());
  const slate = getSlate(gameId);
  const injuryById = new Map(data.injuries.map((r) => [String(r['player_id']), r]));

  const teamBundle = (team: string, opponent: string, isHome: boolean): TeamBundle => ({
    team,
    opponent,
    isHome,
    season: data.teamSeason.get(team) ?? null,
    players: playersFor(team, slate?.entries ?? null, injuryById),
  });

  const injuries = injuriesFor([game.away, game.home], slate?.entries ?? null, data.injuries);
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
    dk: { kind: slate?.kind ?? null, unmatched: slate?.unmatched ?? [] },
  };
}

function playersFor(team: string, dkEntries: DkEntry[] | null, injuryById: Map<string, Row>): PlayerRow[] {
  const { playerSeason, playerSeasonById } = getData();
  let rows: PlayerRow[];

  if (dkEntries) {
    rows = dkEntries
      .filter((e) => e.team === team)
      .map((e) => toPlayerRow(e.playerId ? playerSeasonById.get(e.playerId) : undefined, e, team, injuryById));
    // Classic slates have no kickers; add the team's kicker from nflverse so the game total is complete.
    if (!rows.some((p) => p.position === 'K')) {
      const kicker = playerSeason.find((r) => r['current_team'] === team && r['position'] === 'K');
      if (kicker) rows.push(toPlayerRow(kicker, null, team, injuryById));
    }
  } else {
    rows = playerSeason
      .filter((r) => r['current_team'] === team && OFFENSE_POSITIONS.has(String(r['position'])))
      .map((r) => toPlayerRow(r, null, team, injuryById));
  }

  return rows.sort(
    (a, b) =>
      (POSITION_ORDER[a.position] ?? 9) - (POSITION_ORDER[b.position] ?? 9) ||
      (b.salary ?? 0) - (a.salary ?? 0) ||
      (b.dkAvg ?? 0) - (a.dkAvg ?? 0),
  );
}

function toPlayerRow(r: Row | undefined, dk: DkEntry | null, team: string, injuryById: Map<string, Row>): PlayerRow {
  const playerId = str(r, 'player_id') ?? dk?.playerId ?? null;
  const games = num(r, 'games') ?? 0;
  const attempts = num(r, 'attempts') ?? 0;
  const injury = playerId ? injuryById.get(playerId) : undefined;
  return {
    playerId,
    dkId: dk?.dkId ?? null,
    name: dk?.name ?? str(r, 'name') ?? '?',
    team,
    position: dk?.position ?? str(r, 'position') ?? '?',
    salary: dk?.salary ?? null,
    cptSalary: dk?.cptSalary ?? null,
    status: dk ? dk.status : str(injury, 'report_status'),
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
    dkAvg: num(r, 'dk_avg'),
    dkSd: num(r, 'dk_sd'),
    dkAvgFromSite: dk?.avgPoints ?? null,
    sample: {
      targets: num(r, 'targets') ?? 0,
      receptions: num(r, 'receptions') ?? 0,
      recYds: num(r, 'receiving_yards') ?? 0,
      carries: num(r, 'carries') ?? 0,
      rushYds: num(r, 'rushing_yards') ?? 0,
      prevTargets: num(r, 'prev_targets') ?? 0,
      prevReceptions: num(r, 'prev_receptions') ?? 0,
      prevRecYds: num(r, 'prev_rec_yds') ?? 0,
      prevCarries: num(r, 'prev_carries') ?? 0,
      prevRushYds: num(r, 'prev_rush_yds') ?? 0,
    },
  };
}

function injuriesFor(teams: string[], dkEntries: DkEntry[] | null, nflInjuries: Row[]): InjuryRow[] {
  const out: InjuryRow[] = [];
  const seen = new Set<string>();
  for (const e of dkEntries ?? []) {
    if (!teams.includes(e.team) || !e.status) continue;
    seen.add(normalizeName(e.name));
    out.push({ team: e.team, name: e.name, position: e.position, status: e.status, injury: null, source: 'draftkings' });
  }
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
      source: 'nflverse',
    });
  }
  const rank: Record<string, number> = { OUT: 0, Out: 0, IR: 0, D: 1, Doubtful: 1, Q: 2, Questionable: 2 };
  return out.sort((a, b) => a.team.localeCompare(b.team) || (rank[a.status] ?? 3) - (rank[b.status] ?? 3));
}
