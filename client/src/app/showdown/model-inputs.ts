import type { LeagueAverages, MatchupBundle, PlayerRow, TeamBundle } from '../api/api.models';
import {
  EFFICIENCY_K,
  blendRate,
  expectedPlays,
  shrink,
  type GameModelInput,
  type LeagueContext,
  type PlayerModelInput,
  type TeamModelInput,
} from '../projection/engine';

/** Player inputs the user can edit (percentages 0–100). */
export interface PlayerEditable {
  include: boolean;
  tgtShare: number;
  carShare: number;
  catchRate: number;
  ypc: number;
  ypr: number;
  rzTgtShare: number;
  rzCarShare: number;
}

export interface TeamEditable {
  plays: number;
  passPct: number;
  /** The QB's passing TDs as a percentage of pass attempts. */
  passTdPct: number;
}

export interface Overrides {
  total?: number;
  spread?: number;
  teams: Record<string, Partial<TeamEditable>>;
  players: Record<string, Partial<PlayerEditable>>;
}

export interface Scenario {
  id: string;
  name: string;
  overrides: Overrides;
}

export type PresetId = 'baseline' | 'close' | 'blowout' | 'upset' | 'shootout';

export const PRESETS: { id: PresetId; name: string; description: string }[] = [
  { id: 'baseline', name: 'Baseline', description: 'Recent-game averages and Vegas lines' },
  { id: 'close', name: 'Close game', description: 'Possession splits evenly; neither team abandons its script' },
  { id: 'blowout', name: 'Favorite blowout', description: 'Favorite runs the clock; underdog passes to catch up' },
  { id: 'upset', name: 'Underdog leads', description: 'Underdog leans on the run; favorite passes more' },
  { id: 'shootout', name: 'Shootout', description: 'Total +8, both teams faster and more pass-heavy' },
];

export const emptyOverrides = (): Overrides => ({ teams: {}, players: {} });

export const playerKey = (p: PlayerRow): string => p.playerId ?? p.dkId ?? `${p.team}:${p.name}`;

const INACTIVE = new Set(['OUT', 'Out', 'IR', 'PUP', 'Suspended']);

/** Fallback position rates when the data export has no league efficiency (catch rate is 0–100). */
const FALLBACK_EFFICIENCY: Efficiency = {
  RB: { catch_rate: 76, ypc: 7.5, ypr: 4.3 },
  WR: { catch_rate: 63, ypc: 11.8, ypr: 7.0 },
  TE: { catch_rate: 70, ypc: 10.2, ypr: 4.0 },
  QB: { catch_rate: 0, ypc: 0, ypr: 5.0 },
};

/** Fallback league passing-TD rate when the data export predates the stat. */
const FALLBACK_PASS_TD_RATE = 0.045;

type Efficiency = NonNullable<LeagueAverages['efficiency']>;
type RateName = 'catch_rate' | 'ypc' | 'ypr';

function positionRate(eff: Efficiency, position: string, rate: RateName): number {
  const pos = position === 'FB' ? 'RB' : position;
  return eff[pos]?.[rate] ?? FALLBACK_EFFICIENCY[pos]?.[rate] ?? FALLBACK_EFFICIENCY['WR']![rate]!;
}

/**
 * Efficiency defaults blend the recent-games sample with the position average by sample size —
 * a few games of rates alone are too noisy (see docs/model-notes.md).
 */
function rawDefault(p: PlayerRow, eff: Efficiency): PlayerEditable {
  const tgt = p.tgtShare ?? 0;
  const car = p.carShare ?? 0;
  const s = p.sample;
  return {
    include: !INACTIVE.has(p.status ?? '') && p.position !== '?',
    tgtShare: tgt,
    carShare: car,
    catchRate: blendRate(
      { made: s.receptions * 100, attempts: s.targets },
      positionRate(eff, p.position, 'catch_rate'),
      EFFICIENCY_K.catchRate,
    ),
    ypc: blendRate(
      { made: s.recYds, attempts: s.receptions },
      positionRate(eff, p.position, 'ypc'),
      EFFICIENCY_K.ypc,
    ),
    ypr: blendRate(
      { made: s.rushYds, attempts: s.carries },
      positionRate(eff, p.position, 'ypr'),
      EFFICIENCY_K.ypr,
    ),
    rzTgtShare: p.rzTgtShare ?? tgt,
    rzCarShare: p.rzCarShare ?? car,
  };
}

