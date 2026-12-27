import { $, escapeHtml, formatTime, showToast, setupAccount } from './common.js';
import { api } from './api.js';
import { state, content, loadState, savePreferences } from './state.js';
import { setupPlayer, renderMixer } from './player.js';
import { applyVolumes, playBell } from './audio.js';

const currentScene = () => content.scenes.find((s) => s.id === state.sceneId) || content.scenes[0];

// ---------- Ilustrasi jendela kamar ----------
const roomCanvas = document.getElementById('room-canvas');
const roomCtx = roomCanvas.getContext('2d');
let roomParticles = [];
let roomAnimFrame = null;

function resizeRoomCanvas() {
  const parent = roomCanvas.parentElement;
  roomCanvas.width = parent.clientWidth;
  roomCanvas.height = parent.clientHeight;
  initRoomParticles();
}

function initRoomParticles() {
  const scene = currentScene();
  const w = roomCanvas.width || window.innerWidth;
  const h = roomCanvas.height || 650;
  roomParticles = [];

  const count = scene.particleType === 'rain' ? 95 : 40;
  for (let i = 0; i < count; i++) {
    roomParticles.push({
      x: Math.random() * w,
      y: Math.random() * h,
      len: 10 + Math.random() * 14,
      speedY: scene.particleType === 'rain' ? 4 + Math.random() * 4 : -0.3 - Math.random() * 0.6,
      speedX: scene.particleType === 'rain' ? -0.8 : (Math.random() - 0.5) * 0.6,
      radius: 1.5 + Math.random() * 2.5,
      alpha: 0.25 + Math.random() * 0.6,
      phase: Math.random() * Math.PI * 2
    });
  }
}

