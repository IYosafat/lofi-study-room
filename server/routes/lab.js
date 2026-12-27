import { Router } from 'express';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { AUDIO_DIR } from '../db.js';

export const PROFILES = {
  wifi: { kbps: 25000, rttMs: 35 },
  slow3g: { kbps: 400, rttMs: 400 },
  edge: { kbps: 100, rttMs: 850 },
};
const TYPES = ['benchmark', 'network', 'integrity'];
const MIME = { wav: 'audio/wav', mp3: 'audio/mpeg', ogg: 'audio/ogg' };

export function labRoutes(db) {
  const r = Router();

  r.get('/assets', (req, res) => res.json(db.prepare('SELECT * FROM assets ORDER BY id').all()));

  /**
   * Mengirim berkas asli. ?profile= membatasi bandwidth di server (throttling nyata),
   * ?corrupt=1 membalik 1 byte di tengah berkas untuk simulasi berkas korup.
   */
  r.get('/assets/:id/file', async (req, res, next) => {
    try {
      const asset = db.prepare('SELECT * FROM assets WHERE id = ?').get(Number(req.params.id) || 0);
      if (!asset) return res.status(404).json({ error: 'Aset tidak ditemukan' });
      const data = await readFile(join(AUDIO_DIR, asset.filename));
      if (req.query.corrupt === '1') data[data.length >> 1] ^= 0xff;

      res.set({ 'Content-Type': MIME[asset.codec], 'Content-Length': String(data.length), 'Cache-Control': 'no-store' });
      const profile = Object.hasOwn(PROFILES, String(req.query.profile)) && PROFILES[req.query.profile];
      if (!profile) return res.end(data);

      await sleep(profile.rttMs);
      const bytesPerMs = profile.kbps / 8; // 1 kbps = 1000 bit/s
      const chunk = Math.max(1024, Math.round(bytesPerMs * 100)); // ±100 ms per potongan
      const start = performance.now();
      for (let pos = 0; pos < data.length && !res.destroyed; pos += chunk) {
        const end = Math.min(pos + chunk, data.length);
        const wait = start + end / bytesPerMs - performance.now();
        if (wait > 1) await sleep(wait);
        res.write(data.subarray(pos, end));
      }
      res.end();
    } catch (err) {
      next(err);
    }
  });

  r.get('/experiments', (req, res) => {
    const rows = db.prepare('SELECT id, type, result, created_at FROM experiments WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(req.user.id);
    res.json(rows.map((x) => ({ ...x, result: JSON.parse(x.result) })));
  });

  r.post('/experiments', (req, res) => {
    const { type, result } = req.body || {};
    if (!TYPES.includes(type) || !result || typeof result !== 'object') return res.status(400).json({ error: 'Data eksperimen tidak valid' });
    const { lastInsertRowid } = db.prepare('INSERT INTO experiments (user_id, type, result) VALUES (?,?,?)')
      .run(req.user.id, type, JSON.stringify(result));
    res.status(201).json({ id: Number(lastInsertRowid) });
  });

  r.delete('/experiments', (req, res) => {
    db.prepare('DELETE FROM experiments WHERE user_id = ?').run(req.user.id);
    res.status(204).end();
  });

  return r;
}
