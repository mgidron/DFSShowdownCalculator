// API contract shared with the client (mirrored in client/src/app/api/api.models.ts).

export interface LeagueAverages {
  tds_per_point: number;
  pass_td_share: number;
  /** Passing TDs ÷ pass attempts, 0–1. Missing from exports made before this stat was added. */
  pass_td_rate?: number;
  int_rate: number;
  points_pg: number;
  sack_rate: number;
  sec_per_play: number;
  /** League rates by position over the recent-games window: catch_rate (0–100), ypc, ypr. */
  efficiency?: Record<string, Partial<Record<'catch_rate' | 'ypc' | 'ypr', number>>>;
}

export interface Manifest {
  season: number;
  through_week: number;
  /** Averages cover each team's most recent N games of the season. */
  window_games?: number;
  /** Weeks covered by points allowed by position. */
  defense_from_week?: number;
  defense_through_week?: number;
  injury_week: number;
  generated_at: string;
  league: LeagueAverages;
}

export interface GameSummary {
  gameId: string;
  week: number;
  gameday: string;
  gametime: string;
  away: string;
  home: string;
  /** nflverse convention: positive = home team favored by this many points. */
  spread: number | null;
  total: number | null;
  awayScore: number | null;
  homeScore: number | null;
  stadiumId: string;
  stadium: string;
  roof: string | null;
}

export interface Weather {
  indoor: boolean;
  roof: string;
  location: string;
  /** Kickoff hour in local stadium time, e.g. "2026-10-04T13:00". */
  time: string | null;
  tempF: number | null;
  windMph: number | null;
  windGustMph: number | null;
  windDir: string | null;
  /** Highest chance of rain in any hour from kickoff to the end of the game (≈3 hours), 0–100. */
  rainChancePct: number | null;
  /** Expected rain over the game, inches. */
  rainInches: number | null;
  /** Roughest sky condition from kickoff to the end of the game (forecasts only). */
  condition: WeatherCondition | null;
  /** Kickoff is after dark (forecasts only). */
  night: boolean;
  source: 'forecast' | 'final' | 'none';
}

export type WeatherCondition = 'clear' | 'partly-cloudy' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';

export interface TeamSeason {
  team: string;
  games: number;
  plays_pg: number;
  pass_pct: number;
  top_min_pg: number;
  sec_per_play: number;
  sack_rate: number | null;
  points_pg: number;
  points_allowed_pg: number;
  tds_per_point: number | null;
  pass_td_share: number | null;
  pass_td_rate: number | null;
  int_rate: number | null;
}

export interface PlayerRow {
  playerId: string | null;
  name: string;
  team: string;
  position: string;
  /** Status from the official injury report (Questionable, Doubtful, Out, IR). */
  status: string | null;
  games: number;
  snapPct: number | null;
  tgtShare: number | null;
  carShare: number | null;
  catchRate: number | null;
  ypc: number | null;
  ypr: number | null;
  rzTgtShare: number | null;
  rzCarShare: number | null;
  rzTargetsPg: number | null;
  adot: number | null;
  maxTouches: number | null;
  /** QB passing rates. */
  passAttempts: number;
  intRate: number | null;
  passTdRate: number | null;
  dkAvg: number | null;
  dkSd: number | null;
  /** Counting stats behind the efficiency rates, over the recent-games window. */
  sample: EfficiencySample;
}

export interface EfficiencySample {
  targets: number;
  receptions: number;
  recYds: number;
  carries: number;
  rushYds: number;
}

export interface TeamBundle {
  team: string;
  opponent: string;
  isHome: boolean;
  season: TeamSeason | null;
  players: PlayerRow[];
}

export interface DefenseRow {
  team: string;
  games: number;
  /** DraftKings points allowed per game to each position; rank 1 = fewest allowed. */
  qb_allowed: number;
  rb_allowed: number;
  wr_allowed: number;
  te_allowed: number;
  k_allowed: number;
  total_allowed: number;
  qb_rank: number;
  rb_rank: number;
  wr_rank: number;
  te_rank: number;
  k_rank: number;
  total_rank: number;
  /** Share of opponent dropbacks this defense pressured (0–100); rank 1 = most pressure. */
  pressure_rate: number | null;
  pressure_rate_rank: number | null;
  /** Share of this team's own dropbacks its offensive line allowed pressure on (0–100); rank 1 = least allowed. */
  pressure_allowed: number | null;
  pressure_allowed_rank: number | null;
  /** Sacks by this defense per game; rank 1 = most sacks. */
  sacks_pg: number | null;
  sacks_rank: number | null;
}

export interface InjuryRow {
  team: string;
  name: string;
  position: string;
  status: string;
  injury: string | null;
}

export interface HistoryRow {
  playerId: string;
  name: string;
  team: string;
  position: string;
  week: number;
  dkPoints: number;
}

export interface MatchupBundle {
  meta: Manifest;
  game: GameSummary;
  weather: Weather | null;
  teams: [TeamBundle, TeamBundle];
  defense: DefenseRow[];
  injuries: InjuryRow[];
  history: HistoryRow[];
}

export interface WeekGames {
  week: number;
  /** In kickoff order. */
  games: GameSummary[];
}