function drawRoomScene() {
  const w = roomCanvas.width;
  const h = roomCanvas.height;
  const scene = currentScene();

  roomCtx.clearRect(0, 0, w, h);

  // Langit di balik jendela
  const skyGrad = roomCtx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, scene.skyTop);
  skyGrad.addColorStop(1, scene.skyBottom);
  roomCtx.fillStyle = skyGrad;
  roomCtx.fillRect(0, 0, w, h);

  // Bulan Purnama & Cahaya Lembut di sisi kanan-atas
  const moonX = w * 0.72;
  const moonY = h * 0.24;
  const moonGlow = roomCtx.createRadialGradient(moonX, moonY, 10, moonX, moonY, 180);
  moonGlow.addColorStop(0, scene.glowColor);
  moonGlow.addColorStop(1, 'rgba(0,0,0,0)');
  roomCtx.fillStyle = moonGlow;
  roomCtx.beginPath();
  roomCtx.arc(moonX, moonY, 180, 0, Math.PI * 2);
  roomCtx.fill();

  roomCtx.fillStyle = 'rgba(255, 245, 225, 0.85)';
  roomCtx.beginPath();
  roomCtx.arc(moonX, moonY, 26, 0, Math.PI * 2);
  roomCtx.fill();

  // Siluet gedung kota / pepohonan di cakrawala
  roomCtx.fillStyle = 'rgba(15, 11, 22, 0.75)';
  const buildings = [0.05, 0.14, 0.22, 0.35, 0.48, 0.62, 0.75, 0.86];
  buildings.forEach((bx, idx) => {
    const bw = w * 0.09;
    const bh = h * (0.22 + ((idx * 37) % 18) / 100);
    roomCtx.fillRect(w * bx, h - bh, bw, bh);
  });

  // Bingkai Jendela Kamar
  roomCtx.strokeStyle = 'rgba(20, 15, 28, 0.85)';
  roomCtx.lineWidth = 10;
  roomCtx.strokeRect(w * 0.52, h * 0.08, w * 0.42, h * 0.72);
  roomCtx.beginPath();
  roomCtx.moveTo(w * 0.73, h * 0.08);
  roomCtx.lineTo(w * 0.73, h * 0.80);
  roomCtx.moveTo(w * 0.52, h * 0.44);
  roomCtx.lineTo(w * 0.94, h * 0.44);
  roomCtx.stroke();

  // Meja Kayu & Lampu Meja Kuning Hangat di sudut kanan bawah
  const deskY = h * 0.82;
  roomCtx.fillStyle = '#1b1421';
  roomCtx.fillRect(0, deskY, w, h - deskY);

  // Cahaya lampu meja hangat
  const lampX = w * 0.86;
  const lampY = deskY - 55;
  const lampAura = roomCtx.createRadialGradient(lampX, lampY, 5, lampX, lampY, 160);
  lampAura.addColorStop(0, 'rgba(245, 173, 86, 0.45)');
  lampAura.addColorStop(1, 'rgba(245, 173, 86, 0)');
  roomCtx.fillStyle = lampAura;
  roomCtx.beginPath();
  roomCtx.arc(lampX, lampY, 160, 0, Math.PI * 2);
  roomCtx.fill();

  // Kap & Tiang Lampu Meja
  roomCtx.strokeStyle = '#3c2e47';
  roomCtx.lineWidth = 4;
  roomCtx.beginPath();
  roomCtx.moveTo(lampX, deskY);
  roomCtx.lineTo(lampX, lampY);
  roomCtx.stroke();

  roomCtx.fillStyle = scene.lampColor;
  roomCtx.beginPath();
  roomCtx.moveTo(lampX - 24, lampY + 12);
  roomCtx.lineTo(lampX + 24, lampY + 12);
  roomCtx.lineTo(lampX + 14, lampY - 12);
  roomCtx.lineTo(lampX - 14, lampY - 12);
  roomCtx.closePath();
  roomCtx.fill();

  // Partikel Animasi (Hujan / Bara Api / Kunang-kunang / Debu Cahaya)
  roomParticles.forEach((p) => {
    if (scene.particleType === 'rain') {
      roomCtx.strokeStyle = `rgba(195, 215, 245, ${p.alpha * 0.55})`;
      roomCtx.lineWidth = 1.2;
      roomCtx.beginPath();
      roomCtx.moveTo(p.x, p.y);
      roomCtx.lineTo(p.x + p.speedX * 2, p.y + p.len);
      roomCtx.stroke();
    } else {
      const pulse = 0.5 + 0.5 * Math.sin(p.phase);
      roomCtx.fillStyle = scene.particleType === 'embers'
        ? `rgba(255, 140, 70, ${p.alpha * pulse})`
        : `rgba(247, 220, 140, ${p.alpha * pulse})`;
      roomCtx.beginPath();
      roomCtx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      roomCtx.fill();
    }

    if (state.animEnabled) {
      p.x += p.speedX;
      p.y += p.speedY;
      p.phase += 0.04;

      if (p.y > h) { p.y = -10; p.x = Math.random() * w; }
      if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
      if (p.x < 0) p.x = w;
      if (p.x > w) p.x = 0;
    }
  });

  if (state.animEnabled) {
    roomAnimFrame = requestAnimationFrame(drawRoomScene);
  }
}

function redraw() {
  cancelAnimationFrame(roomAnimFrame);
  drawRoomScene();
}

function renderAnimToggle() {
  $('anim-dot').className = `w-2 h-2 rounded-full ${state.animEnabled ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-muted'}`;
  $('anim-status-text').textContent = state.animEnabled ? 'nyala' : 'mati';
  $('toggle-anim-btn').setAttribute('aria-pressed', state.animEnabled);
}

