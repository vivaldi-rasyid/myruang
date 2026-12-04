import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:myruang/core/storage/token_storage.dart';
import 'package:myruang/features/push/presentation/push_registrar.dart';
import 'package:myruang/core/utils/wib.dart';
import 'package:myruang/features/checkin/presentation/qr_scanner.dart';
import 'package:myruang/features/reservations/domain/reservation.dart';

import '../helpers/harness.dart';

const _tokens = TokenPair(accessToken: 'a', refreshToken: 'r');

Map<String, dynamic> roomDetail({String status = 'AVAILABLE', String? until, bool saved = false}) => {
      'id': 'r1',
      'number': '2.03',
      'name': 'Ruang 2.03',
      'floor': 2,
      'capacity': 40,
      'description': 'Ruang kelas dengan meja modular.',
      'building': {'id': 'b1', 'name': 'Gedung Tokong Nanas', 'code': 'TULT', 'address': 'Jl. Telekomunikasi'},
      'facilities': [
        {'id': 'f1', 'name': 'Wi-Fi', 'icon': null, 'quantity': 1},
      ],
      'images': [],
      'schedule': [],
      'status': {'status': status, 'source': null, 'since': null, 'until': until},
      'isSaved': saved,
    };

Map<String, dynamic> reservationJson({
  String status = 'CONFIRMED',
  String kind = 'BOOKING',
  DateTime? start,
  int minutes = 60,
}) {
  final s = start ?? DateTime.now().toUtc();
  return {
    'id': 'res1',
    'code': 'MR-20481',
    'kind': kind,
    'status': status,
    'room': {'id': 'r1', 'number': '2.03', 'name': 'Ruang 2.03', 'floor': 2,
      'building': {'id': 'b1', 'name': 'Gedung Tokong Nanas', 'code': 'TULT'}},
    'startsAt': s.toIso8601String(),
    'endsAt': s.add(Duration(minutes: minutes)).toIso8601String(),
    'purpose': null,
    'checkedInAt': status == 'CHECKED_IN' ? s.toIso8601String() : null,
    'checkedOutAt': null,
    'checkInVerified': true,
    'autoCheckedOut': false,
    'cancelledAt': null,
    'checkInOpensAt': s.subtract(const Duration(minutes: 15)).toIso8601String(),
    'createdAt': s.toIso8601String(),
  };
}

ResponseBody Function(RequestOptions) api({
  Map<String, dynamic>? detail,
  ResponseBody Function(RequestOptions)? extra,
  void Function(RequestOptions)? onCall,
}) =>
    (o) {
      onCall?.call(o);
      if (extra != null) {
        try {
          return extra(o);
        } on _Pass {
          // lanjut ke default
        }
      }
      switch (o.path) {
        case '/auth/me':
          return jsonRes(200, userJson());
        case '/rooms':
          return jsonRes(200, {'data': [], 'meta': {'page': 1, 'pageSize': 20, 'total': 0, 'totalPages': 1}});
        case '/rooms/recommendations':
          return jsonRes(200, {'data': [], 'basis': {'personalized': false, 'historySessions': 0}});
        case '/rooms/r1':
          return jsonRes(200, detail ?? roomDetail());
        case '/checkins/active':
          return jsonRes(200, {'active': null});
        case '/me/devices':
          return jsonRes(200, {'registered': true});
      }
      if (o.path.startsWith('/me/devices/')) return jsonRes(200, {'registered': false});
      if (o.path == '/auth/logout') return jsonRes(200, {'success': true});
      return jsonRes(404, apiErr('NOT_FOUND'));
    };

class _Pass implements Exception {}

Never pass() => throw _Pass();

