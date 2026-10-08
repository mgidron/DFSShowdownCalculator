/**
 * Showdown projection engine.
 *
 * Follows the single-game method in docs/model-notes.md:
 *   Vegas → expected plays (pace × time of possession) → pass/run split →
 *   market share → targets/carries → catch rate & efficiency → yards,
 *   with touchdowns from the implied team total (passing TDs blended with attempts × TD%),
 *   allocated by red-zone usage.
 * Everything is a pure function of its inputs so the UI can recompute on every edit.
 */

export interface DkScoring {
  passYd: number;
  passTd: number;
  int: number;
  pass300: number;
  rushRecYd: number;
  td: number;
  rec: number;
  yd100: number;
}

export const DK: DkScoring = {
  passYd: 0.04,
  passTd: 4,
  int: -1,
  pass300: 3,
  rushRecYd: 0.1,
  td: 6,
  rec: 1,
  yd100: 3,
};

export const CPT_MULTIPLIER = 1.5;

/** League fallbacks used when a team or player sample is thin. */
export interface LeagueContext {
  tdsPerPoint: number;
  passTdShare: number;
  /** Passing TDs ÷ pass attempts, 0–1. */
  passTdRate: number;
  intRate: number;
  pointsPg: number;
  sackRate: number;
  secPerPlay: number;
}

export interface PlayerModelInput {
  key: string;
  position: string;
  /** Excluded players (e.g. OUT) project to zero. */
  include: boolean;
  /** The QB who takes this team's dropbacks. */
  isPrimaryQb: boolean;
  /** Percentages, 0–100. */
  tgtShare: number;
  carShare: number;
  catchRate: number;
  rzTgtShare: number;
  rzCarShare: number;
  /** Yards per catch / per rush. */
  ypc: number;
  ypr: number;
  /** Player's own INT rate (QB), 0–1; null falls back to the team's. */
  intRate: number | null;
  dkAvg: number | null;
  dkSd: number | null;
  games: number;
  maxTouches: number | null;
}

export interface TeamModelInput {
  team: string;
  isHome: boolean;
  plays: number;
  /** Dropbacks ÷ plays, 0–100. */
  passPct: number;
  /** Sacks ÷ dropbacks, 0–1. */
  sackRate: number;
  intRate: number;
  /** Offensive TDs per point scored (already shrunk toward league). */
  tdsPerPoint: number;
  /** Share of offensive TDs that are passing TDs, 0–1. */
  passTdShare: number;
  /** The QB's passing TDs ÷ pass attempts, 0–100. */
  passTdPct: number;
  /** Season points per game, used to scale kickers. */
  pointsPg: number;
  players: PlayerModelInput[];
}

export interface GameModelInput {
  total: number;
  /** nflverse convention: positive = home team favored. */
  spread: number;
  league: LeagueContext;
  /** [away, home] */
  teams: [TeamModelInput, TeamModelInput];
}

export interface PlayerProjection {
  key: string;
  targets: number;
  carries: number;
  rec: number;
  recYds: number;
  rushYds: number;
  passAtt: number;
  completions: number;
  passYds: number;
  passTd: number;
  int: number;
  recTd: number;
  rushTd: number;
  touches: number;
  dk: number;
  cpt: number;
  ceil: number;
  /** RB projected touches exceed their max in any game this season. */
  touchCapExceeded: boolean;
  /** Red-zone target share differs sharply from overall share. */
  rzDivergence: number | null;
}

export interface TeamProjection {
  team: string;
  implied: number;
  plays: number;
  dropbacks: number;
  runPlays: number;
  sacks: number;
  attempts: number;
  tgtShareSum: number;
  carShareSum: number;
  expectedTds: number;
  passTds: number;
  rushTds: number;
  dkTotal: number;
  players: PlayerProjection[];
}

export interface GameProjection {
  impliedAway: number;
  impliedHome: number;
  dkTotal: number;
  teams: [TeamProjection, TeamProjection];
  byKey: Map<string, PlayerProjection>;
}

// ---------------------------------------------------------------------------
// Vegas & pace
// ---------------------------------------------------------------------------

export function impliedTotals(total: number, spread: number): { away: number; home: number } {
  return { away: total / 2 - spread / 2, home: total / 2 + spread / 2 };
}

/** Minutes of possession shifted to the favorite per point of spread (capped). */
const TOP_MIN_PER_SPREAD_POINT = 0.2;
const TOP_TILT_CAP = 3;

/**
 * Expected plays from the time-of-possession method: a game has 60 minutes; split them by
 * each team's average TOP, tilt toward the favorite, then divide by each team's seconds per play.
 */
export function expectedPlays(
  away: { topMin: number; secPerPlay: number },
  home: { topMin: number; secPerPlay: number },
  spread: number,
): { away: number; home: number; awayTopMin: number; homeTopMin: number } {
  const sum = away.topMin + home.topMin;
  let homeTop = sum > 0 ? (60 * home.topMin) / sum : 30;
  homeTop += clamp(spread * TOP_MIN_PER_SPREAD_POINT, -TOP_TILT_CAP, TOP_TILT_CAP);
  homeTop = clamp(homeTop, 20, 40);
  const awayTop = 60 - homeTop;
  return {
    away: (awayTop * 60) / away.secPerPlay,
    home: (homeTop * 60) / home.secPerPlay,
    awayTopMin: awayTop,
    homeTopMin: homeTop,
  };
}

