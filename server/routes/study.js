import { Router } from 'express';

const AMBIENT = ['hujan', 'api', 'angin', 'burung', 'ombak', 'jangkrik'];
const unit = (v, d) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);

export function studyRoutes(db) {
  const r = Router();

  r.get('/content', (req, res) => {
    res.json({
      scenes: db.prepare('SELECT data FROM scenes ORDER BY sort_order').all().map((s) => JSON.parse(s.data)),
      tracks: db.prepare('SELECT * FROM tracks ORDER BY id').all().map((t) => ({ ...t, chords: JSON.parse(t.chords) })),
    });
  });

  r.get('/preferences', (req, res) => {
    const row = db.prepare('SELECT data FROM preferences WHERE user_id = ?').get(req.user.id);
    res.json(row ? JSON.parse(row.data) : null);
  });

  r.put('/preferences', (req, res) => {
    const b = req.body || {};
    const data = {
      sceneId: db.prepare('SELECT 1 FROM scenes WHERE id = ?').get(String(b.sceneId)) ? b.sceneId : 'kamar-hujan',
      animEnabled: b.animEnabled !== false,
      trackIdx: Number.isInteger(b.trackIdx) && b.trackIdx >= 0 && b.trackIdx < 100 ? b.trackIdx : 0,
      lofiVolume: unit(b.lofiVolume, 0.75),
      ambient: Object.fromEntries(AMBIENT.map((k) => [k, unit(b.ambient?.[k], 0)])),
    };
    db.prepare('INSERT INTO preferences (user_id, data) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data')
      .run(req.user.id, JSON.stringify(data));
    res.json(data);
  });

  const todo = (row) => row && { id: row.id, text: row.text, done: !!row.done };
  const findTodo = (req) => db.prepare('SELECT * FROM todos WHERE id = ? AND user_id = ?').get(Number(req.params.id) || 0, req.user.id);

  r.get('/todos', (req, res) => {
    res.json(db.prepare('SELECT * FROM todos WHERE user_id = ? ORDER BY id').all(req.user.id).map(todo));
  });

  r.post('/todos', (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text || text.length > 200) return res.status(400).json({ error: 'Tugas harus 1–200 karakter' });
    const { lastInsertRowid } = db.prepare('INSERT INTO todos (user_id, text) VALUES (?,?)').run(req.user.id, text);
    res.status(201).json({ id: Number(lastInsertRowid), text, done: false });
  });

  r.patch('/todos/:id', (req, res) => {
    const row = findTodo(req);
    if (!row) return res.status(404).json({ error: 'Tugas tidak ditemukan' });
    const done = typeof req.body?.done === 'boolean' ? req.body.done : !!row.done;
    db.prepare('UPDATE todos SET done = ? WHERE id = ?').run(Number(done), row.id);
    res.json({ id: row.id, text: row.text, done });
  });

  r.delete('/todos/:id', (req, res) => {
    const row = findTodo(req);
    if (!row) return res.status(404).json({ error: 'Tugas tidak ditemukan' });
    db.prepare('DELETE FROM todos WHERE id = ?').run(row.id);
    res.status(204).end();
  });

  // Statistik "hari ini" mengikuti zona waktu browser (menit offset dari UTC).
  const stats = (req) => {
    const off = Math.max(-840, Math.min(840, Math.trunc(Number(req.query.tz) || 0)));
    const shift = `${off} minutes`;
    return db.prepare(
      `SELECT COUNT(*) AS sessions, COALESCE(SUM(minutes),0) AS minutes FROM focus_sessions
       WHERE user_id = ? AND date(completed_at, ?) = date('now', ?)`
    ).get(req.user.id, shift, shift);
  };

  r.get('/focus', (req, res) => res.json(stats(req)));

  r.post('/focus', (req, res) => {
    const minutes = req.body?.minutes;
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) return res.status(400).json({ error: 'Durasi tidak valid' });
    db.prepare('INSERT INTO focus_sessions (user_id, minutes) VALUES (?,?)').run(req.user.id, minutes);
    res.status(201).json(stats(req));
  });

  return r;
}