void main() {
  group('Wib & model', () {
    test('konversi WIB ↔ UTC dan format', () {
      final utc = DateTime.utc(2026, 12, 8, 4, 0); // 11:00 WIB
      expect(Wib.hhmm(utc), '11:00');
      expect(Wib.fromWib(2026, 12, 8, 11, 0), utc);
      expect(Wib.wibDate(DateTime.utc(2026, 12, 8, 18, 0)), DateTime.utc(2026, 12, 9)); // 01:00 WIB hari berikut
      expect(Wib.ymd(DateTime.utc(2026, 12, 8)), '2026-12-08');
      expect(Wib.weekdayDayMonth(DateTime.utc(2026, 12, 10)), 'Kam, 10 Des');
      expect(Wib.countdown(4356), '01:12:36');
      expect(Wib.countdown(-5), '00:00:00');
      expect(Wib.duration(90), '1,5 jam');
      expect(Wib.duration(30), '30 menit');
    });

    test('Availability: overlaps & maxMinutesFrom', () {
      final a = Availability([
        BusySlot(DateTime.utc(2026, 12, 8, 4), DateTime.utc(2026, 12, 8, 5), 'RESERVATION'), // 11–12 WIB
      ], 240, 15);
      expect(a.overlaps(DateTime.utc(2026, 12, 8, 3, 45), DateTime.utc(2026, 12, 8, 4, 15)), isTrue);
      expect(a.overlaps(DateTime.utc(2026, 12, 8, 5), DateTime.utc(2026, 12, 8, 6)), isFalse);
      expect(a.maxMinutesFrom(DateTime.utc(2026, 12, 8, 2, 30)), 90); // 09:30 WIB → 90 mnt sampai 11:00
      expect(a.maxMinutesFrom(DateTime.utc(2026, 12, 8, 6)), 240);
    });

    test('ActiveSession.remaining mengikuti detik dari server', () {
      final r = Reservation.fromJson(reservationJson(status: 'CHECKED_IN'));
      final now = DateTime.utc(2026, 12, 8, 4);
      final s = ActiveSession(r, 100, now: now);
      expect(s.remaining(now), 100);
      expect(s.remaining(now.add(const Duration(seconds: 40))), 60);
      expect(s.remaining(now.add(const Duration(seconds: 500))), 0);
    });
  });


  Future<void> openDetail(WidgetTester t) async {
    // Navigasi langsung ke rute detail.
    final ctx = t.element(find.byType(Scaffold).first);
    // ignore: use_build_context_synchronously
    GoRouterHelper(ctx).push('/rooms/r1');
    await t.pumpAndSettle();
  }

  testWidgets('Detail tersedia: info, banner, Pesan sekarang', (t) async {
    await pumpApp(t, api(), tokens: _tokens);
    await openDetail(t);
    expect(find.text('Ruang 2.03'), findsWidgets);
    expect(find.text('Gedung Tokong Nanas · Lantai 2'), findsOneWidget);
    expect(find.textContaining('Kosong'), findsWidgets);
    expect(find.text('Pesan sekarang'), findsOneWidget);
    expect(find.text('40 orang'), findsOneWidget);
    expect(find.text('Wi-Fi'), findsOneWidget);
  });

  testWidgets('Detail terisi: tombol utama nonaktif + Saya keluar/Masih terisi; aksi memanggil API', (t) async {
    final calls = <RequestOptions>[];
    final until = DateTime.now().toUtc().add(const Duration(hours: 1));
    await pumpApp(
        t,
        api(
          detail: roomDetail(status: 'OCCUPIED', until: until.toIso8601String()),
          onCall: calls.add,
          extra: (o) {
            if (o.path == '/rooms/r1/status') {
              return jsonRes(200, {
                'status': {'status': 'OCCUPIED', 'source': 'MANUAL', 'since': null, 'until': null},
                'effective': true
              });
            }
            pass();
          },
        ),
        tokens: _tokens);
    await openDetail(t);
    expect(find.text('Sedang terisi'), findsOneWidget);
    expect(t.widget<ElevatedButton>(find.widgetWithText(ElevatedButton, 'Sedang terisi')).onPressed, isNull);
    expect(find.textContaining('perkiraan kosong ${Wib.hhmm(until)}'), findsOneWidget);
    await t.ensureVisible(find.text('Masih terisi'));
    await t.tap(find.text('Masih terisi'));
    await t.pumpAndSettle();
    final post = calls.lastWhere((o) => o.path == '/rooms/r1/status');
    expect(post.data, {'action': 'confirm'});
    expect(find.text('Terima kasih, status ruangan diperbarui.'), findsOneWidget);
  });

  testWidgets('Detail 404 → "Ruangan tidak ditemukan"', (t) async {
    await pumpApp(t, api(extra: (o) {
      if (o.path == '/rooms/r1') return jsonRes(404, apiErr('NOT_FOUND', 'Ruangan tidak ditemukan.'));
      pass();
    }), tokens: _tokens);
    await openDetail(t);
    expect(find.text('Ruangan tidak ditemukan'), findsOneWidget);
  });

  group('Booking', () {
    ResponseBody Function(RequestOptions) bookingApi({
      required void Function(RequestOptions) onCall,
      ResponseBody? createResult,
    }) =>
        api(
          onCall: onCall,
          extra: (o) {
            if (o.path == '/rooms/r1/availability') {
              final d = o.queryParameters['date'] as String; // YYYY-MM-DD (WIB)
              final p = d.split('-').map(int.parse).toList();
              final s = Wib.fromWib(p[0], p[1], p[2], 11, 0); // 11:00 WIB sibuk
              return jsonRes(200, {
                'roomId': 'r1',
                'date': d,
                'busy': [
                  {
                    'startsAt': s.toIso8601String(),
                    'endsAt': s.add(const Duration(hours: 1)).toIso8601String(),
                    'source': 'RESERVATION'
                  }
                ],
                'maxDurationMinutes': 240,
                'checkInOpensMinutesBefore': 15,
              });
            }
            if (o.path == '/reservations' && o.method == 'POST') {
              if (createResult != null) return createResult;
              final start = DateTime.parse(o.data['startsAt'] as String);
              return jsonRes(201, reservationJson(start: start, minutes: o.data['durationMinutes'] as int));
            }
            pass();
          },
        );

    Future<void> openBooking(WidgetTester t) async {
      final ctx = t.element(find.byType(Scaffold).first);
      GoRouterHelper(ctx).push('/rooms/r1/book');
      await t.pumpAndSettle();
      await t.tap(find.text('Besok')); // hari esok: semua slot belum lewat
      await t.pumpAndSettle();
    }

    testWidgets('pilih slot + durasi → ringkasan → sukses dengan kode pesanan', (t) async {
      final calls = <RequestOptions>[];
      await pumpApp(t, bookingApi(onCall: calls.add), tokens: _tokens);
      await openBooking(t);
      expect(find.text('Konfirmasi pesanan'), findsOneWidget);
      expect(t.widget<ElevatedButton>(find.widgetWithText(ElevatedButton, 'Konfirmasi pesanan')).onPressed, isNull);

      // Slot 11:00 penuh → tidak bisa dipilih (semantik "tidak tersedia").
      expect(find.text('11:00'), findsOneWidget);
      expect(find.ancestor(of: find.text('11:00'), matching: find.byType(InkWell)), findsNothing);

      await t.ensureVisible(find.text('09:00'));
      await t.tap(find.text('09:00'));
      await t.pumpAndSettle();
      // 09:00 → batas 120 menit sampai slot 11:00; durasi 3 jam/4 jam tak tersedia.
      expect(find.text('2 jam'), findsOneWidget);
      expect(find.text('3 jam'), findsNothing);
      await t.tap(find.text('2 jam'));
      await t.pumpAndSettle();
      await t.scrollUntilVisible(find.text('09:00 – 11:00'), 200, scrollable: find.byType(Scrollable).first);
      expect(find.text('09:00 – 11:00'), findsOneWidget);

      await t.ensureVisible(find.text('Konfirmasi pesanan'));
      await t.tap(find.text('Konfirmasi pesanan'));
      await t.pumpAndSettle();
      final post = calls.lastWhere((o) => o.path == '/reservations');
      expect(post.data['roomId'], 'r1');
      expect(post.data['durationMinutes'], 120);
      expect(DateTime.parse(post.data['startsAt'] as String).isUtc, isTrue);
      expect(find.text('Pesanan berhasil'), findsOneWidget);
      expect(find.text('MR-20481'), findsOneWidget);
    });

    testWidgets('SLOT_TAKEN → banner konflik, pilihan slot direset', (t) async {
      await pumpApp(
          t,
          bookingApi(
              onCall: (_) {},
              createResult: jsonRes(409, apiErr('SLOT_TAKEN', 'Slot sudah dipesan.'))),
          tokens: _tokens);
      await openBooking(t);
      await t.ensureVisible(find.text('13:00'));
      await t.tap(find.text('13:00'));
      await t.pumpAndSettle();
      await t.ensureVisible(find.text('Konfirmasi pesanan'));
      await t.tap(find.text('Konfirmasi pesanan'));
      await t.pumpAndSettle();
      expect(find.textContaining('baru saja dipesan'), findsOneWidget);
      expect(t.widget<ElevatedButton>(find.widgetWithText(ElevatedButton, 'Konfirmasi pesanan')).onPressed, isNull);
    });
  });

  group('Check-in', () {
    final fakeScanner = <Override>[
      qrScannerBuilderProvider.overrideWithValue((context, onCode) => Center(
            child: ElevatedButton(
                onPressed: () => onCode('MRQ-abc123'), child: const Text('Simulasi pindai')),
          )),
    ];

    Future<void> openScan(WidgetTester t) async {
      final ctx = t.element(find.byType(Scaffold).first);
      GoRouterHelper(ctx).push('/scan');
      await t.pumpAndSettle();
    }

    testWidgets('QR valid → sesi aktif (hitung mundur) → Check Out dengan konfirmasi', (t) async {
      final calls = <RequestOptions>[];
      await pumpApp(
          t,
          api(
            onCall: calls.add,
            extra: (o) {
              if (o.path == '/checkins' && o.method == 'POST') {
                return jsonRes(201, {
                  'reservation': reservationJson(status: 'CHECKED_IN', kind: 'WALK_IN', minutes: 60),
                  'remainingSeconds': 4356,
                });
              }
              if (o.path == '/checkins/res1/checkout') {
                return jsonRes(200, {'reservation': reservationJson(status: 'COMPLETED'), 'earlyBySeconds': 120});
              }
              pass();
            },
          ),
          tokens: _tokens,
          overrides: fakeScanner);
      await openScan(t);
      await t.tap(find.text('Simulasi pindai'));
      await t.pumpAndSettle(const Duration(milliseconds: 100));
      final post = calls.lastWhere((o) => o.path == '/checkins');
      expect(post.data, {'qrCode': 'MRQ-abc123'});
      expect(find.text('Sesi check-in'), findsOneWidget);
      expect(find.textContaining('01:12:'), findsOneWidget);
      expect(find.text('Check Out'), findsWidgets);

      await t.tap(find.widgetWithText(ElevatedButton, 'Check Out'));
      await t.pumpAndSettle(const Duration(milliseconds: 100));
      expect(find.text('Check out sekarang?'), findsOneWidget);
      await t.tap(find.text('Batal'));
      await t.pumpAndSettle(const Duration(milliseconds: 100));
      expect(calls.any((o) => o.path.endsWith('/checkout')), isFalse);

      await t.tap(find.widgetWithText(ElevatedButton, 'Check Out'));
      await t.pumpAndSettle(const Duration(milliseconds: 100));
      await t.tap(find.widgetWithText(ElevatedButton, 'Check out'));
      await t.pumpAndSettle(const Duration(milliseconds: 100));
      expect(calls.any((o) => o.path == '/checkins/res1/checkout'), isTrue);
      expect(find.text('Check-out berhasil. Terima kasih!'), findsOneWidget);
      expect(find.text('Halo, Salman'), findsOneWidget);
    });

    testWidgets('QR tak dikenal → pesan error API', (t) async {
      await pumpApp(
          t,
          api(extra: (o) {
            if (o.path == '/checkins') return jsonRes(404, apiErr('QR_INVALID', 'Kode QR tidak dikenali.'));
            pass();
          }),
          tokens: _tokens,
          overrides: fakeScanner);
      await openScan(t);
      await t.tap(find.text('Simulasi pindai'));
      await t.pumpAndSettle();
      expect(find.text('Kode QR tidak dikenali.'), findsOneWidget);
    });

    testWidgets('check-in terlalu awal → menampilkan jam dibuka (WIB)', (t) async {
      final opens = DateTime.utc(2026, 12, 8, 3, 45); // 10:45 WIB
      await pumpApp(
          t,
          api(extra: (o) {
            if (o.path == '/checkins') {
              return jsonRes(409, {
                'error': {
                  'code': 'CHECKIN_TOO_EARLY',
                  'message': 'x',
                  'details': [{'path': 'opensAt', 'message': opens.toIso8601String()}],
                }
              });
            }
            pass();
          }),
          tokens: _tokens,
          overrides: fakeScanner);
      await openScan(t);
      await t.tap(find.text('Simulasi pindai'));
      await t.pumpAndSettle();
      expect(find.text('Check-in dibuka pukul 10:45.'), findsOneWidget);
    });

    testWidgets('kode manual kosong → pesan; terisi → memanggil API', (t) async {
      final calls = <RequestOptions>[];
      await pumpApp(
          t,
          api(onCall: calls.add, extra: (o) {
            if (o.path == '/checkins') return jsonRes(404, apiErr('QR_INVALID', 'Kode QR tidak dikenali.'));
            pass();
          }),
          tokens: _tokens,
          overrides: fakeScanner);
      await openScan(t);
      await t.tap(find.widgetWithText(ElevatedButton, 'Check-in'));
      await t.pumpAndSettle();
      expect(find.text('Masukkan kode ruangan atau pindai QR.'), findsOneWidget);
      await t.enterText(find.byType(TextField), 'MRQ-manual');
      await t.tap(find.widgetWithText(ElevatedButton, 'Check-in'));
      await t.pumpAndSettle();
      expect(calls.lastWhere((o) => o.path == '/checkins').data, {'qrCode': 'MRQ-manual'});
    });

    testWidgets('Home menampilkan pintasan sesi aktif', (t) async {
      await pumpApp(
          t,
          api(extra: (o) {
            if (o.path == '/checkins/active') {
              return jsonRes(200, {
                'active': {'reservation': reservationJson(status: 'CHECKED_IN'), 'remainingSeconds': 1800}
              });
            }
            pass();
          }),
          tokens: _tokens);
      expect(find.textContaining('Sesi aktif · Ruang 2.03'), findsOneWidget);
    });
  });

  group('Push & notifikasi', () {
    testWidgets('setelah masuk → token FCM didaftarkan; keluar → dicabut', (t) async {
      final calls = <RequestOptions>[];
      await pumpApp(t, api(onCall: calls.add), tokens: _tokens);
      await t.pumpAndSettle();
      await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await t.pumpAndSettle();
      final put = calls.firstWhere((o) => o.path == '/me/devices' && o.method == 'PUT');
      expect(put.data, {'token': 'fcm-token-1234567890abcdef', 'platform': 'ANDROID'});

      final ctx = t.element(find.byType(Scaffold).first);
      final container = ProviderScope.containerOf(ctx);
      await t.runAsync(() => container.read(pushRegistrarProvider).unregister());
      expect(calls.any((o) => o.method == 'DELETE' && o.path == '/me/devices/fcm-token-1234567890abcdef'), isTrue);
    });

    testWidgets('push tidak tersedia (tanpa Firebase) → aplikasi tetap jalan', (t) async {
      final calls = <RequestOptions>[];
      await pumpApp(t, api(onCall: calls.add),
          tokens: _tokens, push: FakePush(null));
      await t.pumpAndSettle();
      expect(find.text('Halo, Salman'), findsOneWidget);
      expect(calls.any((o) => o.path == '/me/devices'), isFalse);
    });

    testWidgets('notification:new realtime → toast', (t) async {
      final h = await pumpApp(t, api(), tokens: _tokens);
      h.socket.emitNotification({'title': 'Pengingat booking', 'body': 'Mulai 10 menit lagi'});
      await t.pump();
      await t.pump();
      expect(find.text('Pengingat booking: Mulai 10 menit lagi'), findsOneWidget);
    });
  });
}
