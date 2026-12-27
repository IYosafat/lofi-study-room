import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

const DAYS = 30;
const COOKIE = 'lofi_sid';
const sha = (v) => createHash('sha256').update(v).digest('hex');

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

export function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(Buffer.from(hash, 'hex'), scryptSync(password, salt, 64));
}

function readToken(req) {
  const match = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`));
  return match?.[1];
}

export function startSession(db, res, userId) {
  const token = randomBytes(32).toString('hex');
  const maxAge = DAYS * 86400 * 1000;
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)').run(sha(token), userId, Date.now() + maxAge);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', maxAge, secure: process.env.COOKIE_SECURE === '1' });
}

export function endSession(db, req, res) {
  const token = readToken(req);
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token));
  res.clearCookie(COOKIE);
}

/** Setiap pengunjung punya akun tamu, sehingga data tersimpan tanpa harus mendaftar. */
export function identify(db) {
  return (req, res, next) => {
    const token = readToken(req);
    let user = token && db.prepare(
      'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?'
    ).get(sha(token), Date.now());
    if (!user) {
      const { lastInsertRowid } = db.prepare('INSERT INTO users DEFAULT VALUES').run();
      startSession(db, res, lastInsertRowid);
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(lastInsertRowid);
    }
    req.user = user;
    next();
  };
}
