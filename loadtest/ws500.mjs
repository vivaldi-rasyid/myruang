// Load test Unit 9.4 (NFR-P01, NFR-SC01): ≥500 koneksi Socket.IO bersamaan + latensi propagasi status + beban REST.
// Pengganti k6 (k6 tidak terpasang; mengunduhnya perlu izin) — memakai socket.io-client + autocannon.
// Jalankan: node ws500.mjs [--base http://localhost:3100] [--sockets 504] [--rounds 20] [--rest-seconds 15]
// Prasyarat: backend jalan pada --base; sandi admin seed dari env ADMIN_PASSWORD (default dev). Data uji bertanda "E2E-LOAD-" → hapus lewat backend/scripts/purge-e2e.ts.
import autocannon from 'autocannon';
import { io } from 'socket.io-client';
import { writeFileSync } from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://localhost:3100');
const N = Number(arg('sockets', 504));
const ROUNDS = Number(arg('rounds', 20));
const REST_S = Number(arg('rest-seconds', 15));
const USERS = 9; // login dibatasi 10/menit/IP → 1 admin + 9 mahasiswa; token dipakai ulang oleh ±56 soket per pengguna
const RUN = Date.now().toString(36);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'MyRuang-Dev-2026!';
const PW = 'E2e-Load-Sandi-123';
const api = (p) => `${BASE}/api/v1${p}`;

async function j(method, path, token, body) {
  const r = await fetch(api(path), { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : null };
}
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)] : NaN; };
const ms = (n) => Math.round(n * 10) / 10;

