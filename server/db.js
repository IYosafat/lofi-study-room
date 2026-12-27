import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seed } from './seed.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const AUDIO_DIR = join(root, 'public', 'audio');

export function openDatabase(file = process.env.DB_FILE || join(root, 'data', 'lofi.db')) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(readFileSync(join(root, 'server', 'schema.sql'), 'utf8'));
  seed(db);

  // Hash referensi dihitung server dari berkas asli, sekali saat berkas pertama kali didaftarkan.
  // INSERT OR IGNORE: berkas yang berubah sesudahnya akan terdeteksi sebagai tidak cocok.
  const insert = db.prepare(
    'INSERT OR IGNORE INTO assets (filename, label, kind, codec, bitrate_kbps, sample_rate, size_bytes, sha256) VALUES (?,?,?,?,?,?,?,?)'
  );
  for (const a of ASSETS) {
    const path = join(AUDIO_DIR, a[0]);
    const hash = createHash('sha256').update(readFileSync(path)).digest('hex');
    insert.run(...a, statSync(path).size, hash);
  }
  return db;
}

// filename, label, kind, codec, bitrate (kbps), sample rate (Hz)
const ASSETS = [
  ['reference.wav', 'WAV PCM 16-bit', 'codec', 'wav', 1411, 44100],
  ['mp3-256.mp3', 'MP3 256 kbps', 'codec', 'mp3', 256, 44100],
  ['ogg-128.ogg', 'OGG Vorbis 128 kbps', 'codec', 'ogg', 128, 44100],
  ['mp3-128.mp3', 'MP3 128 kbps', 'codec', 'mp3', 128, 44100],
  ['mp3-128-22k.mp3', 'MP3 128 kbps', 'codec', 'mp3', 128, 22050],
  ['ogg-64.ogg', 'OGG Vorbis 64 kbps', 'codec', 'ogg', 64, 44100],
  ['mp3-64-22k.mp3', 'MP3 64 kbps', 'codec', 'mp3', 64, 22050],
  ['layer-lofi.mp3', 'Layer 1: Lofi Track', 'layer', 'mp3', 128, 44100],
  ['layer-hujan.mp3', 'Layer 2: Hujan Ambience', 'layer', 'mp3', 96, 44100],
  ['layer-angin-api.mp3', 'Layer 3: Angin & Api', 'layer', 'mp3', 64, 44100],
];
