import { api } from './api.js';

export const state = {
  sceneId: 'kamar-hujan',
  animEnabled: true,
  trackIdx: 0,
  lofiVolume: 0.75,
  ambient: { hujan: 0.7, api: 0.1, angin: 0.15, burung: 0, ombak: 0, jangkrik: 0 },
  // hanya selama sesi browser
  isPlaying: false,
  trackElapsed: Number(sessionStorage.getItem('trackElapsed')) || 0,
  filterType: 'lowpass',
  filterCutoff: 14000,
  sampleRateSim: 44100,
  bitDepthSim: 16,
};

export const content = { scenes: [], tracks: [] };

export async function loadState() {
  const [data, prefs] = await Promise.all([api('/content'), api('/preferences')]);
  Object.assign(content, data);
  if (prefs) Object.assign(state, prefs);
  if (state.trackIdx >= content.tracks.length) state.trackIdx = 0;
}

let timer = null;
function flush() {
  if (!timer) return;
  clearTimeout(timer);
  timer = null;
  const { sceneId, animEnabled, trackIdx, lofiVolume, ambient } = state;
  fetch('/api/preferences', {
    method: 'PUT',
    keepalive: true, // tetap terkirim saat pindah halaman
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sceneId, animEnabled, trackIdx, lofiVolume, ambient }),
  });
}

export function savePreferences() {
  clearTimeout(timer);
  timer = setTimeout(flush, 500);
}

window.addEventListener('pagehide', () => {
  flush();
  sessionStorage.setItem('trackElapsed', state.trackElapsed);
});
