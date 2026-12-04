// Uji integrasi KLIEN ASLI (Dio + interceptor + repository + parser + Socket.IO) ke backend NYATA.
// Bukan bagian `flutter test` biasa (folder di luar test/). Jalankan:
//   flutter test integration_real/real_backend_test.dart \
//     --dart-define=API_BASE_URL=http://localhost:3000 \
//     --dart-define=TEST_EMAIL=... --dart-define=TEST_PASSWORD=...
// Memakai akun seed mahasiswa; data yang dibuat dibersihkan (batal/checkout).
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myruang/core/network/api_client.dart';
import 'package:myruang/core/network/api_exception.dart';
import 'package:myruang/core/realtime/socket_service.dart';
import 'package:myruang/core/storage/token_storage.dart';
import 'package:myruang/features/auth/data/auth_repository.dart';
import 'package:myruang/features/notifications/data/notification_repository.dart';
import 'package:myruang/features/reservations/data/reservation_repository.dart';
import 'package:myruang/features/rooms/data/room_repository.dart';
import 'package:myruang/features/rooms/domain/room_filter.dart';
import 'package:myruang/features/schedule/data/schedule_repository.dart';

const _base = String.fromEnvironment('API_BASE_URL', defaultValue: 'http://localhost:3000');
const _email = String.fromEnvironment('TEST_EMAIL');
const _pass = String.fromEnvironment('TEST_PASSWORD');

void main() {
  late MemoryTokenStorage storage;
  late Dio dio;
  late AuthRepository auth;
  late RoomRepository rooms;
  late ReservationRepository res;
  late String roomId;

  setUpAll(() {
    storage = MemoryTokenStorage();
    dio = createApiClient(storage: storage, baseUrl: '$_base/api/v1');
    auth = AuthRepository(dio: dio, storage: storage);
    rooms = RoomRepository(dio);
    res = ReservationRepository(dio);
  });

  test('login + me', () async {
    final u = await auth.login(_email, _pass);
    expect(u.email, _email);
    final me = await auth.me();
    expect(me.id, u.id);
  });

  test('refresh otomatis saat access token rusak', () async {
    final p = (await storage.read())!;
    await storage.write(TokenPair(accessToken: 'rusak.rusak.rusak', refreshToken: p.refreshToken));
    final me = await auth.me(); // 401 → refresh → ulang
    expect(me.email, _email);
    final p2 = (await storage.read())!;
    expect(p2.refreshToken, isNot(p.refreshToken)); // dirotasi
  });

  test('login salah → ApiException INVALID_CREDENTIALS', () async {
    final tmp = createApiClient(storage: MemoryTokenStorage(), baseUrl: '$_base/api/v1');
    final a = AuthRepository(dio: tmp, storage: MemoryTokenStorage());
    await expectLater(
        a.login(_email, 'salah-total'),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'INVALID_CREDENTIALS')));
  });

  test('ruangan: gedung, fasilitas, cari, detail, rekomendasi', () async {
    expect((await rooms.buildings()), isNotEmpty);
    expect((await rooms.facilities()), isNotEmpty);
    final page = await rooms.search(const RoomFilter());
    expect(page.items, isNotEmpty);
    roomId = page.items.first.id;
    final (room, _) = await rooms.detail(roomId);
    expect(room.id, roomId);
    await rooms.recommendations();
  });

  test('simpan ruangan + riwayat cari', () async {
    await rooms.setSaved(roomId, true);
    expect((await rooms.saved()).items.any((r) => r.id == roomId), isTrue);
    await rooms.setSaved(roomId, false);
    await rooms.search(const RoomFilter(q: 'lab'));
    await rooms.history();
  });

  test('jadwal: bulan, hari, prediksi', () async {
    final s = ScheduleRepository(dio);
    final now = DateTime.now();
    final m = '${now.year}-${now.month.toString().padLeft(2, '0')}';
    final d = '$m-${now.day.toString().padLeft(2, '0')}';
    await s.month(m);
    await s.day(d);
    await s.prediction(roomId, d);
  });

  test('notifikasi: daftar + jumlah belum dibaca', () async {
    final n = NotificationRepository(dio);
    await n.list();
    expect(await n.unreadCount(), greaterThanOrEqualTo(0));
  });

  test('booking besok → daftar mendatang → batalkan', () async {
    final tomorrow = DateTime.now().toUtc().add(const Duration(days: 1));
    // 10:00 WIB = 03:00 UTC
    final start = DateTime.utc(tomorrow.year, tomorrow.month, tomorrow.day, 3);
    final r = await res.create(
        roomId: roomId, startsAtUtc: start, durationMinutes: 60, purpose: 'Uji 8.1');
    final up = await res.mine('upcoming');
    expect(up.any((x) => x.id == r.id), isTrue);
    await res.cancel(r.id);
  });

  test('check-in walk-in + realtime Socket.IO + check-out', () async {
    final socket = SocketService(url: _base);
    final events = <RoomStatusEvent>[];
    final sub = socket.roomStatus.listen(events.add);
    final connected = socket.connection.firstWhere((c) => c).timeout(const Duration(seconds: 10));
    socket.connect((await storage.read())!.accessToken);
    await connected;
    socket.watchAll();
    await Future<void>.delayed(const Duration(milliseconds: 500));

    final session = await res.checkIn(roomId: roomId, durationMinutes: 30, purpose: 'Uji 8.1');
    expect(session.deadline.isAfter(DateTime.now()), isTrue);
    final active = await res.active();
    expect(active?.reservation.id, session.reservation.id);

    await Future<void>.delayed(const Duration(seconds: 2));
    expect(events.any((e) => e.roomId == roomId && e.status == 'OCCUPIED'), isTrue,
        reason: 'event realtime OCCUPIED tidak diterima dari server nyata');

    await res.checkOut(session.reservation.id);
    expect(await res.active(), isNull);
    await Future<void>.delayed(const Duration(seconds: 2));
    expect(events.any((e) => e.roomId == roomId && e.status == 'AVAILABLE'), isTrue,
        reason: 'event realtime AVAILABLE setelah check-out tidak diterima');
    await sub.cancel();
    socket.dispose();
  });

  test('logout mencabut sesi', () async {
    final old = (await storage.read())!.refreshToken;
    await auth.logout();
    expect(await storage.read(), isNull);
    final raw = Dio(BaseOptions(baseUrl: '$_base/api/v1', validateStatus: (_) => true));
    final r = await raw.post('/auth/refresh', data: {'refreshToken': old});
    expect(r.statusCode, 401);
  });
}