/** Shrink a small-sample team rate toward the league rate. */
export function shrink(teamRate: number | null, leagueRate: number, games: number, priorGames = 4): number {
  if (teamRate === null || !Number.isFinite(teamRate)) return leagueRate;
  const w = games / (games + priorGames);
  return w * teamRate + (1 - w) * leagueRate;
}

/**
 * Sample size at which an observed efficiency rate and its prior get equal weight.
 * Catch rate is per target, yards per catch per reception, yards per rush per carry.
 */
export const EFFICIENCY_K = { catchRate: 30, ypc: 25, ypr: 60 } as const;

export interface RateSample {
  /** Numerator in the rate's own units (e.g. receptions × 100 for a catch-rate percentage). */
  made: number;
  /** Denominator: targets, receptions or carries. */
  attempts: number;
}

/**
 * Sample-size blend for an efficiency rate: the recent-games sample is shrunk toward the position
 * average, so a handful of catches at 4.9 yards each can't drag a tight end's default that low.
 */
export function blendRate(current: RateSample, positionRate: number, k: number): number {
  return (current.made + positionRate * k) / (current.attempts + k);
}

// ---------------------------------------------------------------------------
// Scoring helpers
// ---------------------------------------------------------------------------

/** Standard normal CDF (Abramowitz–Stegun 7.1.26). */
export function normCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** P(yards ≥ threshold) with yards ~ Normal(mean, cv × mean). */
export function probAtLeast(mean: number, threshold: number, cv: number): number {
  if (mean <= 0) return 0;
  return 1 - normCdf((threshold - mean) / (cv * mean));
}

const CV_PASS_YDS = 0.3;
const CV_SKILL_YDS = 0.5;

/** Default DK-points coefficient of variation by position (sd ÷ mean). */
const DEFAULT_CV: Record<string, number> = { QB: 0.4, RB: 0.6, FB: 0.9, WR: 0.7, TE: 0.75, K: 0.5, DST: 0.8 };
const CEIL_Z = 1.04; // 85th percentile

export function ceiling(proj: number, p: Pick<PlayerModelInput, 'position' | 'dkAvg' | 'dkSd' | 'games'>): number {
  let cv = DEFAULT_CV[p.position] ?? 0.7;
  if (p.games >= 3 && p.dkAvg && p.dkAvg > 1 && p.dkSd !== null) {
    cv = clamp(p.dkSd / p.dkAvg, 0.3, 1.2);
  }
  return proj + CEIL_Z * cv * proj;
}

// ---------------------------------------------------------------------------
// Projection
// ---------------------------------------------------------------------------

const K_LEAGUE_AVG = 8;
const DST_LEAGUE_AVG = 6;
const DST_PTS_PER_OPP_POINT = 0.25;
const RZ_WEIGHT = 0.5;
/** Weight on attempts × TD% when estimating passing TDs; the rest stays on the implied total. */
const PASS_TD_PCT_WEIGHT = 0.5;
const RZ_DIVERGENCE_FLAG = 10;

export function projectGame(input: GameModelInput): GameProjection {
  const implied = impliedTotals(input.total, input.spread);
  const away = projectTeam(input.teams[0], implied.away, implied.home, input.league);
  const home = projectTeam(input.teams[1], implied.home, implied.away, input.league);
  const byKey = new Map<string, PlayerProjection>();
  for (const t of [away, home]) for (const p of t.players) byKey.set(p.key, p);
  return {
    impliedAway: implied.away,
    impliedHome: implied.home,
    dkTotal: away.dkTotal + home.dkTotal,
    teams: [away, home],
    byKey,
  };
}