const out = { base: BASE, run: RUN, sockets: N, startedAt: new Date().toISOString() };
const sockets = [];
let adminToken, roomId;
const userIds = [];
try {
  // ── Siapkan data ──
  const a = await j('POST', '/auth/login', null, { email: 'admin.demo@telkomuniversity.ac.id', password: ADMIN_PASSWORD });
  if (a.status !== 200) throw new Error(`login admin gagal (${a.status}) — set ADMIN_PASSWORD`);
  adminToken = a.body.accessToken;
  const b = await j('GET', '/buildings', adminToken);
  const room = await j('POST', '/admin/rooms', adminToken, { buildingId: b.body.data[0].id, number: `L${RUN}`.toUpperCase().slice(0, 9), name: `E2E-LOAD-${RUN} Ruang`, floor: 1, capacity: 30, isActive: true, facilities: [] });
  if (room.status !== 201) throw new Error(`buat ruangan gagal: ${JSON.stringify(room.body)}`);
  roomId = room.body.id;
  const tokens = [];
  for (let i = 0; i < USERS; i++) {
    const email = `e2e-load-${RUN}-${i}@student.telkomuniversity.ac.id`;
    const u = await j('POST', '/admin/users', adminToken, { name: `E2E-LOAD-${RUN} ${i}`, email, role: 'STUDENT', password: PW });
    if (u.status !== 201) throw new Error(`buat user gagal: ${JSON.stringify(u.body)}`);
    userIds.push(u.body.user.id);
    const l = await j('POST', '/auth/login', null, { email, password: PW });
    if (l.status !== 200) throw new Error(`login user ${i} gagal (${l.status}) — kena rate limit?`);
    // akun buatan admin wajib ganti sandi dulu (jika tidak, soket ditolak) → ganti, pakai token baru
    const ch = await j('POST', '/auth/change-password', l.body.accessToken, { currentPassword: PW, newPassword: PW + '9' });
    if (ch.status !== 200) throw new Error(`ganti sandi user ${i} gagal (${ch.status})`);
    tokens.push(ch.body.accessToken);
  }

  // ── 1. Buka N koneksi WS bersamaan ──
  const connectMs = [];
  const errors = [];
  const t0 = performance.now();
  await Promise.all(Array.from({ length: N }, (_, i) => new Promise((resolve) => {
    const s0 = performance.now();
    const s = io(BASE, { auth: { token: tokens[i % USERS] }, transports: ['websocket'], reconnection: false, forceNew: true });
    s.recv = new Map(); // seq → waktu terima
    s.on('connect', () => {
      connectMs.push(performance.now() - s0);
      s.emit('rooms:watch-all', () => s.emit('rooms:subscribe', [roomId], () => resolve()));
    });
    s.on('connect_error', (e) => { errors.push(e.message); resolve(); });
    s.on('room:status', (p) => { if (p.roomId === roomId) s.lastEvent = { status: p.status.status, at: performance.now() }; s.recv.set(`${p.roomId}:${p.at}`, performance.now()); });
    sockets.push(s);
  })));
  const connected = sockets.filter((s) => s.connected).length;
  out.connect = { requested: N, connected, errors: errors.length, errorSample: [...new Set(errors)].slice(0, 3), totalMs: ms(performance.now() - t0), p50: ms(pct(connectMs, 50)), p95: ms(pct(connectMs, 95)), max: ms(Math.max(...connectMs)) };
  console.log('koneksi', out.connect);

  // ── 2. Latensi propagasi status (admin override → semua klien) ──
  const lat = []; // semua latensi per klien per putaran
  const roundMax = [];
  let missed = 0;
  for (let r = 0; r < ROUNDS; r++) {
    const want = r % 2 === 0 ? 'OCCUPIED' : 'AVAILABLE';
    for (const s of sockets) s.lastEvent = null;
    const send = performance.now();
    const res = r % 2 === 0 ? await j('PUT', `/admin/rooms/${roomId}/status`, adminToken, { status: 'OCCUPIED', reason: 'load' }) : await j('DELETE', `/admin/rooms/${roomId}/status`, adminToken);
    if (res.status !== 200) throw new Error(`override gagal ${res.status}`);
    const ack = performance.now();
    const deadline = ack + 5000;
    while (performance.now() < deadline && sockets.some((s) => s.connected && s.lastEvent?.status !== want)) await new Promise((r2) => setTimeout(r2, 5));
    const ls = [];
    for (const s of sockets) {
      if (!s.connected) continue;
      if (s.lastEvent?.status === want) ls.push(s.lastEvent.at - send); else missed++;
    }
    lat.push(...ls);
    roundMax.push(Math.max(...ls));
    await new Promise((r2) => setTimeout(r2, 100));
  }
  out.propagation = { rounds: ROUNDS, samples: lat.length, missedDeliveries: missed, p50: ms(pct(lat, 50)), p95: ms(pct(lat, 95)), p99: ms(pct(lat, 99)), max: ms(Math.max(...lat)), worstRoundMax: ms(Math.max(...roundMax)), unit: 'ms (dari kirim permintaan admin sampai diterima klien, termasuk waktu PUT)' };
  console.log('propagasi', out.propagation);

  // ── 3. Beban REST (status ≤ 2 dtk) saat koneksi WS tetap terbuka ──
  const rest = async (title, path, connections) => {
    const r = await autocannon({ url: api(path), connections, duration: REST_S, headers: { authorization: `Bearer ${tokens[0]}` } });
    return { title, path, connections, requests: r.requests.total, rps: ms(r.requests.average), errors: r.errors, non2xx: r.non2xx, timeouts: r.timeouts, latency: { p50: r.latency.p50, p90: r.latency.p90, p97_5: r.latency.p97_5, p99: r.latency.p99, max: r.latency.max, unit: 'ms' } };
  };
  out.rest = [];
  for (const [t, p, c] of [['daftar ruangan', `/rooms?pageSize=20`, 50], ['daftar ruangan (beban 200 koneksi)', `/rooms?pageSize=20`, 200], ['detail ruangan', `/rooms/${roomId}`, 100], ['status ruangan', `/rooms/${roomId}/status`, 100]]) {
    const r = await rest(t, p, c);
    out.rest.push(r);
    console.log('REST', r.title, `${r.connections}c`, `p50=${r.latency.p50} p99=${r.latency.p99} max=${r.latency.max} rps=${r.rps} non2xx=${r.non2xx} err=${r.errors}`);
  }
  out.stillConnected = sockets.filter((s) => s.connected).length;
  console.log('masih terhubung setelah beban:', out.stillConnected);
} catch (e) {
  out.fatal = String(e);
  console.error('GAGAL:', e);
} finally {
  for (const s of sockets) s.disconnect();
  if (adminToken) {
    if (roomId) await j('DELETE', `/admin/rooms/${roomId}`, adminToken).catch(() => {});
    for (const id of userIds) await j('DELETE', `/admin/users/${id}`, adminToken).catch(() => {});
  }
  out.finishedAt = new Date().toISOString();
  writeFileSync(`load-result-${RUN}.json`, JSON.stringify(out, null, 2));
  console.log(`hasil → loadtest/load-result-${RUN}.json`);
  process.exit(out.fatal ? 1 : 0);
}
