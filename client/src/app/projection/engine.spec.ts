import {
  EFFICIENCY_K,
  blendRate,
  ceiling,
  dkPoints,
  expectedPlays,
  impliedTotals,
  normCdf,
  probAtLeast,
  projectGame,
  shrink,
  type GameModelInput,
  type PlayerModelInput,
  type TeamModelInput,
} from './engine';

const league = { tdsPerPoint: 0.108, passTdShare: 0.65, passTdRate: 0.045, intRate: 0.022, pointsPg: 22.9, sackRate: 0.065, secPerPlay: 29.5 };

function player(key: string, position: string, over: Partial<PlayerModelInput> = {}): PlayerModelInput {
  return {
    key,
    position,
    include: true,
    isPrimaryQb: false,
    tgtShare: 0,
    carShare: 0,
    catchRate: 0,
    rzTgtShare: 0,
    rzCarShare: 0,
    ypc: 0,
    ypr: 0,
    intRate: null,
    dkAvg: null,
    dkSd: null,
    games: 4,
    maxTouches: null,
    ...over,
  };
}

/** The "Team 1" tab of the market-share Google Sheet this app replaces. */
function sheetTeam(over: Partial<TeamModelInput> = {}): TeamModelInput {
  return {
    team: 'T1',
    isHome: true,
    plays: 60,
    passPct: 59,
    sackRate: 0, // the sheet has no sacks
    intRate: 0,
    tdsPerPoint: 0,
    passTdShare: 0.6,
    passTdPct: 0,
    pointsPg: 22,
    players: [
      player('qb', 'QB', { isPrimaryQb: true }),
      player('rb1', 'RB', { carShare: 75, tgtShare: 8, catchRate: 62, ypc: 4.4 }),
      player('wr1', 'WR', { tgtShare: 25, catchRate: 66, ypc: 9.6 }),
      player('wr2', 'WR', { tgtShare: 18, catchRate: 63, ypc: 9.5 }),
      player('wr3', 'WR', { tgtShare: 12, catchRate: 58, ypc: 9 }),
      player('te1', 'TE', { tgtShare: 12, catchRate: 59, ypc: 6.8 }),
    ],
    ...over,
  };
}

function game(home: TeamModelInput, away: TeamModelInput = sheetTeam({ team: 'T2', isHome: false })): GameModelInput {
  return { total: 44, spread: 0, league, teams: [away, home] };
}

const r1 = (x: number) => Math.round(x * 10) / 10;

