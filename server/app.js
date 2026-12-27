import express from 'express';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { identify } from './auth.js';
import { authRoutes } from './routes/auth.js';
import { studyRoutes } from './routes/study.js';
import { labRoutes } from './routes/lab.js';

const publicDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

export function createApp(db) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); next(); });

  // Halaman terpisah
  app.get('/lab', (req, res) => res.sendFile(join(publicDir, 'lab.html')));
  app.use(express.static(publicDir));

  app.use('/api', express.json({ limit: '32kb' }), identify(db));
  app.use('/api', authRoutes(db), studyRoutes(db), labRoutes(db));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan' }));

  app.use((err, req, res, next) => {
    if (!err.status) console.error(err);
    res.status(err.status || 500).json({ error: err.status ? 'Permintaan tidak valid' : 'Terjadi kesalahan server' });
  });
  return app;
}
