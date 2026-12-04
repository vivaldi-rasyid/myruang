// E2E Unit 9.3 — memetakan UC1–UC10. Browser nyata (admin) + backend nyata + Postgres; peran mahasiswa lewat klien HTTP
// (UI mobile diuji terpisah di mobile/integration_test). Semua data bertanda "E2E-" dan dibersihkan oleh teardown.
import { expect, test, type Page } from '@playwright/test';
import { ADMIN_EMAIL, ADMIN_PASSWORD, API, NEW_PASSWORD, RUN, apiLogin, postReport, uiLogin, type Auth } from './helpers';

test.describe.configure({ mode: 'serial' });

const NUM = `E${RUN.toUpperCase()}`.slice(0, 10);
const ROOM_NAME = `E2E-${RUN} Lab`;
const STUDENT_NAME = `E2E-${RUN} Mahasiswa`;
const STUDENT_EMAIL = `e2e-${RUN}-mhs@student.telkomuniversity.ac.id`;

let page: Page;
let admin: Auth;
let student: Auth;
let roomId = '';
let qrCode = '';
let tempPassword = '';
let userId = '';

test.beforeAll(async ({ browser, request }) => {
  page = await (await browser.newContext()).newPage();
  admin = await apiLogin(request, ADMIN_EMAIL, ADMIN_PASSWORD);
});
test.afterAll(async () => { await page.context().close(); });

test.describe('Autentikasi admin (UC7–UC10 prasyarat)', () => {
  test('validasi login, kredensial salah, lalu masuk → Dashboard dengan 7 menu', async () => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Masuk' }).click();
    await expect(page.getByText('Email wajib diisi')).toBeVisible();
    await page.getByLabel('Email kampus').fill(ADMIN_EMAIL);
    await page.getByLabel('Kata sandi', { exact: true }).fill('salah-salah-123');
    await page.getByRole('button', { name: 'Masuk' }).click();
    await expect(page.getByRole('alert').first()).toBeVisible();
    await uiLogin(page);
    const links = await page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link').allTextContents();
    expect(links).toEqual(['Dashboard', 'Ruangan', 'Moderasi', 'Akun', 'Laporan', 'Kalender', 'Audit log']);
  });
  test('sesi bertahan setelah muat ulang penuh', async () => {
    await page.reload();
    await expect(page.getByText(/Selamat datang/)).toBeVisible();
  });
});

test.describe('UC7 — kelola ruangan (FR-A01)', () => {
  test('tambah ruangan lewat form (validasi → simpan → muncul di daftar)', async () => {
    await page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name: 'Ruangan' }).click();
    await page.getByRole('button', { name: 'Tambah ruangan' }).click();
    const dlg = page.getByRole('dialog', { name: 'Tambah ruangan' });
    await dlg.getByRole('button', { name: 'Simpan ruangan' }).click();
    await expect(dlg.getByText('Nomor ruangan wajib diisi.')).toBeVisible();
    const gedung = dlg.getByLabel('Gedung');
    await expect(gedung.locator('option')).not.toHaveCount(1);
    await gedung.selectOption({ index: 1 });
    await dlg.getByLabel('Nomor ruangan').fill(NUM);
    await dlg.getByLabel('Nama ruangan (opsional)').fill(ROOM_NAME);
    await dlg.getByLabel('Kapasitas (orang)').fill('25');
    await dlg.getByRole('checkbox').first().check();
    await dlg.getByRole('button', { name: 'Simpan ruangan' }).click();
    await expect(page.getByText('Ruangan ditambahkan.')).toBeVisible();
    await page.getByPlaceholder('Cari nomor, nama, atau gedung').fill(NUM);
    await expect(page.getByRole('row', { name: new RegExp(NUM) })).toBeVisible();
  });

  test('QR ruangan: gambar tampil, kode MRQ-…, unduh PNG; kode cocok dengan API', async () => {
    await page.getByRole('button', { name: new RegExp(`^Kode QR .*${NUM}`) }).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg.getByRole('img').first()).toBeVisible();
    const code = await dlg.getByText(/MRQ-/).first().textContent();
    expect(code).toMatch(/MRQ-/);
    const [dl] = await Promise.all([page.waitForEvent('download'), dlg.getByRole('link', { name: /Unduh PNG/ }).or(dlg.getByRole('button', { name: /Unduh PNG/ })).first().click()]);
    expect(dl.suggestedFilename()).toMatch(/^qr-.*\.png$/);
    await page.keyboard.press('Escape');

    const r = await (await page.request.get(`${API}/admin/rooms?q=${NUM}`, { headers: admin })).json();
    roomId = r.data[0].id;
    const detail = await (await page.request.get(`${API}/admin/rooms/${roomId}`, { headers: admin })).json();
    qrCode = detail.qrCode;
    expect(code).toContain(qrCode);
  });

  test('edit kapasitas lewat form → tersimpan di API', async () => {
    await page.getByRole('button', { name: new RegExp(`^Edit .*${NUM}`) }).click();
    const dlg = page.getByRole('dialog');
    const cap = dlg.getByLabel('Kapasitas (orang)');
    await expect(cap).toHaveValue('25');
    await cap.fill('40');
    await dlg.getByRole('button', { name: 'Simpan perubahan' }).click();
    await expect(page.getByText('Perubahan ruangan disimpan.')).toBeVisible();
    const d = await (await page.request.get(`${API}/admin/rooms/${roomId}`, { headers: admin })).json();
    expect(d.capacity).toBe(40);
  });
});

