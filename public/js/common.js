import { api } from './api.js';

export const $ = (id) => document.getElementById(id);
export const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const formatTime = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export function showToast(message, type = 'info') {
  const colors = { info: 'border-amberwarm-500/40 text-ivory', success: 'border-emerald-500/40 text-emerald-200', danger: 'border-rose-500/40 text-rose-200' };
  const toast = document.createElement('div');
  toast.className = `pointer-events-auto glass-card px-4 py-3 rounded-2xl border ${colors[type]} text-xs sm:text-sm shadow-xl transition-all duration-300 translate-y-2 opacity-0`;
  toast.textContent = `${type === 'danger' ? '⚠️' : type === 'success' ? '✅' : '🌙'}  ${message}`;
  $('toast-container').appendChild(toast);
  requestAnimationFrame(() => toast.classList.remove('translate-y-2', 'opacity-0'));
  setTimeout(() => {
    toast.classList.add('translate-y-2', 'opacity-0');
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}

window.addEventListener('unhandledrejection', (e) => showToast(e.reason?.message || 'Terjadi kesalahan', 'danger'));

/** Tombol Masuk/akun di navbar. Mengembalikan data pengguna saat ini. */
export async function setupAccount() {
  let user = await api('/me');
  const modal = $('login-modal');
  const login = $('login-form');
  const account = $('account-form');
  let registering = false;

  const toggle = (open) => { modal.classList.toggle('hidden', !open); modal.classList.toggle('flex', open); };
  const render = () => {
    $('user-display-name').textContent = user.guest ? 'Masuk' : user.displayName || user.username;
    login.classList.toggle('hidden', !user.guest);
    account.classList.toggle('hidden', user.guest);
    $('auth-title').textContent = user.guest ? (registering ? 'Buat akun' : 'Masuk ke Lofi Study Room') : `Akun ${user.username}`;
    $('auth-help').classList.toggle('hidden', !user.guest);
    account.elements.displayName.value = user.displayName || '';
    account.elements.dailyGoal.value = String(user.dailyGoal);
    $('display-name-input').classList.toggle('hidden', !registering);
    $('auth-submit').textContent = registering ? 'Daftar' : 'Masuk';
    $('auth-switch').textContent = registering ? 'Sudah punya akun? Masuk' : 'Belum punya akun? Daftar';
  };

  $('open-login-btn').addEventListener('click', () => { $('auth-error').textContent = ''; render(); toggle(true); });
  $('close-login-btn').addEventListener('click', () => toggle(false));
  modal.addEventListener('click', (e) => e.target === modal && toggle(false));
  document.addEventListener('keydown', (e) => e.key === 'Escape' && toggle(false));
  $('auth-switch').addEventListener('click', () => { registering = !registering; $('auth-error').textContent = ''; render(); });

  login.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api(`/auth/${registering ? 'register' : 'login'}`, 'POST', Object.fromEntries(new FormData(login)));
      location.reload();
    } catch (err) {
      $('auth-error').textContent = err.message;
    }
  });
  account.addEventListener('submit', async (e) => {
    e.preventDefault();
    Object.assign(user, await api('/me', 'PATCH', { displayName: account.elements.displayName.value, dailyGoal: Number(account.elements.dailyGoal.value) }));
    render();
    toggle(false);
    document.dispatchEvent(new CustomEvent('account-changed'));
    showToast('Profil disimpan.', 'success');
  });
  $('logout-btn').addEventListener('click', async () => { await api('/auth/logout', 'POST'); location.reload(); });

  render();
  return user;
}
