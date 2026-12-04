import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:myruang/core/storage/token_storage.dart';
import 'package:myruang/core/utils/wib.dart';
import 'package:myruang/features/checkin/presentation/qr_scanner.dart';
import 'package:myruang/features/notifications/presentation/notifications_page.dart';
import 'package:myruang/features/reports/data/report_repository.dart';
import 'package:myruang/features/reports/presentation/report_page.dart';

import '../helpers/harness.dart';

const _tokens = TokenPair(accessToken: 'a', refreshToken: 'r');

class _Pass implements Exception {}

Never pass() => throw _Pass();

Map<String, dynamic> room() => {
      'id': 'r1',
      'number': '2.03',
      'name': 'Ruang 2.03',
      'floor': 2,
      'capacity': 40,
      'description': null,
      'building': {'id': 'b1', 'name': 'Gedung Tokong Nanas', 'code': 'TULT', 'address': null},
      'facilities': [],
      'images': [],
      'schedule': [],
      'status': {'status': 'AVAILABLE', 'source': null, 'since': null, 'until': null},
      'isSaved': false,
    };

Map<String, dynamic> reservation({
  required String id,
  String status = 'CONFIRMED',
  required DateTime start,
  int minutes = 90,
  String code = 'MR-20481',
}) =>
    {
      'id': id,
      'code': code,
      'kind': 'BOOKING',
      'status': status,
      'room': {
        'id': 'r1',
        'number': '2.03',
        'name': 'Ruang 2.03',
        'floor': 2,
        'building': {'id': 'b1', 'name': 'Gedung Tokong Nanas', 'code': 'TULT'}
      },
      'startsAt': start.toIso8601String(),
      'endsAt': start.add(Duration(minutes: minutes)).toIso8601String(),
      'purpose': null,
      'checkedInAt': null,
      'checkedOutAt': null,
      'checkInVerified': false,
      'autoCheckedOut': false,
      'cancelledAt': null,
      'checkInOpensAt': start.subtract(const Duration(minutes: 15)).toIso8601String(),
      'createdAt': start.toIso8601String(),
    };

Map<String, dynamic> notif(String id, String title,
        {DateTime? at, bool read = false, String type = 'BOOKING_REMINDER', Map<String, dynamic>? data}) =>
    {
      'id': id,
      'type': type,
      'title': title,
      'body': 'Isi $title',
      'data': data,
      'readAt': read ? DateTime.now().toUtc().toIso8601String() : null,
      'createdAt': (at ?? DateTime.now().toUtc().subtract(const Duration(minutes: 5))).toIso8601String(),
    };

