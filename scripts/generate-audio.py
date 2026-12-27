"""Membuat aset audio asli untuk Lab: WAV referensi + hasil encode MP3/OGG.
Butuh: numpy dan ffmpeg. Hasil sudah disertakan di public/audio, jalankan hanya jika ingin membuat ulang."""
import pathlib, subprocess, wave
import numpy as np

SR, DUR = 44100, 8
OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "audio"
OUT.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(2026)
t = np.arange(SR * DUR) / SR

def smooth(x, k):
    return np.convolve(x, np.ones(k) / k, mode="same")

def write_wav(name, left, right):
    data = np.stack([left, right], axis=1)
    data = data / max(1e-9, np.abs(data).max()) * 0.8
    with wave.open(str(OUT / name), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((data * 32767).astype("<i2").tobytes())

# Referensi: progresi akor lofi + kick + hi-hat + desis vinyl
chords = [[261.63, 329.63, 392.0, 493.88], [220.0, 261.63, 329.63, 392.0],
          [174.61, 220.0, 261.63, 329.63], [196.0, 246.94, 293.66, 349.23]]
music = np.zeros_like(t)
for i, chord in enumerate(chords):
    seg = slice(i * 2 * SR, (i + 1) * 2 * SR)
    lt = t[seg] - i * 2
    env = np.minimum(lt / 0.08, 1) * np.exp(-lt * 1.1)
    for f in chord:
        music[seg] += env * (np.sin(2*np.pi*f*lt) + 0.3*np.sin(2*np.pi*2*f*lt) + 0.12*np.sin(2*np.pi*3*f*lt)) * 0.2
for beat in np.arange(0, DUR, 1.0):
    a = int(beat * SR); n = int(0.25 * SR); lt = np.arange(n) / SR
    music[a:a+n] += 0.6 * np.sin(2*np.pi*(50*lt + 3*(1-np.exp(-lt*25)))) * np.exp(-lt*14)
    a = int((beat + 0.5) * SR); n = int(0.06 * SR)
    hat = rng.standard_normal(n); hat = hat - smooth(hat, 6)
    music[a:a+n] += 0.12 * hat * np.exp(-np.arange(n) / SR * 70)
vinyl = rng.standard_normal(len(t)) * 0.004
write_wav("reference.wav", music + vinyl, np.roll(music, 90) + rng.standard_normal(len(t)) * 0.004)

# Variasi encode
for name, codec, br, sr in [
    ("mp3-256.mp3", "libmp3lame", "256k", 44100), ("mp3-128.mp3", "libmp3lame", "128k", 44100),
    ("mp3-128-22k.mp3", "libmp3lame", "128k", 22050), ("mp3-64-22k.mp3", "libmp3lame", "64k", 22050),
    ("ogg-128.ogg", "libvorbis", "128k", 44100), ("ogg-64.ogg", "libvorbis", "64k", 44100)]:
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(OUT / "reference.wav"),
                    "-c:a", codec, "-b:a", br, "-ar", str(sr), str(OUT / name)], check=True)

# Tiga lapisan untuk uji distribusi
for name, sig, br in [
    ("layer-lofi.mp3", music, "128k"),
    ("layer-hujan.mp3", smooth(rng.standard_normal(len(t)), 5), "96k"),
    ("layer-angin-api.mp3", smooth(rng.standard_normal(len(t)), 40) * (0.6 + 0.4*np.sin(2*np.pi*0.3*t)), "64k")]:
    write_wav("tmp.wav", sig, sig)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(OUT / "tmp.wav"),
                    "-c:a", "libmp3lame", "-b:a", br, str(OUT / name)], check=True)
(OUT / "tmp.wav").unlink()
