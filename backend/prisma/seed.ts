// Seed dev MyRuang — data sintetis deterministik (bukan data nyata). Jalankan: npm run prisma:seed
import 'dotenv/config';
import { type Prisma } from '@prisma/client';
import { createPrisma } from '../src/lib/db.js';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// createPrisma(): bila DEMO_NOW diisi (npm run demo:reset), createdAt/updatedAt otomatis ikut tanggal demo.
const prisma = createPrisma();
const PASSWORD = process.env.SEED_PASSWORD ?? 'MyRuang-Dev-2026!';

// PRNG deterministik agar seed bisa diulang
let s = 20261208;
const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

// Foto contoh (prisma/seed-images/*.jpg) disalin ke folder unggahan agar tampil di aplikasi.
// Beberapa ruangan memakai foto yang sama (8 foto untuk 20 ruangan).
const IMG_SRC = fileURLToPath(new URL('./seed-images/', import.meta.url));
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR ?? 'uploads');
function copySeedImage(key: string, sub: 'rooms' | 'reports') {
  const from = path.join(IMG_SRC, `${key}.jpg`);
  if (!fs.existsSync(from)) return null; // tanpa berkas: foto dilewati (aplikasi menampilkan placeholder)
  fs.mkdirSync(path.join(UPLOAD_DIR, sub), { recursive: true });
  fs.copyFileSync(from, path.join(UPLOAD_DIR, sub, `${key}.jpg`));
  return `/uploads/${sub}/${key}.jpg`;
}
const ROOM_PHOTO: Record<string, string> = {
  'TN-2.03': 'kelas-1', 'TN-2.04': 'kelas-2', 'TN-3.07': 'kelas-1', 'TN-1.05': 'kelas-2', 'TN-4.01': 'diskusi',
  'GKU-1.12': 'kuliah-besar', 'GKU-1.14': 'kuliah-besar', 'GKU-2.05': 'kelas-1', 'GKU-3.1': 'lab-multimedia',
  'GKU-SEM-B': 'seminar', 'GKU-SEM-A': 'seminar',
  'FIF-2.1': 'lab-komputer', 'FIF-2.2': 'lab-komputer', 'FIF-3.3': 'kelas-1', 'FIF-3.4': 'kelas-2', 'FIF-4.2': 'kelas-2',
  'PERPUS-4.2': 'diskusi', 'PERPUS-4.3': 'diskusi', 'PERPUS-1.1': 'lab-multimedia', 'PERPUS-2.1': 'baca-kelompok',
};
const REPORT_PHOTO: Record<string, string> = {
  STATUS_MISMATCH: 'laporan-status', FACILITY_DAMAGE: 'laporan-fasilitas', CLEANLINESS: 'laporan-kebersihan',
};

const HOUR = 3600_000;
// Semua data demo relatif terhadap WAKTU SEED (agar status/jadwal selalu "hari ini" saat demo).
// Untuk data tetap (mis. cocok dengan desain Figma, Senin 8 Des 2026 10:00 WIB): SEED_NOW=2026-12-08T03:00:00Z
const NOW = process.env.SEED_NOW ? new Date(process.env.SEED_NOW) : new Date();