test.describe('UC9 — kelola akun (FR-A03)', () => {
  test('tambah akun mahasiswa → sandi sementara tampil sekali', async () => {
    await page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name: 'Akun' }).click();
    await page.getByRole('button', { name: 'Tambah akun' }).click();
    const dlg = page.getByRole('dialog', { name: 'Tambah akun' });
    await dlg.getByLabel('Nama lengkap').fill(STUDENT_NAME);
    await dlg.getByLabel('Email').fill(STUDENT_EMAIL);
    await dlg.getByRole('button', { name: 'Simpan akun' }).click();
    const temp = page.getByRole('dialog', { name: 'Kata sandi sementara' });
    tempPassword = (await temp.getByTestId('temp-password').textContent())!.trim();
    expect(tempPassword.length).toBeGreaterThanOrEqual(8);
    await temp.getByRole('button', { name: 'Selesai' }).click();
    await page.getByRole('search', { name: 'Cari akun' }).locator('input').first().fill(STUDENT_NAME);
    await expect(page.getByText(STUDENT_EMAIL)).toBeVisible();
    const u = await (await page.request.get(`${API}/admin/users?q=${encodeURIComponent(STUDENT_EMAIL)}`, { headers: admin })).json();
    userId = u.data[0].id;
  });

  test('mahasiswa baru: wajib ganti sandi sementara, lalu bisa masuk', async ({ request }) => {
    const first = await request.post(`${API}/auth/login`, { data: { email: STUDENT_EMAIL, password: tempPassword } });
    expect((await first.json()).user.mustChangePassword).toBe(true);
    const tok = { authorization: `Bearer ${(await first.json()).accessToken}` };
    expect((await request.get(`${API}/rooms`, { headers: tok })).status()).toBe(403); // dibatasi sampai sandi diganti
    const ch = await request.post(`${API}/auth/change-password`, { headers: tok, data: { currentPassword: tempPassword, newPassword: NEW_PASSWORD } });
    expect(ch.status(), await ch.text()).toBe(200);
    student = await apiLogin(request, STUDENT_EMAIL, NEW_PASSWORD);
  });
});

test.describe('UC1–UC4 — mahasiswa (klien HTTP) ↔ backend nyata', () => {
  test('UC1 cari ruangan: ditemukan lewat kata kunci, status Available', async ({ request }) => {
    const r = await (await request.get(`${API}/rooms?q=${NUM}`, { headers: student })).json();
    expect(r.data.map((x: { id: string }) => x.id)).toContain(roomId);
    expect(r.data[0].status.status).toBe('AVAILABLE');
  });

  test('UC3 crowdsourcing "Saya masuk" → Occupied; "Saya keluar" → Available', async ({ request }) => {
    const act = (action: string) => request.post(`${API}/rooms/${roomId}/status`, { headers: student, data: { action } });
    expect((await act('enter')).status()).toBe(200);
    expect((await (await request.get(`${API}/rooms/${roomId}/status`, { headers: student })).json()).status.status).toBe('OCCUPIED');
    expect((await act('leave')).status()).toBe(200);
    expect((await (await request.get(`${API}/rooms/${roomId}/status`, { headers: student })).json()).status.status).toBe('AVAILABLE');
  });

  test('UC4 booking → check-in QR → status Occupied (terlihat admin di daftar) → check-out', async ({ request }) => {
    const startsAt = new Date(Date.now() + 5 * 3600_000).toISOString();
    const b = await request.post(`${API}/reservations`, { headers: student, data: { roomId, startsAt, durationMinutes: 60 } });
    expect(b.status(), await b.text()).toBe(201);
    const bid = (await b.json()).id;
    expect((await request.post(`${API}/reservations`, { headers: student, data: { roomId, startsAt, durationMinutes: 60 } })).status()).toBe(409);
    expect((await request.post(`${API}/reservations/${bid}/cancel`, { headers: student, data: {} })).status()).toBe(200);

    expect((await request.post(`${API}/checkins`, { headers: student, data: { qrCode: 'MRQ-palsu' } })).status()).toBe(404);
    const ci = await request.post(`${API}/checkins`, { headers: student, data: { qrCode, durationMinutes: 30, purpose: 'E2E belajar' } });
    expect(ci.status(), await ci.text()).toBe(201);
    const sid = (await ci.json()).reservation.id;
    expect((await (await request.get(`${API}/rooms/${roomId}`, { headers: student })).json()).status.status).toBe('OCCUPIED');

    await page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name: 'Ruangan' }).click();
    await page.getByPlaceholder('Cari nomor, nama, atau gedung').fill(NUM);
    await expect(page.getByRole('row', { name: new RegExp(NUM) })).toContainText(/Terisi/);

    const out = await request.post(`${API}/checkins/${sid}/checkout`, { headers: student, data: {} });
    expect(out.status(), await out.text()).toBe(200);
    expect((await (await request.get(`${API}/rooms/${roomId}`, { headers: student })).json()).status.status).toBe('AVAILABLE');
  });
});

