# Lofi Study Room

Tugas Besar Sistem Multimedia (CBK2CAB3), Kelompok Telyu Lantern. Aplikasi fullstack: frontend HTML/CSS/JavaScript, backend Node.js + Express, database SQLite.

## Menjalankan

Butuh **Node.js 22.13 atau lebih baru** (cek dengan `node -v`).

```bash
npm install
npm start
```

Buka http://localhost:3000 (halaman utama) dan http://localhost:3000/lab (Lab Multimedia).
Database dibuat otomatis di `data/lofi.db`. Peringatan "SQLite is an experimental feature" aman diabaikan.

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server restart otomatis saat kode server diubah |
| `npm test` | Tes API |
| `npm run build:css` | Bangun ulang CSS, **wajib** setelah menambah kelas Tailwind baru |
| `python scripts/generate-audio.py` | Membuat ulang aset audio (butuh numpy + ffmpeg) |

Variabel opsional: `PORT`, `DB_FILE`, `COOKIE_SECURE=1` (jika di-hosting lewat HTTPS).

## Struktur

```
server/    app.js, index.js, auth.js, db.js, schema.sql, seed.js, routes/
public/    index.html, lab.html, js/, css/app.css, audio/
styles/    sumber CSS Tailwind
tests/     api.test.js
```

## Database

| Tabel | Isi |
|---|---|
| `users` | Akun (tamu: `username` kosong), password di-hash dengan scrypt |
| `sessions` | Sesi login (hash token, kedaluwarsa 30 hari) |
| `preferences` | Suasana, volume, lagu, animasi |
| `todos` | Tugas harian |
| `focus_sessions` | Sesi pomodoro yang selesai |
| `scenes`, `tracks` | 4 suasana dan 4 lagu |
| `assets` | Berkas audio Lab beserta ukuran dan SHA-256 |
| `experiments` | Riwayat hasil eksperimen Lab |

Relasi: `users` 1–N `sessions`, `todos`, `focus_sessions`, `experiments`; 1–1 `preferences`.

## API

| Method | Endpoint | Fungsi |
|---|---|---|
| GET / PATCH | `/api/me` | Profil |
| POST | `/api/auth/register`, `/login`, `/logout` | Akun |
| GET | `/api/content` | Suasana dan playlist |
| GET / PUT | `/api/preferences` | Pengaturan |
| GET / POST | `/api/todos` | Daftar, tambah tugas |
| PATCH / DELETE | `/api/todos/:id` | Ubah, hapus tugas |
| GET / POST | `/api/focus` | Sesi fokus hari ini |
| GET | `/api/assets` | Daftar aset dan hash |
| GET | `/api/assets/:id/file?profile=slow3g&corrupt=1` | Unduh aset (throttling / simulasi korup) |
| GET / POST / DELETE | `/api/experiments` | Riwayat eksperimen |

## Cara Lab mengukur (untuk laporan)

- **Modul 1:** FFT dari `AnalyserNode` atas suara yang sedang diputar, setelah filter dan bitcrusher.
- **Modul 2:** berkas asli di-decode di browser; waktu decode adalah median 5 kali; SNR dihitung terhadap WAV referensi setelah jeda encoder diselaraskan. SNR bukan ukuran kualitas persepsi. Sampelnya sintetis 8 detik, jadi angka untuk musik lain bisa berbeda.
- **Modul 3:** server memperlambat pengiriman sesuai profil. Batas berlaku per koneksi.
- **Modul 4:** hash referensi dicatat saat berkas pertama kali didaftarkan. Jika aset sengaja dibuat ulang, hapus `data/lofi.db` agar hash dihitung lagi. Web Crypto hanya aktif di `localhost` atau HTTPS.
