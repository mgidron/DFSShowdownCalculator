import { Router } from 'express';

import { getData } from '../data/nflverse-repo.js';
import { buildMatchup, toGameSummary } from '../services/matchup.js';
import type { WeekGames } from '../types.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

apiRouter.get('/meta', (_req, res) => {
  res.json(getData().manifest);
});

/**
 * The upcoming week: the earliest week whose last game day is after today, so it moves on once a
 * week's final game day arrives (Monday night of week 13 already shows week 14). After the season's
 * last game it stays on the final week. Games are in kickoff order.
 */
apiRouter.get('/weeks/upcoming', (_req, res) => {
  const { schedules } = getData();
  const weekOf = (r: (typeof schedules)[number]) => Number(r['week']);
  const lastDay = new Map<number, string>();
  for (const r of schedules) {
    const w = weekOf(r);
    const day = String(r['gameday']);
    if (day > (lastDay.get(w) ?? '')) lastDay.set(w, day);
  }
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const weeks = [...lastDay.keys()].sort((x, y) => x - y);
  const week = weeks.find((w) => lastDay.get(w)! > today) ?? weeks.at(-1) ?? 0;
  const games = schedules
    .filter((r) => weekOf(r) === week)
    .map(toGameSummary)
    .sort((a, b) => `${a.gameday} ${a.gametime}`.localeCompare(`${b.gameday} ${b.gametime}`) || a.away.localeCompare(b.away));
  const body: WeekGames = { week, games };
  res.json(body);
});

apiRouter.get('/games/:gameId', async (req, res) => {
  const bundle = await buildMatchup(req.params.gameId);
  if (!bundle) {
    res.status(404).json({ error: `Unknown game ${req.params.gameId}` });
    return;
  }
  res.json(bundle);
});

apiRouter.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});