const SHARE_FIELDS = ['tgtShare', 'carShare', 'rzTgtShare', 'rzCarShare'] as const;
const teamDefaults = new WeakMap<PlayerRow, PlayerEditable>();

/**
 * Recent-games defaults. Shares are measured over the games each player played, so when
 * players have missed time a team's shares add up to more (or less) than 100%. Default shares
 * are scaled so the active players sum to 100%; user edits are kept exactly as entered.
 */
export function defaultPlayer(p: PlayerRow, team?: TeamBundle, eff: Efficiency = FALLBACK_EFFICIENCY): PlayerEditable {
  const cached = teamDefaults.get(p);
  if (cached) return cached;
  if (!team) return rawDefault(p, eff);
  const raws = team.players.map((x) => [x, rawDefault(x, eff)] as const);
  for (const field of SHARE_FIELDS) {
    const total = raws.reduce((a, [, d]) => a + (d.include ? d[field] : 0), 0);
    if (total <= 0) continue;
    for (const [, d] of raws) if (d.include) d[field] = Math.round((d[field] * 1000) / total) / 10;
  }
  for (const [x, d] of raws) teamDefaults.set(x, d);
  return teamDefaults.get(p)!;
}

export function leagueContext(b: MatchupBundle): LeagueContext {
  const l = b.meta.league;
  return {
    tdsPerPoint: l.tds_per_point,
    passTdShare: l.pass_td_share,
    passTdRate: l.pass_td_rate ?? FALLBACK_PASS_TD_RATE,
    intRate: l.int_rate,
    pointsPg: l.points_pg,
    sackRate: l.sack_rate,
    secPerPlay: l.sec_per_play,
  };
}

/** Default plays per team from the time-of-possession method. */
export function defaultPlays(b: MatchupBundle, spread: number): [number, number] {
  const league = leagueContext(b);
  const pace = (t: TeamBundle) => ({
    topMin: t.season?.top_min_pg ?? 30,
    secPerPlay: t.season?.sec_per_play || league.secPerPlay,
  });
  const p = expectedPlays(pace(b.teams[0]), pace(b.teams[1]), spread);
  return [p.away, p.home];
}

export function baseTotal(b: MatchupBundle): number {
  return b.game.total ?? b.meta.league.points_pg * 2;
}

export function baseSpread(b: MatchupBundle): number {
  return b.game.spread ?? 0;
}

export function effectiveGame(b: MatchupBundle, o: Overrides): { total: number; spread: number } {
  return { total: o.total ?? baseTotal(b), spread: o.spread ?? baseSpread(b) };
}

export function effectiveTeam(b: MatchupBundle, o: Overrides, index: 0 | 1): TeamEditable {
  const { spread } = effectiveGame(b, o);
  const t = b.teams[index];
  const team = o.teams[t.team] ?? {};
  return {
    plays: team.plays ?? defaultPlays(b, spread)[index],
    passPct: team.passPct ?? t.season?.pass_pct ?? 58,
    passTdPct: team.passTdPct ?? defaultPassTdPct(b, o, index),
  };
}

/** The primary QB's own TD% when they have thrown enough, otherwise the team's; both shrunk toward the league. */
function defaultPassTdPct(b: MatchupBundle, o: Overrides, index: 0 | 1): number {
  const league = leagueContext(b);
  const t = b.teams[index];
  const qbKey = primaryQbKey(t, o);
  const qb = t.players.find((p) => playerKey(p) === qbKey);
  const rate =
    qb && qb.passAttempts >= 10
      ? shrink(qb.passTdRate, league.passTdRate, qb.games)
      : shrink(t.season?.pass_td_rate ?? null, league.passTdRate, t.season?.games ?? 0);
  return rate * 100;
}

/** Compute team-scaled defaults for every player in a freshly loaded matchup. */
export function primeDefaults(b: MatchupBundle): void {
  const eff = b.meta.league.efficiency ?? FALLBACK_EFFICIENCY;
  for (const t of b.teams) for (const p of t.players) defaultPlayer(p, t, eff);
}

export function effectivePlayer(p: PlayerRow, o: Overrides): PlayerEditable {
  return { ...defaultPlayer(p), ...(o.players[playerKey(p)] ?? {}) };
}

