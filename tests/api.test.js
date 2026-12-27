import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createApp } from '../server/app.js';
import { openDatabase } from '../server/db.js';

let server, base;
before(async () => {
  server = createApp(openDatabase(':memory:')).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

function client() {
  let cookie = '';
  return async (path, method = 'GET', body) => {
    const res = await fetch(base + path, {
      method, headers: { cookie, ...(body && { 'content-type': 'application/json' }) },
      body: body && JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(/, (?=lofi_sid)/).at(-1).split(';')[0];
    return res;
  };
}

test('halaman utama dan Lab terpisah', async () => {
  assert.match(await (await fetch(base + '/')).text(), /id="scenes-grid"/);
  assert.match(await (await fetch(base + '/lab')).text(), /id="fft-canvas"/);
});

test('konten dari database', async () => {
  const data = await (await client()('/api/content')).json();
  assert.equal(data.scenes.length, 4);
  assert.equal(data.tracks.length, 4);
});

test('tugas milik tiap pengguna terpisah', async () => {
  const a = client(), b = client();
  const todo = await (await a('/api/todos', 'POST', { text: 'Belajar DSP' })).json();
  assert.equal((await (await a('/api/todos')).json()).length, 1);
  assert.equal((await (await b('/api/todos')).json()).length, 0);
  assert.equal((await b(`/api/todos/${todo.id}`, 'DELETE')).status, 404);
  assert.equal((await a(`/api/todos/${todo.id}`, 'PATCH', { done: true })).status, 200);
});

test('daftar mempertahankan data tamu, lalu bisa masuk lagi', async () => {
  const a = client();
  await a('/api/todos', 'POST', { text: 'Tugas tamu' });
  assert.equal((await a('/api/auth/register', 'POST', { username: 'rafi', password: 'rahasia123' })).status, 201);
  const b = client();
  assert.equal((await b('/api/auth/login', 'POST', { username: 'rafi', password: 'salah-sekali' })).status, 401);
  assert.equal((await b('/api/auth/login', 'POST', { username: 'RAFI', password: 'rahasia123' })).status, 200);
  assert.equal((await (await b('/api/todos')).json())[0].text, 'Tugas tamu');
});

test('hash SHA-256 cocok, berkas korup terdeteksi', async () => {
  const c = client();
  const [asset] = await (await c('/api/assets')).json();
  const hash = async (q) => createHash('sha256').update(Buffer.from(await (await c(`/api/assets/${asset.id}/file${q}`)).arrayBuffer())).digest('hex');
  assert.equal(await hash(''), asset.sha256);
  assert.notEqual(await hash('?corrupt=1'), asset.sha256);
});

test('throttling benar-benar memperlambat unduhan', async () => {
  const c = client();
  const layer = (await (await c('/api/assets')).json()).filter((x) => x.kind === 'layer').at(-1);
  const t0 = performance.now();
  const bytes = (await (await c(`/api/assets/${layer.id}/file?profile=slow3g`)).arrayBuffer()).byteLength;
  const expected = 400 + (bytes * 8) / 400;
  assert.ok(performance.now() - t0 >= expected * 0.9);
});

test('riwayat eksperimen dan sesi fokus tersimpan', async () => {
  const c = client();
  assert.equal((await c('/api/experiments', 'POST', { type: 'x', result: {} })).status, 400);
  assert.equal((await c('/api/experiments', 'POST', { type: 'network', result: { totalMs: 5 } })).status, 201);
  assert.equal((await (await c('/api/experiments')).json()).length, 1);
  const focus = await (await c('/api/focus', 'POST', { minutes: 25 })).json();
  assert.deepEqual({ ...focus }, { sessions: 1, minutes: 25 });
});