// ---------- Suasana ----------
function renderScenes() {
  $('active-scene-badge').textContent = currentScene().title;
  $('scenes-grid').innerHTML = content.scenes.map((scene) => {
    const active = scene.id === state.sceneId;
    return `<button type="button" data-scene-id="${scene.id}" aria-pressed="${active}"
      class="group text-left rounded-3xl overflow-hidden bg-night-850 border ${active ? 'border-amberwarm-500 ring-1 ring-amberwarm-500/40' : 'border-white/[0.08] hover:border-white/20'} transition-all duration-300 flex flex-col cursor-pointer">
      <div class="relative w-full h-44 p-4 flex flex-col justify-between overflow-hidden" style="background:linear-gradient(to bottom, ${scene.skyTop}, ${scene.skyBottom})">
        <div class="self-start px-3 py-1 rounded-full bg-night-950/75 text-[11px] font-medium text-ivory border border-white/10">${escapeHtml(scene.badge)}</div>
        <div class="w-24 h-24 rounded-full mx-auto blur-xl transition-transform duration-500 group-hover:scale-125" style="background:${scene.glowColor}"></div>
      </div>
      <div class="p-5 flex-1 flex flex-col justify-between space-y-4">
        <div class="space-y-1.5">
          <h3 class="font-serif text-xl font-semibold text-ivory">${escapeHtml(scene.title)}</h3>
          <p class="text-xs text-muted leading-relaxed">${escapeHtml(scene.desc)}</p>
        </div>
        <span class="text-xs font-semibold ${active ? 'text-amberwarm-400' : 'text-ivory/80'}">${active ? 'Sedang dipakai' : 'Pakai suasana ini'}</span>
      </div>
    </button>`;
  }).join('');
}

// ---------- Pomodoro (bertahan saat pindah halaman) ----------
const DURATION = { focus: 25 * 60, break: 5 * 60 };
const RING = 2 * Math.PI * 42;
const KEY = 'pomodoro';
let pomo = { mode: 'focus', remaining: DURATION.focus, endAt: null };
try { pomo = { ...pomo, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* abaikan */ }
let doneToday = 0;
let goal = 4;
const savePomo = () => { try { localStorage.setItem(KEY, JSON.stringify(pomo)); } catch { /* abaikan */ } };
const remaining = () => (pomo.endAt ? Math.max(0, Math.ceil((pomo.endAt - Date.now()) / 1000)) : pomo.remaining);
const tz = () => -new Date().getTimezoneOffset();

function renderPomo() {
  const left = remaining();
  $('pomo-time').textContent = formatTime(left);
  $('pomo-ring').style.strokeDashoffset = RING * (1 - left / DURATION[pomo.mode]);
  $('pomo-start-btn').textContent = pomo.endAt ? 'Jeda' : 'Mulai';
  for (const mode of ['focus', 'break']) {
    $(`pomo-tab-${mode}`).className = `px-3.5 py-1 rounded-full text-xs cursor-pointer transition ${mode === pomo.mode ? 'font-semibold bg-amberwarm-500 text-night-950' : 'font-medium text-muted hover:text-ivory'}`;
  }
  $('pomo-status-text').textContent = pomo.mode === 'focus'
    ? `${doneToday} dari ${goal} sesi selesai hari ini • waktunya belajar`
    : 'Istirahat sejenak • regangkan bahu & minum air';
}

function switchMode(mode) {
  pomo = { mode, remaining: DURATION[mode], endAt: null };
  savePomo();
  renderPomo();
}

async function tickPomo() {
  if (!pomo.endAt) return;
  if (remaining() > 0) return renderPomo();
  const finished = pomo.mode;
  switchMode(finished === 'focus' ? 'break' : 'focus');
  playBell();
  if (finished === 'focus') {
    ({ sessions: doneToday } = await api(`/focus?tz=${tz()}`, 'POST', { minutes: 25 }));
    renderPomo();
    showToast('Sesi fokus selesai! Waktunya istirahat 5 menit.', 'success');
  } else {
    showToast('Waktu istirahat selesai! Siap lanjut fokus.');
  }
}

function setupPomodoro() {
  $('pomo-tab-focus').addEventListener('click', () => switchMode('focus'));
  $('pomo-tab-break').addEventListener('click', () => switchMode('break'));
  $('pomo-reset-btn').addEventListener('click', () => switchMode(pomo.mode));
  $('pomo-start-btn').addEventListener('click', () => {
    if (pomo.endAt) pomo = { ...pomo, remaining: remaining(), endAt: null };
    else pomo.endAt = Date.now() + pomo.remaining * 1000;
    savePomo();
    renderPomo();
  });
  setInterval(tickPomo, 500);
}

// ---------- Tugas (disimpan di database) ----------
let todos = [];

function renderTodos() {
  const done = todos.filter((t) => t.done).length;
  $('todo-counter').textContent = `${done} dari ${todos.length} selesai`;
  $('todo-progress-bar').style.width = `${todos.length ? Math.round((done / todos.length) * 100) : 0}%`;
  $('todo-list').innerHTML = todos.length ? todos.map((t) => `
    <li class="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-night-950/75 border border-white/[0.07] hover:border-white/15 transition group">
      <button type="button" data-toggle="${t.id}" aria-pressed="${t.done}" class="flex items-center gap-3.5 flex-1 min-w-0 text-left cursor-pointer">
        <span class="w-5 h-5 flex-shrink-0 rounded-md flex items-center justify-center border ${t.done ? 'bg-emerald-400/85 border-emerald-400 text-night-950 font-bold' : 'border-white/25'}">${t.done ? '✓' : ''}</span>
        <span class="text-sm break-words min-w-0 ${t.done ? 'line-through text-muted' : 'text-ivory'}">${escapeHtml(t.text)}</span>
      </button>
      <button type="button" data-del="${t.id}" aria-label="Hapus tugas" class="sm:opacity-0 group-hover:opacity-100 focus:opacity-100 text-xs text-muted hover:text-rose-400 px-2 py-1 cursor-pointer">✕</button>
    </li>`).join('') : '<li class="text-sm text-muted px-1">Belum ada tugas. Tambahkan satu di bawah.</li>';
}

function setupTodos() {
  $('todo-list').addEventListener('click', async (e) => {
    const toggle = e.target.closest('[data-toggle]');
    const del = e.target.closest('[data-del]');
    if (toggle) {
      const todo = todos.find((t) => t.id === Number(toggle.dataset.toggle));
      Object.assign(todo, await api(`/todos/${todo.id}`, 'PATCH', { done: !todo.done }));
    } else if (del) {
      await api(`/todos/${del.dataset.del}`, 'DELETE');
      todos = todos.filter((t) => t.id !== Number(del.dataset.del));
    } else return;
    renderTodos();
  });
  $('todo-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('todo-input');
    const text = input.value.trim();
    if (!text) return;
    todos.push(await api('/todos', 'POST', { text }));
    input.value = '';
    renderTodos();
  });
  $('todo-input').maxLength = 200;
}

