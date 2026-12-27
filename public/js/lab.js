import { $, escapeHtml, showToast, setupAccount } from './common.js';
import { api } from './api.js';
import { state, loadState } from './state.js';
import { setupPlayer } from './player.js';
import { applyFilter, getAnalyser, getSampleRate } from './audio.js';

let assets = [];
const fileUrl = (asset, query = '') => `/api/assets/${asset.id}/file${query}`;
const KB = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

async function download(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Gagal mengunduh aset (${res.status})`);
  return res.arrayBuffer();
}

async function record(type, result) {
  await api('/experiments', 'POST', { type, result });
  await renderHistory();
}

/** Mencegah klik ganda selama proses berjalan. */
function onClick(id, task) {
  $(id).addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.classList.add('opacity-50');
    try { await task(); } finally {
      btn.disabled = false;
      btn.classList.remove('opacity-50');
    }
  });
}

// ---------- Modul 1: DSP & FFT ----------
const F_MIN = 20;
const F_MAX = 16000;
const xOf = (hz) => Math.log(hz / F_MIN) / Math.log(F_MAX / F_MIN);

function drawSpectrum() {
  const canvas = $('fft-canvas');
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas.getBoundingClientRect();
  if (canvas.width !== Math.floor(width)) canvas.width = Math.floor(width);
  if (canvas.height !== Math.floor(height)) canvas.height = Math.floor(height);
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const bars = 64;
  const barWidth = w / bars - 2;
  const analyser = state.isPlaying && getAnalyser();
  let freq;
  if (analyser) {
    freq = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(freq);
  }
  for (let i = 0; i < bars; i++) {
    let value = 0;
    if (freq) {
      const binHz = getSampleRate() / analyser.fftSize;
      const lo = Math.floor((F_MIN * (F_MAX / F_MIN) ** (i / bars)) / binHz);
      const hi = Math.max(lo + 1, Math.floor((F_MIN * (F_MAX / F_MIN) ** ((i + 1) / bars)) / binHz));
      for (let b = lo; b < hi; b++) value = Math.max(value, freq[b] || 0);
    }
    const barH = Math.max(4, (value / 255) * (h - 14));
    ctx.fillStyle = '#f5ad56';
    ctx.beginPath();
    ctx.roundRect(i * (barWidth + 2), h - barH, barWidth, barH, [4, 4, 0, 0]);
    ctx.fill();
  }
  requestAnimationFrame(drawSpectrum);
}

function setupDsp() {
  $('fft-axis').innerHTML = [[20, '20 Hz'], [250, '250 Hz'], [1000, '1 kHz'], [4000, '4 kHz'], [16000, '16 kHz']]
    .map(([hz, label]) => {
      const x = xOf(hz) * 100;
      const shift = x === 0 ? '0' : x >= 99 ? '-100%' : '-50%';
      return `<span class="absolute whitespace-nowrap" style="left:${x}%;transform:translateX(${shift})">${label}</span>`;
    }).join('');

  document.querySelectorAll('.filter-mode-btn').forEach((btn) => btn.addEventListener('click', () => {
    state.filterType = btn.dataset.filter;
    $('filter-type-badge').textContent = state.filterType;
    document.querySelectorAll('.filter-mode-btn').forEach((b) => {
      b.className = `filter-mode-btn px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${b === btn ? 'font-semibold bg-amberwarm-500 text-night-950' : 'font-medium bg-white/[0.06] text-muted hover:text-ivory'}`;
    });
    applyFilter();
  }));
  $('cutoff-slider').addEventListener('input', (e) => {
    state.filterCutoff = Number(e.target.value);
    $('cutoff-val').textContent = `${state.filterCutoff.toLocaleString('id-ID')} Hz`;
    applyFilter();
  });
  const badge = () => {
    const hifi = state.sampleRateSim === 44100 && state.bitDepthSim === 16;
    $('lofi-crush-badge').textContent = hifi ? 'Hi-Fi' : `Lofi (${(state.sampleRateSim / 1000).toFixed(1)}k / ${state.bitDepthSim}b)`;
    $('lofi-crush-badge').className = `text-[11px] font-mono ${hifi ? 'text-emerald-400' : 'text-amberwarm-400'}`;
  };
  $('samplerate-select').addEventListener('change', (e) => { state.sampleRateSim = Number(e.target.value); badge(); });
  $('bitdepth-select').addEventListener('change', (e) => { state.bitDepthSim = Number(e.target.value); badge(); });
  drawSpectrum();
}

// ---------- Modul 4: integritas SHA-256 ----------
const sha256 = async (buffer) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buffer)), (b) => b.toString(16).padStart(2, '0')).join('');

async function verify(corrupt) {
  if (!crypto.subtle) return showToast('Web Crypto hanya aktif di localhost atau HTTPS.', 'danger');
  const asset = assets.find((a) => a.id === Number($('integrity-asset-select').value));
  const actual = await sha256(await download(fileUrl(asset, corrupt ? '?corrupt=1' : '')));
  const ok = actual === asset.sha256;
  $('expected-hash-display').textContent = asset.sha256;
  $('actual-hash-display').textContent = actual;
  $('actual-hash-display').className = `${ok ? 'text-emerald-400' : 'text-rose-400'} break-all`;
  $('security-status-pill').textContent = ok ? 'Terverifikasi' : 'Aset Termodifikasi!';
  $('security-status-pill').className = `px-2.5 py-1 rounded-full text-xs font-semibold border ${ok ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : 'bg-rose-500/20 text-rose-300 border-rose-500/40'}`;
  showToast(ok ? 'Hash SHA-256 cocok: berkas utuh.' : 'Hash SHA-256 tidak cocok: berkas rusak atau berubah.', ok ? 'success' : 'danger');
  await record('integrity', { berkas: asset.filename, simulasiKorup: corrupt, cocok: ok });
}

// ---------- Modul 3: distribusi ----------
const COLORS = ['bg-amberwarm-500', 'bg-sky-400', 'bg-emerald-400'];
const layers = () => assets.filter((a) => a.kind === 'layer');

function renderLayers() {
  $('network-layers-progress').innerHTML = layers().map((a, i) => `
    <div class="space-y-1">
      <div class="flex justify-between text-muted"><span>${escapeHtml(a.label)} (${KB(a.size_bytes)})</span><span id="net-time-${a.id}" class="font-mono text-ivory">—</span></div>
      <div class="w-full h-1.5 bg-white/10 rounded-full overflow-hidden"><div id="net-bar-${a.id}" class="h-full ${COLORS[i % 3]} rounded-full" style="width:0%"></div></div>
    </div>`).join('');
}

async function runNetworkTest() {
  const profile = $('network-profile-select').value;
  renderLayers();
  $('total-buffer-stat').textContent = 'mengukur…';
  const start = performance.now();
  const times = await Promise.all(layers().map(async (asset) => {
    const t0 = performance.now();
    const res = await fetch(fileUrl(asset, `?profile=${profile}`));
    if (!res.ok) throw new Error(`Gagal mengunduh ${asset.filename}`);
    const reader = res.body.getReader();
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.length;
      $(`net-bar-${asset.id}`).style.width = `${(received / asset.size_bytes) * 100}%`;
      $(`net-time-${asset.id}`).textContent = `${Math.round(performance.now() - t0)} ms`;
    }
    const ms = Math.round(performance.now() - t0);
    $(`net-time-${asset.id}`).textContent = `${ms} ms`;
    return [asset.filename, ms];
  }));
  const totalMs = Math.round(performance.now() - start);
  $('total-buffer-stat').textContent = `${totalMs} ms`;
  await record('network', { profil: profile, totalMs, lapisanMs: Object.fromEntries(times) });
}

// ---------- Modul 2: kompresi ----------
let measured = {};
const codecs = () => assets.filter((a) => a.kind === 'codec');

/** Encoder MP3 menambah jeda di awal; cari pergeseran dengan error terkecil. */
function findOffset(ref, test) {
  const start = 22050, length = 4096, max = 3000;
  let best = 0, bestError = Infinity;
  for (let lag = -max; lag <= max; lag++) {
    let error = 0;
    for (let i = start; i < start + length && error < bestError; i++) {
      const d = ref[i] - (test[i + lag] || 0);
      error += d * d;
    }
    if (error < bestError) { bestError = error; best = lag; }
  }
  return best;
}

function computeSnr(ref, test) {
  const lag = findOffset(ref.getChannelData(0), test.getChannelData(0));
  let signal = 0, noise = 0;
  for (let ch = 0; ch < ref.numberOfChannels; ch++) {
    const a = ref.getChannelData(ch), b = test.getChannelData(ch);
    for (let i = Math.max(0, -lag); i < a.length && i + lag < b.length; i++) {
      const d = a[i] - b[i + lag];
      signal += a[i] * a[i];
      noise += d * d;
    }
  }
  return noise === 0 ? Infinity : 10 * Math.log10(signal / noise);
}

async function decode(bytes) {
  const ctx = new OfflineAudioContext(2, 1, 44100);
  const times = [];
  let buffer;
  for (let i = 0; i < 5; i++) {
    const copy = bytes.slice(0); // decodeAudioData mengambil alih buffer
    const t0 = performance.now();
    buffer = await ctx.decodeAudioData(copy);
    times.push(performance.now() - t0);
  }
  return { buffer, ms: times.sort((a, b) => a - b)[2] };
}

const snrText = (v) => (v === undefined ? '—' : v === null ? 'referensi' : `${v.toFixed(1)} dB`);

function renderCompression() {
  const ref = codecs().find((a) => a.codec === 'wav');
  $('compression-table-body').innerHTML = codecs().map((a) => {
    const m = measured[a.id] || {};
    return `<tr class="hover:bg-white/[0.03]">
      <td class="py-3 px-3 font-medium text-ivory">${escapeHtml(a.label)}</td>
      <td class="py-3 px-3 font-mono text-muted">${(a.sample_rate / 1000).toLocaleString('id-ID')} kHz</td>
      <td class="py-3 px-3 font-mono text-ivory">${KB(a.size_bytes)}</td>
      <td class="py-3 px-3 font-mono text-muted">${((a.bitrate_kbps * 180) / 8000).toFixed(2)} MB</td>
      <td class="py-3 px-3 font-mono text-muted">${(ref.size_bytes / a.size_bytes).toFixed(1)} : 1</td>
      <td class="py-3 px-3 font-mono text-amberwarm-400">${m.error ? 'tak didukung' : snrText(m.snr)}</td>
      <td class="py-3 px-3 font-mono text-ivory">${m.ms === undefined ? '—' : `${m.ms.toFixed(1)} ms`}</td>
    </tr>`;
  }).join('');

  const max = Math.max(...codecs().map((a) => measured[a.id]?.snr || 0), 1);
  $('compression-bars').innerHTML = codecs().filter((a) => measured[a.id]?.snr).map((a) => `
    <div class="space-y-1">
      <div class="flex justify-between gap-2 text-[11px]"><span class="text-ivory truncate">${escapeHtml(a.label)} · ${a.sample_rate / 1000}k</span><span class="font-mono text-muted whitespace-nowrap">${snrText(measured[a.id].snr)} • ${KB(a.size_bytes)}</span></div>
      <div class="w-full h-2 rounded-full bg-white/10 overflow-hidden"><div class="h-full bg-emerald-400/75 rounded-full" style="width:${Math.max(0, (measured[a.id].snr / max) * 100)}%"></div></div>
    </div>`).join('');
}

async function runBenchmark() {
  showToast('Benchmark berjalan…');
  const list = codecs();
  const reference = await decode(await download(fileUrl(list.find((a) => a.codec === 'wav'))));
  measured = {};
  for (const asset of list) {
    try {
      const { buffer, ms } = asset.codec === 'wav' ? reference : await decode(await download(fileUrl(asset)));
      measured[asset.id] = { ms, snr: asset.codec === 'wav' ? null : computeSnr(reference.buffer, buffer) };
    } catch {
      measured[asset.id] = { error: true }; // mis. Safari lama tidak mendukung OGG
    }
    renderCompression();
    await new Promise((r) => setTimeout(r)); // beri kesempatan UI digambar
  }
  const lossy = list.filter((a) => measured[a.id]?.snr);
  const top = lossy.reduce((x, y) => (measured[y.id].snr > measured[x.id].snr ? y : x));
  $('benchmark-summary').textContent = `Hasil di browser ini: SNR tertinggi ${top.label} (${snrText(measured[top.id].snr)}, ${KB(top.size_bytes)}).`;
  await record('benchmark', Object.fromEntries(list.map((a) => [a.filename, {
    ukuranByte: a.size_bytes,
    snrDb: measured[a.id].snr ? Number(measured[a.id].snr.toFixed(2)) : null,
    decodeMs: measured[a.id].ms === undefined ? null : Number(measured[a.id].ms.toFixed(2)),
  }])));
}

// ---------- Riwayat ----------
let history = [];
const NAMES = { benchmark: 'Kompresi', network: 'Distribusi', integrity: 'Integritas' };
const localTime = (utc) => new Date(`${utc.replace(' ', 'T')}Z`).toLocaleString('id-ID');

function summarize({ type, result }) {
  if (type === 'network') return `${result.profil}: total ${result.totalMs} ms`;
  if (type === 'integrity') return `${result.berkas}: ${result.cocok ? 'cocok' : 'tidak cocok'}${result.simulasiKorup ? ' (simulasi korup)' : ''}`;
  return Object.entries(result).filter(([, v]) => v.snrDb !== null).map(([k, v]) => `${k} ${v.snrDb} dB / ${v.decodeMs} ms`).join(' · ');
}

async function renderHistory() {
  history = await api('/experiments');
  $('history-body').innerHTML = history.map((x) => `<tr>
    <td class="py-2 px-3 text-muted whitespace-nowrap">${localTime(x.created_at)}</td>
    <td class="py-2 px-3 text-ivory">${NAMES[x.type]}</td>
    <td class="py-2 px-3 text-muted">${escapeHtml(summarize(x))}</td>
  </tr>`).join('') || '<tr><td colspan="3" class="py-3 px-3 text-muted">Belum ada eksperimen.</td></tr>';
}

function exportCsv() {
  if (!history.length) return showToast('Belum ada data untuk diunduh.');
  const cell = (v) => `"${String(v).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
  const rows = [['waktu_utc', 'modul', 'hasil_json'], ...history.map((x) => [x.created_at, NAMES[x.type], JSON.stringify(x.result)])];
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  link.download = 'riwayat-eksperimen.csv';
  link.click();
  URL.revokeObjectURL(link.href);
}

async function main() {
  await setupAccount();
  await loadState();
  setupPlayer();
  setupDsp();
  assets = await api('/assets');
  $('integrity-asset-select').innerHTML = assets.map((a) => `<option value="${a.id}">${escapeHtml(a.filename)} (${KB(a.size_bytes)})</option>`).join('');
  renderLayers();
  renderCompression();
  await renderHistory();

  onClick('verify-hash-btn', () => verify(false));
  onClick('corrupt-hash-btn', () => verify(true));
  onClick('run-network-test-btn', runNetworkTest);
  onClick('run-benchmark-btn', runBenchmark);
  onClick('export-csv-btn', exportCsv);
  onClick('clear-history-btn', async () => {
    if (!confirm('Hapus semua riwayat eksperimen?')) return;
    await api('/experiments', 'DELETE');
    await renderHistory();
  });
}

main();