function projectTeam(
  t: TeamModelInput,
  implied: number,
  oppImplied: number,
  league: LeagueContext,
): TeamProjection {
  const plays = Math.max(0, t.plays);
  const dropbacks = plays * clamp(t.passPct, 0, 100) / 100;
  const runPlays = plays - dropbacks;
  const sacks = dropbacks * clamp(t.sackRate, 0, 1);
  const attempts = dropbacks - sacks;

  const active = t.players.filter((p) => p.include);
  const tgtShareSum = sum(active.map((p) => p.tgtShare));
  const carShareSum = sum(active.map((p) => p.carShare));

  // Touchdowns from the implied total, split pass/rush, allocated by red-zone-weighted usage.
  // Passing TDs are blended with a volume estimate (attempts × TD%) so they follow the QB and the script.
  const vegasTds = Math.max(0, implied) * t.tdsPerPoint;
  const vegasPassTds = vegasTds * clamp(t.passTdShare, 0, 1);
  const volumePassTds = attempts * clamp(t.passTdPct, 0, 100) / 100;
  const passTds = (1 - PASS_TD_PCT_WEIGHT) * vegasPassTds + PASS_TD_PCT_WEIGHT * volumePassTds;
  const rushTds = vegasTds - vegasPassTds;
  const expectedTds = passTds + rushTds;
  const recTdWeight = (p: PlayerModelInput) => RZ_WEIGHT * p.rzTgtShare + (1 - RZ_WEIGHT) * p.tgtShare;
  const rushTdWeight = (p: PlayerModelInput) => RZ_WEIGHT * p.rzCarShare + (1 - RZ_WEIGHT) * p.carShare;
  const recTdTotalWeight = sum(active.map(recTdWeight));
  const rushTdTotalWeight = sum(active.map(rushTdWeight));

  // First pass: volume and receiving/rushing for everyone.
  const players: PlayerProjection[] = t.players.map((p) => {
    if (!p.include) return emptyProjection(p.key);
    const targets = attempts * p.tgtShare / 100;
    const carries = runPlays * p.carShare / 100;
    const rec = targets * p.catchRate / 100;
    const recYds = rec * p.ypc;
    const rushYds = carries * p.ypr;
    const recTd = recTdTotalWeight > 0 ? passTds * recTdWeight(p) / recTdTotalWeight : 0;
    const rushTd = rushTdTotalWeight > 0 ? rushTds * rushTdWeight(p) / rushTdTotalWeight : 0;
    const touches = carries + rec;
    return {
      ...emptyProjection(p.key),
      targets,
      carries,
      rec,
      recYds,
      rushYds,
      recTd,
      rushTd,
      touches,
      touchCapExceeded: (p.position === 'RB' || p.position === 'FB') && p.maxTouches !== null && p.maxTouches > 0 && touches > p.maxTouches,
      rzDivergence:
        p.games >= 2 && Math.abs(p.rzTgtShare - p.tgtShare) >= RZ_DIVERGENCE_FLAG ? p.rzTgtShare - p.tgtShare : null,
    };
  });

  // Second pass: the primary QB throws to everyone above.
  const completions = sum(players.map((p) => p.rec));
  const teamRecYds = sum(players.map((p) => p.recYds));

  let dkTotal = 0;
  t.players.forEach((p, i) => {
    const proj = players[i]!;
    if (!p.include) return;
    if (p.isPrimaryQb) {
      proj.passAtt = attempts;
      proj.completions = completions;
      proj.passYds = teamRecYds;
      proj.passTd = passTds;
      proj.int = attempts * (p.intRate ?? t.intRate);
    }
    if (p.position === 'K') {
      const base = shrink(p.dkAvg, K_LEAGUE_AVG, p.games);
      const ratio = t.pointsPg > 0 ? clamp(implied / t.pointsPg, 0.6, 1.5) : 1;
      proj.dk = base * ratio;
    } else if (p.position === 'DST') {
      const base = p.dkAvg !== null ? (p.dkAvg + DST_LEAGUE_AVG) / 2 : DST_LEAGUE_AVG;
      proj.dk = Math.max(0, base + DST_PTS_PER_OPP_POINT * (league.pointsPg - oppImplied));
    } else {
      proj.dk = dkPoints(proj);
    }
    proj.cpt = proj.dk * CPT_MULTIPLIER;
    proj.ceil = ceiling(proj.dk, p);
    dkTotal += proj.dk;
  });

  return {
    team: t.team,
    implied,
    plays,
    dropbacks,
    runPlays,
    sacks,
    attempts,
    tgtShareSum,
    carShareSum,
    expectedTds,
    passTds,
    rushTds,
    dkTotal,
    players,
  };
}

/** DraftKings points for a projected stat line, with 100/300-yard bonuses as expected value. */
export function dkPoints(s: Pick<PlayerProjection, 'passYds' | 'passTd' | 'int' | 'rushYds' | 'rushTd' | 'rec' | 'recYds' | 'recTd'>): number {
  return (
    s.passYds * DK.passYd +
    s.passTd * DK.passTd +
    s.int * DK.int +
    DK.pass300 * probAtLeast(s.passYds, 300, CV_PASS_YDS) +
    s.rushYds * DK.rushRecYd +
    s.rushTd * DK.td +
    DK.yd100 * probAtLeast(s.rushYds, 100, CV_SKILL_YDS) +
    s.rec * DK.rec +
    s.recYds * DK.rushRecYd +
    s.recTd * DK.td +
    DK.yd100 * probAtLeast(s.recYds, 100, CV_SKILL_YDS)
  );
}

function emptyProjection(key: string): PlayerProjection {
  return {
    key,
    targets: 0,
    carries: 0,
    rec: 0,
    recYds: 0,
    rushYds: 0,
    passAtt: 0,
    completions: 0,
    passYds: 0,
    passTd: 0,
    int: 0,
    recTd: 0,
    rushTd: 0,
    touches: 0,
    dk: 0,
    cpt: 0,
    ceil: 0,
    touchCapExceeded: false,
    rzDivergence: null,
  };
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}