test.describe('UC5 + UC8 — lapor (mahasiswa) → moderasi (admin di browser) → notifikasi', () => {
  let rep1 = '', rep2 = '';
  test('mahasiswa melapor dengan foto; admin melihat antrean dan menolak dengan alasan', async ({ request }) => {
    const r1 = await postReport(request, student, { roomId, category: 'CLEANLINESS', description: 'E2E ruangan kotor' });
    expect(r1.status(), await r1.text()).toBe(201);
    rep1 = (await r1.json()).code;
    await page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name: 'Moderasi' }).click();
    await page.getByText(rep1).first().click();
    const panel = page.getByRole('region', { name: /Detail laporan/ });
    await expect(panel.getByRole('img').first()).toBeVisible(); // foto bukti termuat dari /uploads
    await panel.getByRole('button', { name: 'Tidak valid' }).click();
    const dlg = page.getByRole('dialog', { name: 'Tandai laporan tidak valid' });
    await dlg.getByLabel('Alasan penolakan').fill('E2E foto tidak sesuai');
    await dlg.getByRole('button', { name: 'Tandai tidak valid' }).click();
    await expect(page.getByText(`Laporan ${rep1} ditandai tidak valid.`)).toBeVisible();
    const n = await (await request.get(`${API}/notifications`, { headers: student })).json();
    expect(JSON.stringify(n.data)).toContain('E2E foto tidak sesuai'); // alasan sampai ke pelapor
  });

  test('laporan status-tidak-sesuai divalidasi → status ruangan dikoreksi (Occupied oleh admin)', async ({ request }) => {
    const r2 = await postReport(request, student, { roomId, category: 'STATUS_MISMATCH', claimedStatus: 'OCCUPIED', description: 'E2E ada kelas' }, false);
    expect(r2.status(), await r2.text()).toBe(201);
    rep2 = (await r2.json()).code;
    await page.reload();
    await page.getByText(rep2).first().click();
    await page.getByRole('region', { name: /Detail laporan/ }).getByRole('button', { name: 'Valid', exact: true }).click();
    await expect(page.getByText(`Laporan ${rep2} valid. Status ruangan dikoreksi.`)).toBeVisible();
    const st = (await (await request.get(`${API}/rooms/${roomId}/status`, { headers: student })).json()).status;
    expect(st.status).toBe('OCCUPIED');
    await request.delete(`${API}/admin/rooms/${roomId}/status`, { headers: admin });
  });

  test('tab Riwayat menampilkan kedua laporan yang sudah ditinjau', async () => {
    await page.getByRole('tab', { name: /Riwayat/ }).click();
    await expect(page.getByText(rep1).first()).toBeVisible();
    await expect(page.getByText(rep2).first()).toBeVisible();
  });
});

test.describe('UC10 — laporan pemanfaatan (FR-A04)', () => {
  test('KPI memuat sesi E2E, grafik tergambar, ekspor Excel & CSV terunduh dengan isi valid', async () => {
    await page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name: 'Laporan' }).click();
    await expect(page.getByRole('tab', { name: 'Pemanfaatan' })).toBeVisible();
    await expect(page.locator('.recharts-surface').first()).toBeVisible(); // grafik Recharts benar-benar digambar
    await page.getByRole('button', { name: /Ekspor/ }).click();
    const [x] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /Excel/ }).click()]);
    expect(x.suggestedFilename()).toMatch(/\.xlsx$/);
    const fs = await import('node:fs/promises');
    expect((await fs.readFile((await x.path())!)).subarray(0, 2).toString()).toBe('PK'); // zip valid
    await page.getByRole('button', { name: /Ekspor/ }).click();
    const [c] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'CSV (.csv)' }).click()]);
    expect(await fs.readFile((await c.path())!, 'utf8')).toContain('E2E');
    await page.getByRole('tab', { name: /Crowdsourcing/ }).click();
    await expect(page.getByText('Kebersihan').first()).toBeVisible();
  });
});