async function main() {
  const hash = await bcrypt.hash(PASSWORD, 10);

  // ── Gedung & fasilitas
  const buildingData = [
    { code: 'TN', name: 'Tokong Nanas', address: 'Kampus Telkom University, Bandung' },
    { code: 'GKU', name: 'Gedung Kuliah Umum', address: 'Kampus Telkom University, Bandung' },
    { code: 'FIF', name: 'Fakultas Informatika', address: 'Kampus Telkom University, Bandung' },
    { code: 'PERPUS', name: 'Perpustakaan', address: 'Kampus Telkom University, Bandung' },
  ];
  const buildings: Record<string, string> = {};
  for (const b of buildingData) {
    const r = await prisma.building.upsert({ where: { code: b.code }, update: {}, create: b });
    buildings[b.code] = r.id;
  }
  const facilityNames: [string, string][] = [['AC', 'snowflake'], ['Proyektor', 'projector'], ['Papan tulis', 'presentation'], ['Colokan', 'plug'], ['Wi-Fi', 'wifi'], ['PC', 'monitor'], ['Sound system', 'speaker'], ['Mikrofon', 'mic']];
  const fac: Record<string, string> = {};
  for (const [name, icon] of facilityNames) {
    const r = await prisma.facility.upsert({ where: { name }, update: {}, create: { name, icon } });
    fac[name] = r.id;
  }

  // ── Ruangan (20)
  const roomDefs: [string, string, string | null, number, number, string[]][] = [
    ['TN', '2.03', null, 2, 40, ['AC', 'Proyektor', 'Papan tulis', 'Wi-Fi']],
    ['TN', '2.04', null, 2, 36, ['AC', 'Proyektor', 'Wi-Fi']],
    ['TN', '3.07', null, 3, 45, ['AC', 'Proyektor', 'Wi-Fi']],
    ['TN', '1.05', null, 1, 30, ['AC', 'Papan tulis', 'Colokan']],
    ['TN', '4.01', 'Ruang Diskusi 4.01', 4, 12, ['AC', 'Papan tulis', 'Colokan', 'Wi-Fi']],
    ['GKU', '1.12', null, 1, 60, ['AC', 'Proyektor', 'Sound system', 'Wi-Fi']],
    ['GKU', '1.14', null, 1, 60, ['AC', 'Proyektor', 'Sound system']],
    ['GKU', '2.05', null, 2, 50, ['AC', 'Proyektor', 'Wi-Fi']],
    ['GKU', '3.1', 'Lab Multimedia 3.1', 3, 30, ['AC', 'PC', 'Proyektor', 'Wi-Fi']],
    ['GKU', 'SEM-B', 'Ruang Seminar B', 2, 80, ['AC', 'Proyektor', 'Mikrofon', 'Sound system']],
    ['GKU', 'SEM-A', 'Ruang Seminar A', 2, 120, ['AC', 'Proyektor', 'Mikrofon', 'Sound system', 'Wi-Fi']],
    ['FIF', '2.1', 'Lab Jaringan 2.1', 2, 28, ['AC', 'PC', 'Wi-Fi']],
    ['FIF', '2.2', 'Lab Pemrograman 2.2', 2, 32, ['AC', 'PC', 'Proyektor', 'Wi-Fi']],
    ['FIF', '3.3', null, 3, 40, ['AC', 'Proyektor', 'Papan tulis']],
    ['FIF', '3.4', null, 3, 40, ['AC', 'Proyektor', 'Papan tulis']],
    ['FIF', '4.2', null, 4, 24, ['AC', 'Papan tulis', 'Wi-Fi']],
    ['PERPUS', '4.2', 'Ruang Diskusi 4.2', 4, 12, ['AC', 'Papan tulis', 'Colokan', 'Wi-Fi']],
    ['PERPUS', '4.3', 'Ruang Diskusi 4.3', 4, 10, ['AC', 'Papan tulis', 'Colokan']],
    ['PERPUS', '1.1', 'Ruang Multimedia', 1, 20, ['AC', 'PC', 'Proyektor']],
    ['PERPUS', '2.1', 'Ruang Baca Kelompok', 2, 16, ['AC', 'Colokan', 'Wi-Fi']],
  ];
  const rooms: { id: string; capacity: number }[] = [];
  for (const [b, number, name, floor, capacity, fs] of roomDefs) {
    const buildingId = buildings[b];
    const photoKey = ROOM_PHOTO[`${b}-${number}`];
    const photoUrl = photoKey ? copySeedImage(photoKey, 'rooms') : null;
    const room = await prisma.room.upsert({
      where: { buildingId_number: { buildingId, number } },
      update: {},
      create: {
        buildingId, number, name, floor, capacity,
        qrCode: `myruang:room:${b}-${number}`.toLowerCase(),
        description: `Ruang ${name ?? number} lantai ${floor}.`,
        facilities: { create: fs.map((f) => ({ facilityId: fac[f], quantity: f === 'PC' ? capacity : 1 })) },
        images: photoUrl ? { create: [{ url: photoUrl, sortOrder: 0 }] } : undefined,
      },
    });
    rooms.push({ id: room.id, capacity });
  }

  // ── Pengguna: 3 admin + 40 mahasiswa
  const mkUser = (name: string, email: string, nimNip: string, role: 'ADMIN' | 'STUDENT') =>
    prisma.user.upsert({ where: { email }, update: {}, create: { name, email, nimNip, role, passwordHash: hash } });
  const admins = [
    await mkUser('Admin Fasilitas', 'admin.fasilitas@telkomuniversity.ac.id', '19870412', 'ADMIN'),
    await mkUser('Admin Akademik', 'admin.akademik@telkomuniversity.ac.id', '19850903', 'ADMIN'),
    await mkUser('Admin Demo', 'admin.demo@telkomuniversity.ac.id', '19900101', 'ADMIN'),
  ];
  const first = ['Aulia', 'Rizky', 'Dewi', 'Fajar', 'Salsabila', 'Bagas', 'Citra', 'Dimas', 'Nadia', 'Farhan', 'Putri', 'Raka', 'Intan', 'Yoga', 'Maya', 'Hana'];
  const last = ['Rahma', 'Pratama', 'Anggraini', 'Nugraha', 'Nur', 'Wicaksono', 'Lestari', 'Saputra', 'Aprilia', 'Ramadhan'];
  const students: Awaited<ReturnType<typeof mkUser>>[] = [];
  for (let i = 0; i < 40; i++) {
    const f = first[i % first.length], l = last[(i * 3 + Math.floor(i / 16)) % last.length];
    const email = `${f}.${l}${i < 16 ? '' : i}`.toLowerCase() + '@student.telkomuniversity.ac.id';
    students.push(await mkUser(`${f} ${l}`, email, `13022${String(20000 + i * 7).padStart(5, '0')}`, 'STUDENT'));
  }
  await prisma.user.update({ where: { id: students[3].id }, data: { isActive: false } }); // contoh akun nonaktif

  // ── Reservasi historis 30 hari: slot berurutan per ruangan (tanpa tumpang-tindih)
  let code = 20000;
  const purposes = ['Kuliah pengganti', 'Praktikum', 'Diskusi kelompok', 'Rapat organisasi', 'Belajar mandiri', 'Latihan presentasi'];
  const resRows: Prisma.ReservationCreateManyInput[] = [];
  for (let d = 30; d >= 0; d--) {
    const day = new Date(NOW.getTime() - d * 24 * HOUR);
    if ([0, 6].includes(day.getUTCDay()) && rnd() < 0.7) continue; // akhir pekan lebih sepi
    for (const room of rooms) {
      let cursor = 1 + Math.floor(rnd() * 3); // jam UTC (08:00 WIB = 01:00 UTC)
      while (cursor < 9 && rnd() < 0.75) {
        const dur = pick([1, 1.5, 2, 2, 3]);
        const startsAt = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 0, 0, 0) + cursor * HOUR);
        const endsAt = new Date(startsAt.getTime() + dur * HOUR);
        cursor += dur + pick([0, 0.5, 1]);
        if (endsAt.getUTCHours() >= 10) break;
        const past = endsAt < NOW;
        const cancelled = rnd() < 0.08;
        const noShow = !cancelled && past && rnd() < 0.05;
        const u = pick(students);
        const checkedIn = past && !cancelled && !noShow;
        const earlyOut = checkedIn && rnd() < 0.25;
        resRows.push({
          code: `MR-${code++}`, roomId: room.id, userId: u.id, startsAt, endsAt,
          purpose: pick(purposes),
          status: cancelled ? 'CANCELLED' : noShow ? 'NO_SHOW' : past ? 'COMPLETED' : 'CONFIRMED',
          checkedInAt: checkedIn ? startsAt : null,
          checkedOutAt: checkedIn ? (earlyOut ? new Date(endsAt.getTime() - 0.5 * HOUR) : endsAt) : null,
          checkInVerified: checkedIn && rnd() < 0.8,
          autoCheckedOut: checkedIn && !earlyOut && rnd() < 0.3,
          cancelledAt: cancelled ? new Date(startsAt.getTime() - 2 * HOUR) : null,
          cancelledById: cancelled ? u.id : null,
        });
      }
    }
  }
  await prisma.reservation.createMany({ data: resRows, skipDuplicates: true });

  // ── Status events (crowdsourcing/admin) hari ini
  const evs: Prisma.RoomStatusEventCreateManyInput[] = [
    { roomId: rooms[1].id, status: 'OCCUPIED', source: 'MANUAL', priority: 60, userId: students[1].id, startsAt: new Date(NOW.getTime() - 12 * 60_000), expiresAt: new Date(NOW.getTime() + 18 * 60_000) },
    { roomId: rooms[11].id, status: 'OCCUPIED', source: 'CHECKIN', priority: 80, userId: students[2].id, startsAt: new Date(NOW.getTime() - 40 * 60_000) },
    { roomId: rooms[9].id, status: 'RESERVED', source: 'ADMIN', priority: 100, userId: admins[0].id, startsAt: new Date(NOW.getTime() - 2 * HOUR), note: 'Override: acara rektorat' },
  ];
  await prisma.roomStatusEvent.createMany({ data: evs });

  // ── Laporan (15) — 7 menunggu sesuai desain
  const cats = ['STATUS_MISMATCH', 'FACILITY_DAMAGE', 'CLEANLINESS'] as const;
  for (let i = 0; i < 15; i++) {
    const pending = i < 7;
    const status = pending ? 'PENDING' : rnd() < 0.7 ? 'VALID' : 'INVALID';
    const createdAt = new Date(NOW.getTime() - (i + 1) * 5 * HOUR);
    await prisma.report.create({
      data: {
        code: `RP-${1030 + i}`, roomId: rooms[i % rooms.length].id, userId: students[i % students.length].id,
        category: cats[i % 3], description: 'Data contoh laporan ketidaksesuaian.', photoUrl: copySeedImage(REPORT_PHOTO[cats[i % 3]], 'reports'),
        claimedStatus: i % 3 === 0 ? 'OCCUPIED' : null, status, createdAt,
        reviewedById: pending ? null : admins[0].id, reviewedAt: pending ? null : new Date(createdAt.getTime() + 2 * HOUR),
        adminNote: pending ? null : 'Ditinjau (seed).',
      },
    });
  }

  // ── Kalender mock + event
  const cal = await prisma.calendarConfig.upsert({
    where: { provider_externalId: { provider: 'MOCK', externalId: 'mock-akademik' } }, update: {},
    create: { provider: 'MOCK', externalId: 'mock-akademik', name: 'Kalender Akademik (tiruan)', accountEmail: 'akademik@telkomuniversity.ac.id', lastSyncAt: NOW },
  });
  for (const r of rooms.slice(0, 8)) {
    await prisma.calendarMapping.upsert({ where: { calendarId_roomId: { calendarId: cal.id, roomId: r.id } }, update: {}, create: { calendarId: cal.id, roomId: r.id } });
    await prisma.calendarEvent.create({ data: { calendarId: cal.id, roomId: r.id, externalId: `evt-${r.id.slice(0, 8)}`, title: 'Kuliah terjadwal', startsAt: new Date(NOW.getTime() + 2 * HOUR), endsAt: new Date(NOW.getTime() + 4 * HOUR) } }).catch(() => {});
  }

  // ── Saved, riwayat cari, notifikasi, audit, anomali, setting
  for (const r of rooms.slice(0, 3)) await prisma.savedRoom.upsert({ where: { userId_roomId: { userId: students[0].id, roomId: r.id } }, update: {}, create: { userId: students[0].id, roomId: r.id } });
  await prisma.searchHistory.createMany({ data: ['Ruang kuliah GKU', 'Lab komputer', 'Diskusi 10 orang'].map((query) => ({ userId: students[0].id, query })) });
  await prisma.notification.createMany({ data: [
    { userId: students[0].id, type: 'BOOKING_REMINDER', title: 'Booking dimulai 10 menit lagi', body: 'Ruang 2.03 pukul 10:00.' },
    { userId: students[0].id, type: 'REPORT_VALIDATED', title: 'Laporan Anda divalidasi', body: 'Terima kasih sudah membantu.', readAt: NOW },
  ] });
  await prisma.auditLog.createMany({ data: [
    { actorId: admins[0].id, action: 'room.update', entityType: 'Room', entityId: rooms[0].id, before: { capacity: 40 }, after: { capacity: 45 }, ip: '10.12.4.21' },
    { actorId: admins[0].id, action: 'report.validate', entityType: 'Report', after: { status: 'VALID' }, ip: '10.12.4.21' },
    { actorId: admins[1].id, action: 'user.create', entityType: 'User', entityId: students[6].id, ip: '10.12.4.30' },
  ] });
  const long = await prisma.reservation.findFirst({ where: { status: 'COMPLETED' } });
  if (long) await prisma.anomalyFlag.create({ data: { roomId: long.roomId, reservationId: long.id, type: 'LONG_DURATION', detail: 'Durasi check-in melebihi 3σ (seed).' } });
  const settings: [string, Prisma.InputJsonValue][] = [['status.manual_ttl_minutes', 30], ['checkin.open_minutes_before', 15], ['checkin.max_duration_minutes', 240], ['checkout.reminder_minutes_before', 10]];
  for (const [key, value] of settings) await prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } });

  const counts = {
    users: await prisma.user.count(), rooms: await prisma.room.count(), reservations: await prisma.reservation.count(),
    reports: await prisma.report.count(), events: await prisma.roomStatusEvent.count(),
  };
  console.log('Seed selesai:', counts);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
