// Pemutar lofi + mixer suara alam (dipakai di halaman utama dan Lab)
import { $, formatTime, showToast } from './common.js';
import { state, content, savePreferences } from './state.js';
import * as audio from './audio.js';

const CHANNELS = [
  ['hujan', 'Hujan', '🌧️'], ['api', 'Api', '🔥'], ['angin', 'Angin', '🍃'],
  ['burung', 'Burung', '🐦'], ['ombak', 'Ombak', '🌊'], ['jangkrik', 'Jangkrik', '🦗'],
];

function updatePlayButtons() {
  const on = state.isPlaying;
  if ($('hero-play-icon')) {
    $('hero-play-icon').textContent = on ? '⏸' : '▶';
    $('hero-play-label').textContent = on ? 'Jeda musik' : 'Putar musik';
  }
  $('player-play-icon').textContent = on ? '⏸' : '▶';
  $('mini-eq').classList.toggle('eq-paused', !on);
}

async function togglePlayback() {
  if (state.isPlaying) audio.pause();
  else await audio.play();
  updatePlayButtons();
}

function updateTrackUI() {
  const track = content.tracks[state.trackIdx];
  $('track-title').textContent = track.title;
  $('track-subtitle').textContent = track.subtitle;
  $('track-total-time').textContent = formatTime(track.duration);
  $('track-current-time').textContent = formatTime(state.trackElapsed);
  $('next-track-name').textContent = content.tracks[(state.trackIdx + 1) % content.tracks.length].title;
  $('track-progress-fill').style.width = `${Math.min(100, (state.trackElapsed / track.duration) * 100)}%`;
}

function skip(dir) {
  const n = content.tracks.length;
  state.trackIdx = (state.trackIdx + dir + n) % n;
  state.trackElapsed = 0;
  updateTrackUI();
  audio.restartSequencer();
  savePreferences();
}

export function renderMixer() {
  const list = $('ambient-sliders-list');
  list.innerHTML = CHANNELS.map(([id, label, icon]) => {
    const pct = Math.round(state.ambient[id] * 100);
    return `<div class="flex items-center gap-3">
      <div class="w-24 flex items-center gap-2 text-xs sm:text-sm text-ivory font-medium"><span>${icon}</span><span>${label}</span></div>
      <input type="range" min="0" max="100" value="${pct}" data-ambient="${id}" class="lofi-slider flex-1" aria-label="Volume ${label}" />
      <span id="amb-val-${id}" class="w-9 text-right font-mono text-xs text-muted">${pct}%</span>
    </div>`;
  }).join('');
}

export function setupPlayer() {
  renderMixer();
  updateTrackUI();
  $('lofi-volume-slider').value = Math.round(state.lofiVolume * 100);
  $('lofi-volume-val').textContent = `${Math.round(state.lofiVolume * 100)}%`;

  $('hero-play-btn')?.addEventListener('click', togglePlayback);
  $('player-play-btn').addEventListener('click', togglePlayback);
  $('prev-track-btn').addEventListener('click', () => skip(-1));
  $('next-track-btn').addEventListener('click', () => skip(1));

  $('track-progress-bar').addEventListener('click', (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    state.trackElapsed = Math.floor(((e.clientX - rect.left) / rect.width) * content.tracks[state.trackIdx].duration);
    updateTrackUI();
  });

  $('lofi-volume-slider').addEventListener('input', (e) => {
    state.lofiVolume = Number(e.target.value) / 100;
    $('lofi-volume-val').textContent = `${e.target.value}%`;
    audio.applyVolumes();
    savePreferences();
  });

  $('ambient-sliders-list').addEventListener('input', async (e) => {
    const id = e.target.dataset.ambient;
    state.ambient[id] = Number(e.target.value) / 100;
    $(`amb-val-${id}`).textContent = `${e.target.value}%`;
    savePreferences();
    if (!state.isPlaying && Number(e.target.value) > 0) await togglePlayback();
    audio.applyVolumes();
  });

  $('mute-all-ambient-btn').addEventListener('click', () => {
    Object.keys(state.ambient).forEach((k) => (state.ambient[k] = 0));
    renderMixer();
    audio.applyVolumes();
    savePreferences();
    showToast('Semua suara alam diheningkan.');
  });

  setInterval(() => {
    if (!state.isPlaying) return;
    if (++state.trackElapsed >= content.tracks[state.trackIdx].duration) skip(1);
    else updateTrackUI();
  }, 1000);
}
