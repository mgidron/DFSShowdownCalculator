import { Router } from 'express';

import { latestGameId } from '../data/dk-salaries.js';
import { getData } from '../data/nflverse-repo.js';
import { buildMatchup } from '../services/matchup.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

apiRouter.get('/meta', (_req, res) => {
  res.json(getData().manifest);
});

/** The game from the newest Showdown file in data/slates/ (null when the folder is empty). */
apiRouter.get('/current', (_req, res) => {
  res.json({ gameId: latestGameId() });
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
