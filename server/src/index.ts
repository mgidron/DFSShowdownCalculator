import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import express from 'express';

import { apiRouter } from './routes/api.js';

const app = express();
const port = Number(process.env['PORT']) || 3000;

app.use(express.json());
app.use('/api', apiRouter);
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
});

// In production the server also hosts the built Angular app.
const clientDist = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../client/dist/client/browser',
);

if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  // SPA fallback so Angular's router handles deep links.
  app.use((req, res, next) => {
    if (req.method !== 'GET') {
      next();
      return;
    }
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