describe('projection engine', () => {
  it('reproduces the Google Sheet market-share chain', () => {
    const t = projectGame(game(sheetTeam())).teams[1];
    expect(r1(t.dropbacks)).toBe(35.4);
    expect(r1(t.runPlays)).toBe(24.6);
    const p = new Map(t.players.map((x) => [x.key, x]));
    expect(r1(p.get('rb1')!.carries)).toBe(18.5);
    expect(r1(p.get('rb1')!.targets)).toBe(2.8);
    expect(r1(p.get('wr1')!.targets)).toBe(8.9);
    expect(r1(p.get('wr2')!.targets)).toBe(6.4);
    expect(r1(p.get('wr3')!.targets)).toBe(4.2);
    expect(r1(p.get('te1')!.targets)).toBe(4.2);
    expect(r1(p.get('rb1')!.rec)).toBe(1.8);
    expect(r1(p.get('wr1')!.rec)).toBe(5.8);
    expect(r1(p.get('wr2')!.rec)).toBe(4.0);
    expect(r1(p.get('wr3')!.rec)).toBe(2.5);
    expect(r1(p.get('te1')!.rec)).toBe(2.5);
    expect(r1(p.get('rb1')!.recYds)).toBe(7.7);
    expect(r1(p.get('wr1')!.recYds)).toBe(56.1);
    expect(r1(p.get('wr2')!.recYds)).toBe(38.1);
    expect(r1(p.get('wr3')!.recYds)).toBe(22.2);
    expect(r1(p.get('te1')!.recYds)).toBe(17.0);
  });

  it('removes sacks from dropbacks before targets', () => {
    const t = projectGame(game(sheetTeam({ sackRate: 0.1 }))).teams[1];
    expect(t.attempts).toBeCloseTo(35.4 * 0.9, 6);
    expect(t.players.find((p) => p.key === 'wr1')!.targets).toBeCloseTo(35.4 * 0.9 * 0.25, 6);
  });

  it("gives the primary QB the team's completions and receiving yards", () => {
    const t = projectGame(game(sheetTeam())).teams[1];
    const qb = t.players.find((p) => p.key === 'qb')!;
    const others = t.players.filter((p) => p.key !== 'qb');
    expect(qb.passAtt).toBeCloseTo(t.attempts, 6);
    expect(qb.completions).toBeCloseTo(others.reduce((a, p) => a + p.rec, 0), 6);
    expect(qb.passYds).toBeCloseTo(others.reduce((a, p) => a + p.recYds, 0), 6);
  });

  it('splits implied totals with the nflverse spread sign (positive = home favored)', () => {
    expect(impliedTotals(49.5, 6.5)).toEqual({ away: 21.5, home: 28 });
  });

  it('blends passing TDs from the implied total with attempts × TD%, allocated by red-zone-weighted usage', () => {
    // Vegas: 25 implied × 0.1 × 60% = 1.5 passing TDs. Volume: 35.4 attempts × 5% = 1.77.
    const home = sheetTeam({ tdsPerPoint: 0.1, passTdShare: 0.6, passTdPct: 5 });
    const proj = projectGame({ total: 50, spread: 0, league, teams: [sheetTeam({ team: 'T2' }), home] });
    const t = proj.teams[1];
    const passTds = (1.5 + 35.4 * 0.05) / 2;
    expect(t.passTds).toBeCloseTo(passTds, 6);
    expect(t.rushTds).toBeCloseTo(1.0, 6);
    expect(t.expectedTds).toBeCloseTo(passTds + 1.0, 6);
    const recTds = t.players.reduce((a, p) => a + p.recTd, 0);
    const rushTds = t.players.reduce((a, p) => a + p.rushTd, 0);
    expect(recTds).toBeCloseTo(passTds, 6);
    expect(rushTds).toBeCloseTo(1.0, 6);
    expect(t.players.find((p) => p.key === 'qb')!.passTd).toBeCloseTo(passTds, 6);
  });

  it('moves passing TDs with pass volume and leaves rushing TDs on the implied total', () => {
    const td = (over: Partial<TeamModelInput>) =>
      projectGame({
        total: 50,
        spread: 0,
        league,
        teams: [sheetTeam({ team: 'T2' }), sheetTeam({ tdsPerPoint: 0.1, passTdShare: 0.6, passTdPct: 5, ...over })],
      }).teams[1];
    const base = td({});
    expect(td({ passPct: 70 }).passTds).toBeGreaterThan(base.passTds);
    expect(td({ passTdPct: 8 }).passTds).toBeGreaterThan(base.passTds);
    expect(td({ passTdPct: 8 }).rushTds).toBeCloseTo(base.rushTds, 6);
  });

  it('projects excluded players to zero and leaves share sums visible', () => {
    const home = sheetTeam();
    home.players = home.players.map((p) => (p.key === 'wr1' ? { ...p, include: false } : p));
    const t = projectGame(game(home)).teams[1];
    expect(t.players.find((p) => p.key === 'wr1')!.dk).toBe(0);
    expect(t.tgtShareSum).toBe(50);
  });

  it('flags RB touches above the recent max', () => {
    const home = sheetTeam();
    home.players = home.players.map((p) => (p.key === 'rb1' ? { ...p, maxTouches: 15 } : p));
    expect(projectGame(game(home)).teams[1].players.find((p) => p.key === 'rb1')!.touchCapExceeded).toBe(true);
  });

  it('scores DraftKings points with expected-value bonuses', () => {
    const line = { passYds: 0, passTd: 0, int: 0, rushYds: 0, rushTd: 0, rec: 5, recYds: 60, recTd: 0.5 };
    const p = dkPoints(line);
    // 5 rec + 6.0 yds + 3 TD pts, plus a small chance at the 100-yard bonus.
    expect(p).toBeGreaterThan(14);
    expect(p).toBeLessThan(14.5);
  });

  it('computes bonus probabilities from a normal approximation', () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 6);
    expect(normCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(probAtLeast(100, 100, 0.5)).toBeCloseTo(0.5, 6);
    expect(probAtLeast(0, 100, 0.5)).toBe(0);
  });

  it('allocates 60 minutes of possession and tilts toward the favorite', () => {
    // Both teams average 33 minutes at 30 s/play → 66 plays on their own, but only 60 minutes exist.
    const even = expectedPlays({ topMin: 33, secPerPlay: 30 }, { topMin: 33, secPerPlay: 30 }, 0);
    expect(even.away).toBeCloseTo(60, 6);
    expect(even.home).toBeCloseTo(60, 6);
    const fav = expectedPlays({ topMin: 33, secPerPlay: 30 }, { topMin: 33, secPerPlay: 30 }, 7.5);
    expect(fav.homeTopMin).toBeCloseTo(31.5, 6);
    expect(fav.home).toBeCloseTo(63, 6);
    expect(fav.away).toBeCloseTo(57, 6);
  });

  it('shrinks small samples toward the league rate', () => {
    expect(shrink(0.2, 0.1, 4, 4)).toBeCloseTo(0.15, 6);
    expect(shrink(null, 0.1, 4)).toBe(0.1);
  });

  it('puts ceiling at roughly the 85th percentile', () => {
    expect(ceiling(10, { position: 'WR', dkAvg: 10, dkSd: 5, games: 4 })).toBeCloseTo(15.2, 6);
    expect(ceiling(10, { position: 'QB', dkAvg: null, dkSd: null, games: 0 })).toBeCloseTo(14.16, 6);
  });
});