// ---------- Inisialisasi ----------
async function main() {
  const user = await setupAccount(); // lebih dulu, agar sesi tamu terbentuk sekali saja
  await loadState();
  const [list, stats] = await Promise.all([api('/todos'), api(`/focus?tz=${tz()}`)]);
  todos = list;
  doneToday = stats.sessions;
  goal = user.dailyGoal;

  const hour = new Date().getHours();
  const part = hour < 11 ? 'pagi' : hour < 15 ? 'siang' : hour < 18 ? 'sore' : 'malam';
  const greet = () => { $('hero-greeting').textContent = user.guest ? `Selamat ${part}, siap fokus` : `Selamat ${part}, ${user.displayName || user.username}`; };
  greet();
  document.addEventListener('account-changed', () => { goal = user.dailyGoal; greet(); renderPomo(); });

  setupPlayer();
  setupPomodoro();
  setupTodos();
  renderScenes();
  renderTodos();
  renderPomo();
  renderAnimToggle();

  window.addEventListener('resize', () => { resizeRoomCanvas(); redraw(); });
  resizeRoomCanvas();
  redraw();

  $('toggle-anim-btn').addEventListener('click', () => {
    state.animEnabled = !state.animEnabled;
    renderAnimToggle();
    redraw();
    savePreferences();
  });

  $('scenes-grid').addEventListener('click', (e) => {
    const card = e.target.closest('[data-scene-id]');
    if (!card) return;
    state.sceneId = card.dataset.sceneId;
    const scene = currentScene();
    // data suasana memakai skala 0-100, mixer memakai 0-1
    state.ambient = Object.fromEntries(Object.entries(scene.mix).map(([k, v]) => [k, v / 100]));
    renderScenes();
    renderMixer();
    applyVolumes();
    initRoomParticles();
    redraw();
    savePreferences();
    showToast(`Suasana diubah ke "${scene.title}"`);
  });
}

main();
