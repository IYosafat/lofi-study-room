import { Router } from 'express';
import { hashPassword, checkPassword, startSession, endSession } from '../auth.js';

const publicUser = (u) => ({
  guest: !u.username, username: u.username, displayName: u.display_name, dailyGoal: u.daily_goal,
});

function validate({ username, password } = {}) {
  if (typeof username !== 'string' || !/^[a-zA-Z0-9_.]{3,24}$/.test(username)) return 'Username 3–24 karakter (huruf, angka, _ atau .)';
  if (typeof password !== 'string' || password.length < 6 || password.length > 100) return 'Password minimal 6 karakter';
  return null;
}

export function authRoutes(db) {
  const r = Router();
  const byId = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  const byName = (name) => db.prepare('SELECT * FROM users WHERE username = ?').get(name);

  r.get('/me', (req, res) => res.json(publicUser(req.user)));

  // Mendaftar = menaikkan akun tamu saat ini, sehingga tugas & riwayat tetap ada.
  r.post('/auth/register', (req, res) => {
    const error = validate(req.body);
    if (error) return res.status(400).json({ error });
    if (!req.user.username && !byName(req.body.username)) {
      const name = String(req.body.displayName || req.body.username).trim().slice(0, 40);
      db.prepare('UPDATE users SET username = ?, password_hash = ?, display_name = ? WHERE id = ?')
        .run(req.body.username, hashPassword(req.body.password), name, req.user.id);
      return res.status(201).json(publicUser(byId(req.user.id)));
    }
    res.status(409).json({ error: req.user.username ? 'Keluar dulu sebelum mendaftar akun baru' : 'Username sudah dipakai' });
  });

  r.post('/auth/login', (req, res) => {
    const error = validate(req.body);
    const user = !error && byName(req.body.username);
    if (!user || !checkPassword(req.body.password, user.password_hash)) {
      return res.status(401).json({ error: 'Username atau password salah' });
    }
    endSession(db, req, res);
    startSession(db, res, user.id);
    res.json(publicUser(user));
  });

  r.post('/auth/logout', (req, res) => {
    endSession(db, req, res);
    res.status(204).end();
  });

  r.patch('/me', (req, res) => {
    const name = typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 40) : req.user.display_name;
    const goal = Number.isInteger(req.body?.dailyGoal) && req.body.dailyGoal >= 1 && req.body.dailyGoal <= 12
      ? req.body.dailyGoal : req.user.daily_goal;
    db.prepare('UPDATE users SET display_name = ?, daily_goal = ? WHERE id = ?').run(name || null, goal, req.user.id);
    res.json(publicUser(byId(req.user.id)));
  });

  return r;
}