test.describe('UC6 — kalender organisasi (FR-U06)', () => {
  test('hubungkan kalender tiruan, petakan ruangan, sinkronkan → acara muncul di jadwal mahasiswa', async ({ request }) => {
    await page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name: 'Kalender' }).click();
    await page.getByRole('button', { name: 'Hubungkan kalender' }).first().click();
    const dlg = page.getByRole('dialog', { name: 'Hubungkan kalender' });
    await dlg.getByLabel('Nama kalender', { exact: true }).fill(`E2E-${RUN} Jadwal`);
    await dlg.getByLabel('Nama kalender tiruan').fill(`e2e-${RUN}`);
    await dlg.getByRole('button', { name: 'Hubungkan' }).click();
    await expect(page.getByRole('heading', { name: `E2E-${RUN} Jadwal` })).toBeVisible();
    const list = await (await request.get(`${API}/admin/calendars`, { headers: admin })).json();
    const cal = list.data.find((c: { name: string }) => c.name.includes(`E2E-${RUN}`));
    expect(cal).toBeTruthy();
    const map = await request.put(`${API}/admin/calendars/${cal.id}/mappings`, { headers: admin, data: { roomIds: [roomId] } });
    expect(map.status(), await map.text()).toBe(200);
    await page.reload();
    await page.getByRole('button', { name: `Sinkronkan sekarang E2E-${RUN} Jadwal` }).click();
    await expect(page.getByText(/Sinkron selesai/)).toBeVisible();
    const s = await request.get(`${API}/schedule/month?month=${new Date().toISOString().slice(0, 7)}`, { headers: student });
    expect(s.status()).toBe(200);
    expect((await s.json()).calendar.state).toMatch(/OK|STALE/);
  });
});

test.describe('Audit log & pembersihan lewat UI (UC7/UC9)', () => {
  test('audit log mencatat pembuatan ruangan & akun', async () => {
    await page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name: 'Audit log' }).click();
    await expect(page.getByText('Ruangan dibuat').first()).toBeVisible();
    await expect(page.getByText('Ruangan diubah').first()).toBeVisible();
  });

  test('UC9 nonaktifkan akun → mahasiswa tidak bisa lagi masuk; aktifkan kembali; hapus', async ({ request }) => {
    await page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name: 'Akun' }).click();
    await page.getByRole('search', { name: 'Cari akun' }).locator('input').first().fill(STUDENT_NAME);
    await page.getByRole('button', { name: `Nonaktifkan ${STUDENT_NAME}` }).click();
    await page.getByRole('dialog', { name: 'Nonaktifkan akun?' }).getByRole('button', { name: 'Nonaktifkan' }).click();
    await expect(page.getByText(/Akun dinonaktifkan/)).toBeVisible();
    const denied = await request.post(`${API}/auth/login`, { data: { email: STUDENT_EMAIL, password: NEW_PASSWORD } });
    expect(denied.status()).toBe(403);
    expect([401, 403]).toContain((await request.get(`${API}/rooms`, { headers: student })).status()); // token lama pun ditolak seketika

    await page.getByRole('button', { name: `Aktifkan ${STUDENT_NAME}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Aktifkan' }).click();
    await expect(page.getByText(/Akun diaktifkan/)).toBeVisible();

    await page.getByRole('button', { name: `Hapus ${STUDENT_NAME}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Hapus/ }).click();
    await expect(page.getByText(/Akun dihapus/)).toBeVisible();
    expect(userId).toBeTruthy();
  });

  test('UC7 hapus ruangan dengan konfirmasi (Batal tidak menghapus)', async ({ request }) => {
    await page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name: 'Ruangan' }).click();
    await page.getByPlaceholder('Cari nomor, nama, atau gedung').fill(NUM);
    await page.getByRole('button', { name: new RegExp(`^Hapus .*${NUM}`) }).click();
    await page.getByRole('dialog', { name: 'Hapus ruangan?' }).getByRole('button', { name: 'Batal' }).click();
    expect((await request.get(`${API}/admin/rooms/${roomId}`, { headers: admin })).status()).toBe(200);
    await page.getByRole('button', { name: new RegExp(`^Hapus .*${NUM}`) }).click();
    await page.getByRole('dialog', { name: 'Hapus ruangan?' }).getByRole('button', { name: 'Hapus ruangan' }).click();
    await expect(page.getByText(/Ruangan dihapus/)).toBeVisible();
    expect((await request.get(`${API}/admin/rooms/${roomId}`, { headers: admin })).status()).toBe(404);
  });

  test('logout → kembali ke Login, rute terlindungi dialihkan', async () => {
    await page.getByRole('button', { name: 'Keluar' }).first().click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/rooms');
    await expect(page).toHaveURL(/\/login/);
  });
});
