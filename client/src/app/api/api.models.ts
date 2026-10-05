// Mirror of server/src/types.ts — keep in sync.

export interface LeagueAverages {
  tds_per_point: number;
  pass_td_share: number;
  int_rate: number;
  points_pg: number;
  sack_rate: number;
  sec_per_play: number;
  /** Last season's league rates by position: catch_rate (0–100), ypc, ypr. */
  efficiency?: Record<string, Partial<Record<'catch_rate' | 'ypc' | 'ypr', number>>>;
}

export interface Manifest {
  season: number;
  through_week: number;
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
  hasDkSalaries: boolean;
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
  source: 'forecast' | 'final' | 'none';
}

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
  int_rate: number | null;
}

export interface PlayerRow {
  playerId: string | null;
  dkId: string | null;
  name: string;
  team: string;
  position: string;
  salary: number | null;
  cptSalary: number | null;
  /** Status from DraftKings (Q, D, OUT, IR) or, failing that, the official injury report. */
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
  dkAvg: number | null;
  dkSd: number | null;
  dkAvgFromSite: number | null;
  /** Counting stats behind the efficiency rates, this season and last. */
  sample: EfficiencySample;
}

export interface EfficiencySample {
  targets: number;
  receptions: number;
  recYds: number;
  carries: number;
  rushYds: number;
  prevTargets: number;
  prevReceptions: number;
  prevRecYds: number;
  prevCarries: number;
  prevRushYds: number;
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
  def_sacks: number;
  def_fumbles_forced: number;
  def_interceptions: number;
  tackles: number;
  dpi: number;
  def_holding: number;
  pressure_rate: number;
  rush_yds_allowed: number;
  rec_yds_allowed: number;
  opp_rush_att: number;
  pass_epa_allowed: number;
  rush_epa_allowed: number;
  def_sacks_rank: number;
  pressure_rate_rank: number;
  rush_yds_allowed_rank: number;
  rec_yds_allowed_rank: number;
  pass_epa_allowed_rank: number;
  rush_epa_allowed_rank: number;
}

export interface InjuryRow {
  team: string;
  name: string;
  position: string;
  status: string;
  injury: string | null;
  source: 'draftkings' | 'nflverse';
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
  dk: { kind: 'showdown' | null; unmatched: string[] };
}


export interface CurrentGameResponse {
  /** Game from the newest Showdown file in data/slates/; null when the folder is empty. */
  gameId: string | null;
}