/** The QB who takes the dropbacks: the active QB with the most attempts per game. */
export function primaryQbKey(t: TeamBundle, o: Overrides): string | null {
  const qbs = t.players
    .filter((p) => p.position === 'QB' && effectivePlayer(p, o).include)
    .sort((a, b) => b.passAttempts - a.passAttempts || (b.salary ?? 0) - (a.salary ?? 0));
  return qbs[0] ? playerKey(qbs[0]) : null;
}

export function buildModelInput(b: MatchupBundle, o: Overrides): GameModelInput {
  primeDefaults(b);
  const league = leagueContext(b);
  const { total, spread } = effectiveGame(b, o);
  const team = (index: 0 | 1): TeamModelInput => {
    const t = b.teams[index];
    const s = t.season;
    const games = s?.games ?? 0;
    const edit = effectiveTeam(b, o, index);
    const qbKey = primaryQbKey(t, o);
    return {
      team: t.team,
      isHome: t.isHome,
      plays: edit.plays,
      passPct: edit.passPct,
      sackRate: shrink(s?.sack_rate ?? null, league.sackRate, games),
      intRate: shrink(s?.int_rate ?? null, league.intRate, games),
      tdsPerPoint: shrink(s?.tds_per_point ?? null, league.tdsPerPoint, games),
      passTdShare: shrink(s?.pass_td_share ?? null, league.passTdShare, games),
      passTdPct: edit.passTdPct,
      pointsPg: s?.points_pg ?? league.pointsPg,
      players: t.players.map((p): PlayerModelInput => {
        const e = effectivePlayer(p, o);
        const key = playerKey(p);
        return {
          key,
          position: p.position,
          include: e.include,
          isPrimaryQb: key === qbKey,
          tgtShare: e.tgtShare,
          carShare: e.carShare,
          catchRate: e.catchRate,
          rzTgtShare: e.rzTgtShare,
          rzCarShare: e.rzCarShare,
          ypc: e.ypc,
          ypr: e.ypr,
          intRate: p.passAttempts >= 10 ? shrink(p.intRate, league.intRate, p.games) : null,
          dkAvg: p.dkAvg,
          dkSd: p.dkSd,
          games: p.games,
          maxTouches: p.maxTouches,
        };
      }),
    };
  };
  return { total, spread, league, teams: [team(0), team(1)] };
}

/** Overrides that express a game-flow scenario, relative to the baseline. */
export function presetOverrides(b: MatchupBundle, preset: PresetId): Overrides {
  const o = emptyOverrides();
  if (preset === 'baseline') return o;
  const base = emptyOverrides();
  const spread = baseSpread(b);
  const [away, home] = [effectiveTeam(b, base, 0), effectiveTeam(b, base, 1)];
  const homeFav = spread >= 0;
  const fav = homeFav ? b.teams[1].team : b.teams[0].team;
  const dog = homeFav ? b.teams[0].team : b.teams[1].team;
  const favBase = homeFav ? home : away;
  const dogBase = homeFav ? away : home;
  const pct = (x: number) => Math.round(Math.min(80, Math.max(30, x)) * 10) / 10;
  const plays = (x: number) => Math.round(x * 10) / 10;

  switch (preset) {
    case 'close': {
      const [a, h] = defaultPlays(b, 0);
      o.teams[b.teams[0].team] = { plays: plays(a) };
      o.teams[b.teams[1].team] = { plays: plays(h) };
      break;
    }
    case 'blowout':
      o.teams[fav] = { passPct: pct(favBase.passPct - 7), plays: plays(favBase.plays + 2) };
      o.teams[dog] = { passPct: pct(dogBase.passPct + 8), plays: plays(dogBase.plays - 2) };
      break;
    case 'upset':
      o.teams[fav] = { passPct: pct(favBase.passPct + 8) };
      o.teams[dog] = { passPct: pct(dogBase.passPct - 6) };
      break;
    case 'shootout':
      o.total = baseTotal(b) + 8;
      o.teams[fav] = { passPct: pct(favBase.passPct + 4), plays: plays(favBase.plays + 3) };
      o.teams[dog] = { passPct: pct(dogBase.passPct + 4), plays: plays(dogBase.plays + 3) };
      break;
  }
  return o;
}
