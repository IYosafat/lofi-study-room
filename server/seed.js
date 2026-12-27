// Data awal (diambil dari prototipe HTML kelompok)
const SCENES = [
        {
          id: 'kamar-hujan',
          title: 'Kamar Hujan',
          badge: 'Hujan • Angin',
          desc: 'Malam tenang dengan hujan di jendela dan lampu meja yang hangat.',
          gradient: 'from-[#1f1836] via-[#3b2647] to-[#7a4b47]',
          glowColor: 'rgba(245, 173, 86, 0.35)',
          skyTop: '#130f22',
          skyBottom: '#2d1e38',
          lampColor: '#f5ad56',
          particleType: 'rain',
          mix: { hujan: 70, api: 10, angin: 15, burung: 0, ombak: 0, jangkrik: 0 }
        },
        {
          id: 'perpustakaan-senja',
          title: 'Perpustakaan Senja',
          badge: 'Api • Angin',
          desc: 'Cahaya jingga sore hari dan api kecil di sudut ruangan.',
          gradient: 'from-[#2c192d] via-[#6e333c] to-[#c96f44]',
          glowColor: 'rgba(235, 120, 62, 0.42)',
          skyTop: '#241326',
          skyBottom: '#8c3f38',
          lampColor: '#ff8a4c',
          particleType: 'embers',
          mix: { hujan: 0, api: 65, angin: 20, burung: 0, ombak: 0, jangkrik: 0 }
        },
        {
          id: 'kafe-pagi',
          title: 'Kafe Pagi',
          badge: 'Burung • Angin',
          desc: 'Langit cerah, kopi hangat, dan kicau burung untuk memulai hari.',
          gradient: 'from-[#283342] via-[#6b6d75] to-[#d9b88f]',
          glowColor: 'rgba(247, 212, 156, 0.42)',
          skyTop: '#1e2c3d',
          skyBottom: '#786c63',
          lampColor: '#ffd28a',
          particleType: 'dust',
          mix: { hujan: 0, api: 0, angin: 25, burung: 60, ombak: 0, jangkrik: 0 }
        },
        {
          id: 'pondok-hutan',
          title: 'Pondok Hutan',
          badge: 'Jangkrik • Angin',
          desc: 'Pondok kayu di antara pepohonan, ditemani jangkrik dan angin.',
          gradient: 'from-[#11241f] via-[#213d34] to-[#4b634e]',
          glowColor: 'rgba(155, 207, 138, 0.32)',
          skyTop: '#0d1b18',
          skyBottom: '#1f3830',
          lampColor: '#b7e396',
          particleType: 'fireflies',
          mix: { hujan: 0, api: 0, angin: 30, burung: 0, ombak: 0, jangkrik: 65 }
        }
      ];

const PLAYLIST = [
        {
          title: 'Hujan di Jendela',
          subtitle: 'Tenang • Lofi Room Mix',
          duration: 204, // 3:24
          tempo: 72,
          chords: [
            [261.63, 329.63, 392.00, 493.88], // Cmaj7
            [220.00, 261.63, 329.63, 392.00], // Am7
            [174.61, 220.00, 261.63, 329.63], // Fmaj7
            [196.00, 246.94, 293.66, 349.23]  // G7
          ]
        },
        {
          title: 'Kopi Jam Dua',
          subtitle: 'Hangat • Midnight Rhodes',
          duration: 188, // 3:08
          tempo: 68,
          chords: [
            [293.66, 349.23, 440.00, 523.25], // Dm7
            [196.00, 246.94, 293.66, 392.00], // G6
            [261.63, 329.63, 392.00, 493.88], // Cmaj7
            [220.00, 261.63, 329.63, 440.00]  // Am7
          ]
        },
        {
          title: 'Hujan Tengah Malam',
          subtitle: 'Mellow • Tape Cassette',
          duration: 215, // 3:35
          tempo: 64,
          chords: [
            [246.94, 293.66, 369.99, 440.00], // Bm7
            [164.81, 246.94, 329.63, 392.00], // Em7
            [220.00, 277.18, 329.63, 392.00], // A7
            [293.66, 369.99, 440.00, 523.25]  // Dmaj7
          ]
        },
        {
          title: 'Senja di Bojongsoang',
          subtitle: 'Nostalgia • Telyu Lantern Session',
          duration: 196, // 3:16
          tempo: 75,
          chords: [
            [174.61, 220.00, 261.63, 329.63], // Fmaj7
            [164.81, 246.94, 293.66, 392.00], // Em7
            [293.66, 349.23, 440.00, 523.25], // Dm7
            [261.63, 329.63, 392.00, 493.88]  // Cmaj7
          ]
        }
      ];

export function seed(db) {
  const scene = db.prepare('INSERT OR IGNORE INTO scenes (id, sort_order, data) VALUES (?,?,?)');
  SCENES.forEach((s, i) => scene.run(s.id, i, JSON.stringify(s)));
  const track = db.prepare('INSERT OR IGNORE INTO tracks (id, title, subtitle, duration, tempo, chords) VALUES (?,?,?,?,?,?)');
  PLAYLIST.forEach((t, i) => track.run(i + 1, t.title, t.subtitle, t.duration, t.tempo, JSON.stringify(t.chords)));
}