describe('kicker projection', () => {
  it('shrinks a hot start toward the league average and caps the implied-total multiplier', () => {
    const home = sheetTeam({ pointsPg: 20 });
    home.players = [...home.players, player('k', 'K', { dkAvg: 14, games: 3 })];
    const k = projectGame({ total: 80, spread: 0, league, teams: [sheetTeam({ team: 'T2' }), home] }).teams[1].players.find(
      (p) => p.key === 'k',
    )!;
    // shrink(14, 8, 3 games) ≈ 10.57; implied 40 / 20 ppg = 2.0 → capped at 1.5.
    expect(k.dk).toBeCloseTo(10.571 * 1.5, 2);
  });
});

describe('efficiency blending', () => {
  it('falls back to the position average with no history', () => {
    expect(blendRate({ made: 0, attempts: 0 }, 10.1, 25)).toBeCloseTo(10.1, 6);
  });

  it('pulls a small, extreme sample toward the position average', () => {
    // Tyler Warren: 4.9 YPC on 18 catches, TE average 10.14.
    const ypc = blendRate({ made: 89, attempts: 18 }, 10.14, EFFICIENCY_K.ypc);
    expect(ypc).toBeCloseTo((89 + 10.14 * 25) / 43, 6);
    expect(ypc).toBeGreaterThan(7.5);
    expect(ypc).toBeLessThan(9);
  });

  it('lets a large sample dominate the prior', () => {
    const rate = blendRate({ made: 600, attempts: 1000 }, 4, 25);
    expect(rate).toBeCloseTo((600 + 4 * 25) / 1025, 6);
    expect(rate).toBeLessThan(0.7);
  });
});