ResponseBody Function(RequestOptions) api({
  ResponseBody Function(RequestOptions)? extra,
  void Function(RequestOptions)? onCall,
}) =>
    (o) {
      onCall?.call(o);
      if (extra != null) {
        try {
          return extra(o);
        } on _Pass {
          // default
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
          return jsonRes(200, room());
        case '/checkins/active':
          return jsonRes(200, {'active': null});
        case '/notifications/unread-count':
          return jsonRes(200, {'unreadCount': 0});
        case '/me/devices':
          return jsonRes(200, {'registered': true});
      }
      return jsonRes(404, apiErr('NOT_FOUND'));
    };

Future<void> go(WidgetTester t, String path) async {
  GoRouterHelper(t.element(find.byType(Scaffold).first)).push(path);
  await t.pumpAndSettle();
}

void main() {
  // ───────── My bookings ─────────
  group('Pesanan saya', () {
    ResponseBody Function(RequestOptions) bookingsApi(
      List<Map<String, dynamic>> upcoming, {
      void Function(RequestOptions)? onCall,
      List<Map<String, dynamic>> history = const [],
    }) =>
        api(onCall: onCall, extra: (o) {
          if (o.path == '/reservations/x1/cancel') return jsonRes(200, {'reservation': reservation(id: 'x1', status: 'CANCELLED', start: DateTime.now().toUtc())});
          if (o.path == '/reservations/mine') {
            final tab = o.queryParameters['tab'];
            final data = tab == 'upcoming' ? upcoming : (tab == 'history' ? history : <Map<String, dynamic>>[]);
            return jsonRes(200, {'data': data, 'meta': {'page': 1, 'pageSize': 50, 'total': data.length, 'totalPages': 1}});
          }
          pass();
        });

    testWidgets('kartu: status, waktu, kode; Check-in nonaktif sebelum dibuka', (t) async {
      final start = DateTime.now().toUtc().add(const Duration(hours: 3));
      await pumpApp(t, bookingsApi([reservation(id: 'x1', start: start)]), tokens: _tokens);
      await go(t, '/bookings');
      expect(find.text('Terkonfirmasi'), findsOneWidget);
      expect(find.textContaining('MR-20481'), findsOneWidget);
      expect(t.widget<ElevatedButton>(find.widgetWithText(ElevatedButton, 'Check-in')).onPressed, isNull);
      expect(find.textContaining('Check-in dibuka pukul'), findsOneWidget);
    });

    testWidgets('batalkan: dialog konfirmasi → POST cancel → toast', (t) async {
      final calls = <RequestOptions>[];
      final start = DateTime.now().toUtc().add(const Duration(hours: 3));
      await pumpApp(t, bookingsApi([reservation(id: 'x1', start: start)], onCall: calls.add), tokens: _tokens);
      await go(t, '/bookings');
      await t.tap(find.widgetWithText(ElevatedButton, 'Batalkan'));
      await t.pumpAndSettle();
      expect(find.text('Batalkan pesanan?'), findsOneWidget);
      await t.tap(find.text('Tidak jadi'));
      await t.pumpAndSettle();
      expect(calls.any((o) => o.path.endsWith('/cancel')), isFalse);

      await t.tap(find.widgetWithText(ElevatedButton, 'Batalkan'));
      await t.pumpAndSettle();
      await t.tap(find.widgetWithText(ElevatedButton, 'Batalkan pesanan'));
      await t.pumpAndSettle();
      expect(calls.any((o) => o.method == 'POST' && o.path == '/reservations/x1/cancel'), isTrue);
      expect(find.text('Pesanan dibatalkan.'), findsOneWidget);
    });

    testWidgets('Check-in aktif setelah jendela dibuka → memindai QR menyertakan reservationId', (t) async {
      final calls = <RequestOptions>[];
      final start = DateTime.now().toUtc().add(const Duration(minutes: 5)); // jendela sudah terbuka
      await pumpApp(
          t,
          api(onCall: calls.add, extra: (o) {
            if (o.path == '/reservations/mine') {
              final data = o.queryParameters['tab'] == 'upcoming' ? [reservation(id: 'x1', start: start)] : [];
              return jsonRes(200, {'data': data, 'meta': {'page': 1, 'pageSize': 50, 'total': data.length, 'totalPages': 1}});
            }
            if (o.path == '/checkins') return jsonRes(404, apiErr('QR_INVALID', 'Kode QR tidak dikenali.'));
            pass();
          }),
          tokens: _tokens,
          overrides: [
            qrScannerBuilderProvider.overrideWithValue((ctx, onCode) =>
                Center(child: ElevatedButton(onPressed: () => onCode('MRQ-1'), child: const Text('Simulasi pindai'))))
          ]);
      await go(t, '/bookings');
      await t.tap(find.widgetWithText(ElevatedButton, 'Check-in'));
      await t.pumpAndSettle();
      await t.tap(find.text('Simulasi pindai'));
      await t.pumpAndSettle();
      final post = calls.lastWhere((o) => o.path == '/checkins');
      expect(post.data['reservationId'], 'x1');
      expect(post.data['roomId'], 'r1');
      expect(post.data['qrCode'], 'MRQ-1');
    });

    testWidgets('kosong → EmptyState; riwayat menampilkan status Selesai', (t) async {
      final past = DateTime.now().toUtc().subtract(const Duration(days: 1));
      await pumpApp(
          t, bookingsApi([], history: [reservation(id: 'h1', status: 'COMPLETED', start: past)]),
          tokens: _tokens);
      await go(t, '/bookings');
      expect(find.text('Belum ada pesanan'), findsOneWidget);
      await t.tap(find.text('Riwayat'));
      await t.pumpAndSettle();
      expect(find.text('Selesai'), findsOneWidget);
    });
  });

  // ───────── Notifikasi ─────────
  group('Notifikasi', () {
    test('notificationTime: relatif / kemarin / tanggal', () {
      final now = DateTime.utc(2026, 12, 8, 6, 0); // 13:00 WIB
      expect(notificationTime(now.subtract(const Duration(seconds: 20)), now), 'Baru saja');
      expect(notificationTime(now.subtract(const Duration(minutes: 5)), now), '5 mnt lalu');
      expect(notificationTime(now.subtract(const Duration(hours: 2)), now), '2 jam lalu');
      expect(notificationTime(DateTime.utc(2026, 12, 7, 9, 20), now), 'Kemarin, 16:20');
      expect(notificationTime(DateTime.utc(2026, 12, 1, 2, 5), now), '1 Des, 09:05');
    });

    ResponseBody Function(RequestOptions) notifApi(List<Map<String, dynamic>> items,
            {int unread = 2, void Function(RequestOptions)? onCall}) =>
        api(onCall: onCall, extra: (o) {
          if (o.path == '/notifications' && o.method == 'GET') {
            return jsonRes(200, {
              'data': items,
              'meta': {'page': 1, 'pageSize': 50, 'total': items.length, 'totalPages': 1},
              'unreadCount': unread,
            });
          }
          if (o.path == '/notifications/unread-count') return jsonRes(200, {'unreadCount': unread});
          if (o.path.startsWith('/notifications/') && o.method == 'POST') return jsonRes(200, {'updated': 1, 'unreadCount': 0});
          pass();
        });

    testWidgets('daftar dikelompokkan; ketuk → ditandai dibaca + membuka ruangan', (t) async {
      final calls = <RequestOptions>[];
      await pumpApp(
          t,
          notifApi([
            notif('n1', 'Booking dimulai 15 menit lagi', data: {'roomId': 'r1'}),
            notif('n2', 'Laporan divalidasi', type: 'REPORT_VALIDATED', read: true,
                at: DateTime.now().toUtc().subtract(const Duration(days: 1))),
          ], onCall: calls.add),
          tokens: _tokens);
      await go(t, '/notifications');
      expect(find.text('Hari ini'), findsOneWidget);
      expect(find.text('Kemarin'), findsOneWidget);
      expect(find.text('Tandai dibaca'), findsOneWidget);
      await t.tap(find.text('Booking dimulai 15 menit lagi'));
      await t.pumpAndSettle();
      expect(calls.any((o) => o.method == 'POST' && o.path == '/notifications/n1/read'), isTrue);
      expect(find.text('Pesan sekarang'), findsOneWidget); // detail ruangan terbuka
    });

    testWidgets('Tandai dibaca (semua)', (t) async {
      final calls = <RequestOptions>[];
      await pumpApp(t, notifApi([notif('n1', 'A'), notif('n2', 'B')], onCall: calls.add), tokens: _tokens);
      await go(t, '/notifications');
      await t.tap(find.text('Tandai dibaca'));
      await t.pumpAndSettle();
      expect(calls.any((o) => o.path == '/notifications/read-all'), isTrue);
      expect(find.text('Tandai dibaca'), findsNothing);
    });

    testWidgets('kosong → EmptyState', (t) async {
      await pumpApp(t, notifApi([], unread: 0), tokens: _tokens);
      await go(t, '/notifications');
      expect(find.text('Belum ada notifikasi'), findsOneWidget);
    });

    testWidgets('Profil menampilkan jumlah notifikasi belum dibaca', (t) async {
      await pumpApp(t, notifApi([], unread: 3), tokens: _tokens);
      await t.tap(find.text('Profil'));
      await t.pumpAndSettle();
      expect(find.text('3 baru'), findsOneWidget);
    });
  });

  // ───────── Laporan ─────────
  group('Laporan', () {
    ResponseBody Function(RequestOptions) reportApi({void Function(RequestOptions)? onCall, ResponseBody? result}) =>
        api(onCall: onCall, extra: (o) {
          if (o.path == '/reports' && o.method == 'POST') {
            return result ?? jsonRes(201, {'code': 'RP-1042'});
          }
          pass();
        });

    Future<void> chooseCategory(WidgetTester t, String label) async {
      await t.tap(find.byType(DropdownButtonFormField<ReportCategory>));
      await t.pumpAndSettle();
      await t.tap(find.text(label).last);
      await t.pumpAndSettle();
    }

    testWidgets('validasi: kategori wajib, deskripsi wajib untuk Kerusakan, status untuk Status tidak sesuai', (t) async {
      final calls = <RequestOptions>[];
      await pumpApp(t, reportApi(onCall: calls.add), tokens: _tokens);
      await go(t, '/report?roomId=r1');
      await t.tap(find.text('Kirim laporan'));
      await t.pumpAndSettle();
      expect(find.text('Pilih jenis masalah'), findsWidgets);
      await chooseCategory(t, 'Kerusakan fasilitas');
      await t.tap(find.text('Kirim laporan'));
      await t.pumpAndSettle();
      expect(find.text('Jelaskan masalahnya (min. 5 karakter)'), findsOneWidget);
      await chooseCategory(t, 'Status ruangan tidak sesuai');
      await t.tap(find.text('Kirim laporan'));
      await t.pumpAndSettle();
      expect(find.text('Pilih status yang menurut Anda benar'), findsOneWidget);
      expect(calls.where((o) => o.path == '/reports'), isEmpty);
    });

    testWidgets('kirim laporan dengan foto → multipart + layar sukses', (t) async {
      final calls = <RequestOptions>[];
      await pumpApp(t, reportApi(onCall: calls.add), tokens: _tokens, overrides: [
        photoPickerProvider.overrideWithValue((camera) async => PickedPhoto('foto_ac.jpg', Uint8List.fromList(List.filled(1200, 7)))),
      ]);
      await go(t, '/report?roomId=r1');
      await chooseCategory(t, 'Kerusakan fasilitas');
      await t.enterText(find.byType(TextField).first, 'AC tidak dingin sejak pagi');
      await t.ensureVisible(find.text('Tambah foto'));
      await t.tap(find.text('Tambah foto'));
      await t.pumpAndSettle();
      await t.tap(find.text('Pilih dari galeri'));
      await t.pumpAndSettle();
      expect(find.text('foto_ac.jpg'), findsOneWidget);
      await t.tap(find.text('Kirim laporan'));
      await t.pumpAndSettle();
      final post = calls.lastWhere((o) => o.path == '/reports');
      final form = post.data as FormData;
      final fields = {for (final f in form.fields) f.key: f.value};
      expect(fields['roomId'], 'r1');
      expect(fields['category'], 'FACILITY_DAMAGE');
      expect(fields['description'], 'AC tidak dingin sejak pagi');
      expect(form.files.single.key, 'photo');
      expect(form.files.single.value.filename, 'foto_ac.jpg');
      expect(find.text('Laporan terkirim'), findsOneWidget);
      expect(find.text('Kode laporan RP-1042'), findsOneWidget);
    });

    testWidgets('status tidak sesuai mengirim claimedStatus; foto > 5 MB ditolak di klien', (t) async {
      final calls = <RequestOptions>[];
      await pumpApp(t, reportApi(onCall: calls.add), tokens: _tokens, overrides: [
        photoPickerProvider.overrideWithValue((camera) async => PickedPhoto('besar.jpg', Uint8List(kMaxPhotoBytes + 1))),
      ]);
      await go(t, '/report?roomId=r1');
      await chooseCategory(t, 'Status ruangan tidak sesuai');
      await t.tap(find.text('Terisi'));
      await t.pumpAndSettle();
      await t.drag(find.byType(ListView).first, const Offset(0, -400));
      await t.pumpAndSettle();
      await t.tap(find.text('Tambah foto'));
      await t.pumpAndSettle();
      await t.tap(find.text('Ambil foto'));
      await t.pumpAndSettle();
      expect(find.text('Ukuran foto maksimal 5 MB.'), findsOneWidget);
      await t.tap(find.text('Kirim laporan'));
      await t.pumpAndSettle();
      final form = calls.lastWhere((o) => o.path == '/reports').data as FormData;
      expect({for (final f in form.fields) f.key: f.value}['claimedStatus'], 'OCCUPIED');
      expect(form.files, isEmpty);
    });

    testWidgets('error API ditampilkan (mis. batas laporan menunggu)', (t) async {
      await pumpApp(t, reportApi(result: jsonRes(409, apiErr('REPORT_LIMIT', 'Anda masih memiliki 5 laporan yang menunggu.'))),
          tokens: _tokens);
      await go(t, '/report?roomId=r1');
      await chooseCategory(t, 'Kebersihan');
      await t.tap(find.text('Kirim laporan'));
      await t.pumpAndSettle();
      expect(find.text('Anda masih memiliki 5 laporan yang menunggu.'), findsOneWidget);
      expect(find.text('Laporan terkirim'), findsNothing);
    });
  });

  // ───────── Jadwal ─────────
  group('Jadwal', () {
    String todayYmd() => Wib.ymd(Wib.wibDate(DateTime.now().toUtc()));

    Map<String, dynamic> cal(String state, [String? warning]) =>
        {'state': state, 'lastSyncAt': null, 'warning': warning};

    ResponseBody Function(RequestOptions) scheduleApi({
      String state = 'OK',
      String? warning,
      bool monthFails = false,
      void Function(RequestOptions)? onCall,
    }) =>
        api(onCall: onCall, extra: (o) {
          if (o.path == '/schedule/month') {
            if (monthFails) return jsonRes(500, apiErr('INTERNAL_ERROR'));
            return jsonRes(200, {
              'month': o.queryParameters['month'],
              'days': [
                {'date': todayYmd(), 'events': 2, 'mine': 1}
              ],
              'calendar': cal(state, warning),
            });
          }
          if (o.path == '/schedule') {
            final d = o.queryParameters['date'] as String;
            final p = d.split('-').map(int.parse).toList();
            final s = Wib.fromWib(p[0], p[1], p[2], 9, 0);
            return jsonRes(200, {
              'date': d,
              'items': [
                {
                  'startsAt': s.toIso8601String(),
                  'endsAt': s.add(const Duration(hours: 2)).toIso8601String(),
                  'source': 'CALENDAR',
                  'roomId': 'r1',
                  'roomLabel': 'Ruang 2.03',
                  'title': 'Kuliah Basis Data',
                  'mine': false,
                }
              ],
              'calendar': cal(state, warning),
            });
          }
          pass();
        });

    testWidgets('kalender bulanan + jadwal hari ini + ruangan tersedia', (t) async {
      final h = t.ensureSemantics();
      await pumpApp(t, scheduleApi(), tokens: _tokens);
      await t.tap(find.text('Kalender'));
      await t.pumpAndSettle();
      expect(find.text('Jadwal'), findsWidgets);
      expect(find.bySemanticsLabel(RegExp(r'hari ini, 2 acara')), findsOneWidget);
      expect(find.text('Kuliah Basis Data'), findsOneWidget);
      expect(find.textContaining('Ruangan tersedia ·'), findsOneWidget);
      h.dispose();
    });

    testWidgets('pilih tanggal lain memuat jadwal tanggal itu; bagian ruangan tersedia hilang', (t) async {
      final calls = <RequestOptions>[];
      await pumpApp(t, scheduleApi(onCall: calls.add), tokens: _tokens);
      await t.tap(find.text('Kalender'));
      await t.pumpAndSettle();
      final today = Wib.wibDate(DateTime.now().toUtc());
      // pilih hari lain pada bulan yang sama (angka tanggal unik di grid)
      final other = today.day >= 15 ? 3 : 25;
      await t.tap(find.text('$other').first);
      await t.pumpAndSettle();
      expect(calls.where((o) => o.path == '/schedule').length, greaterThanOrEqualTo(2));
      expect(find.textContaining('Ruangan tersedia ·'), findsNothing);
    });

    testWidgets('sinkron kalender STALE → peringatan + data terakhir', (t) async {
      await pumpApp(t, scheduleApi(state: 'STALE', warning: 'Sinkron terakhir gagal; memakai data lama.'),
          tokens: _tokens);
      await t.tap(find.text('Kalender'));
      await t.pumpAndSettle();
      expect(find.text('Sinkron terakhir gagal; memakai data lama.'), findsOneWidget);
      expect(find.text('Kuliah Basis Data'), findsOneWidget);
    });

    testWidgets('bulan gagal dimuat → pesan + Coba lagi', (t) async {
      await pumpApp(t, scheduleApi(monthFails: true), tokens: _tokens);
      await t.tap(find.text('Kalender'));
      await t.pumpAndSettle();
      expect(find.textContaining('Kalender gagal dimuat'), findsOneWidget);
      expect(find.text('Coba lagi'), findsWidgets);
    });
  });

  // ───────── Prediksi ─────────
  testWidgets('Detail menampilkan perkiraan keramaian + waktu paling lengang', (t) async {
    await pumpApp(
        t,
        api(extra: (o) {
          if (o.path == '/rooms/r1/prediction') {
            return jsonRes(200, {
              'roomId': 'r1',
              'date': o.queryParameters['date'],
              'weekday': 0,
              'sampleWeeks': 8,
              'activeWeeks': 5,
              'confidence': 'MEDIUM',
              'hours': [
                for (var h = 7; h <= 20; h++)
                  {'hour': h, 'probability': h == 10 ? 0.9 : 0.1, 'level': h == 10 ? 'HIGH' : 'LOW', 'known': false}
              ],
              'bestHours': [8, 9, 14],
            });
          }
          pass();
        }),
        tokens: _tokens);
    await go(t, '/rooms/r1');
    await t.scrollUntilVisible(find.text('Perkiraan keramaian hari ini'), 300,
        scrollable: find.byType(Scrollable).first);
    expect(find.text('Waktu paling lengang: 08:00, 09:00, 14:00'), findsOneWidget);
    expect(find.text('Ramai'), findsOneWidget); // legenda berteks, bukan hanya warna
  });

  // ───────── Customer service ─────────
  testWidgets('Customer service: FAQ mengembang; tombol Hubungi admin nonaktif tanpa SUPPORT_EMAIL', (t) async {
    await pumpApp(t, api(), tokens: _tokens);
    await go(t, '/support');
    expect(find.text('Pertanyaan umum'), findsOneWidget);
    await t.tap(find.text('Bagaimana cara check-in?'));
    await t.pumpAndSettle();
    expect(find.textContaining('Pindai QR di pintu ruangan'), findsOneWidget);
    expect(t.widget<ElevatedButton>(find.widgetWithText(ElevatedButton, 'Hubungi admin')).onPressed, isNull);
    expect(find.textContaining('belum dikonfigurasi'), findsOneWidget);
  });

  // ───────── Polish a11y ─────────
  group('Aksesibilitas', () {
    final scenes = <(String, String)>[
      ('Profil', '/profile'),
      ('Pesanan saya', '/bookings'),
      ('Notifikasi', '/notifications'),
      ('Customer service', '/support'),
      ('Detail ruangan', '/rooms/r1'),
      ('Booking', '/rooms/r1/book'),
    ];

    for (final (name, path) in scenes) {
      testWidgets('$name: tanpa overflow di teks 150% dan ukuran target sentuh memadai', (t) async {
        final h = t.ensureSemantics();
        t.platformDispatcher.textScaleFactorTestValue = 1.5;
        addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
        await pumpApp(
            t,
            api(extra: (o) {
              if (o.path == '/rooms/r1/availability') {
                return jsonRes(200, {
                  'roomId': 'r1', 'date': o.queryParameters['date'], 'busy': [],
                  'maxDurationMinutes': 240, 'checkInOpensMinutesBefore': 15,
                });
              }
              if (o.path == '/notifications') {
                return jsonRes(200, {
                  'data': [notif('n1', 'Pengingat booking')],
                  'meta': {'page': 1, 'pageSize': 50, 'total': 1, 'totalPages': 1},
                  'unreadCount': 1
                });
              }
              if (o.path == '/reservations/mine') {
                final data = o.queryParameters['tab'] == 'upcoming'
                    ? [reservation(id: 'x1', start: DateTime.now().toUtc().add(const Duration(hours: 4)))]
                    : [];
                return jsonRes(200, {'data': data, 'meta': {'page': 1, 'pageSize': 50, 'total': data.length, 'totalPages': 1}});
              }
              pass();
            }),
            tokens: _tokens);
        if (path == '/profile') {
          await t.tap(find.text('Profil'));
          await t.pumpAndSettle();
        } else {
          await go(t, path);
        }
        expect(t.takeException(), isNull); // tidak ada RenderFlex overflow
        await expectLater(t, meetsGuideline(androidTapTargetGuideline));
        await expectLater(t, meetsGuideline(labeledTapTargetGuideline));
        h.dispose();
      });
    }
  });
}
