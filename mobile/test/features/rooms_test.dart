import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myruang/core/storage/token_storage.dart';
import 'package:myruang/core/widgets/room_status.dart';
import 'package:myruang/features/rooms/domain/room.dart';
import 'package:myruang/features/rooms/domain/room_filter.dart';

import '../helpers/harness.dart';

const _tokens = TokenPair(accessToken: 'a', refreshToken: 'r');

Map<String, dynamic> roomJson(String id, String number,
        {String status = 'AVAILABLE', bool saved = false, String? name, List<String>? reasons}) =>
    {
      'id': id,
      'number': number,
      'name': name,
      'floor': 2,
      'capacity': 40,
      'building': {'id': 'b1', 'name': 'Gedung Tokong Nanas', 'code': 'TULT'},
      'facilities': [
        {'id': 'f1', 'name': 'Wi-Fi', 'icon': null, 'quantity': 1},
        {'id': 'f2', 'name': 'Proyektor', 'icon': null, 'quantity': 1},
      ],
      'thumbnail': null,
      'status': {'status': status, 'source': null, 'since': null, 'until': null},
      'isSaved': saved,
      'reasons': ?reasons,
    };

Map<String, dynamic> page(List<Map<String, dynamic>> data, {int p = 1, int total = -1, int pages = 1}) => {
      'data': data,
      'meta': {'page': p, 'pageSize': 20, 'total': total < 0 ? data.length : total, 'totalPages': pages},
    };

/// Penangan HTTP tiruan untuk modul ruangan.
ResponseBody Function(RequestOptions) api({
  Map<String, dynamic> Function(RequestOptions)? rooms,
  List<Map<String, dynamic>> history = const [],
  List<Map<String, dynamic>> saved = const [],
  void Function(RequestOptions)? onCall,
}) =>
    (o) {
      onCall?.call(o);
      final path = o.path;
      if (path == '/auth/me') return jsonRes(200, userJson());
      if (path == '/rooms/recommendations') {
        return jsonRes(200, {
          'data': [roomJson('r9', '9.99', name: 'Ruang Rekomendasi', reasons: ['Sering Anda pakai'])],
          'basis': {'personalized': true, 'historySessions': 3},
        });
      }
      if (path == '/rooms') {
        return jsonRes(200, rooms != null ? rooms(o) : page([roomJson('r1', '2.03', name: 'Ruang 2.03')]));
      }
      if (path == '/rooms/r1') {
        return jsonRes(200, {...roomJson('r1', '2.03', name: 'Ruang 2.03'), 'description': null, 'images': [], 'schedule': []});
      }
      if (path == '/checkins/active') return jsonRes(200, {'active': null});
      if (path == '/buildings') {
        return jsonRes(200, {'data': [{'id': 'b1', 'name': 'Tokong Nanas', 'code': 'TULT', 'address': null, 'roomCount': 5}]});
      }
      if (path == '/facilities') {
        return jsonRes(200, {'data': [{'id': 'f1', 'name': 'Wi-Fi', 'icon': null}, {'id': 'f2', 'name': 'Proyektor', 'icon': null}]});
      }
      if (path == '/me/search-history') {
        return o.method == 'DELETE' ? jsonRes(200, {'success': true, 'deleted': history.length}) : jsonRes(200, {'data': history});
      }
      if (path.startsWith('/me/search-history/')) return jsonRes(200, {'success': true, 'deleted': 1});
      if (path == '/me/saved-rooms') return jsonRes(200, page(saved));
      if (path.startsWith('/me/saved-rooms/')) return jsonRes(200, {'saved': o.method == 'PUT'});
      return jsonRes(404, apiErr('NOT_FOUND'));
    };

void main() {
  group('model & filter', () {
    test('Room.fromJson memetakan status, nama tampilan, lokasi', () {
      final r = Room.fromJson(roomJson('r1', '2.03', status: 'RESERVED'));
      expect(r.status, RoomStatus.reserved);
      expect(r.displayName, '2.03'); // name null → nomor
      expect(r.location, 'Gedung Tokong Nanas · Lantai 2');
      expect(r.facilities.length, 2);
    });

    test('RoomFilter.toQuery hanya memuat filter aktif', () {
      expect(const RoomFilter().toQuery(), {'page': 1, 'pageSize': 20});
      final f = const RoomFilter(q: ' tult ', buildingId: 'b1', minCapacity: 30, facilityIds: {'f1', 'f2'}, onlyAvailable: true);
      final q = f.toQuery();
      expect(q['q'], 'tult');
      expect(q['building'], 'b1');
      expect(q['minCapacity'], 30);
      expect((q['facilities'] as String).split(',').toSet(), {'f1', 'f2'});
      expect(q['onlyAvailable'], 'true');
      expect(f.activeCount, 5);
    });

    test('copyWith dapat mengosongkan building/kapasitas', () {
      final f = const RoomFilter(buildingId: 'b1', minCapacity: 30).copyWith(buildingId: null, minCapacity: null);
      expect(f.buildingId, isNull);
      expect(f.minCapacity, isNull);
      expect(f.isEmpty, isTrue);
    });
  });

  testWidgets('Home: sapaan, rekomendasi, dan daftar Kosong sekarang', (t) async {
    final calls = <RequestOptions>[];
    await pumpApp(t, api(onCall: calls.add), tokens: _tokens);
    expect(find.text('Halo, Salman'), findsOneWidget);
    expect(find.text('Ruang 2.03'), findsOneWidget);
    await t.scrollUntilVisible(find.text('Sering Anda pakai'), 300,
        scrollable: find.byType(Scrollable).first);
    expect(find.text('Rekomendasi untuk Anda'), findsOneWidget);
    expect(find.text('Sering Anda pakai'), findsOneWidget);
    expect(find.text('Kosong sekarang'), findsWidgets);
    final list = calls.firstWhere((o) => o.path == '/rooms');
    expect(list.queryParameters['onlyAvailable'], 'true');
  });


  testWidgets('Home: server error pada /rooms → ErrorState, retry berhasil', (t) async {
    var failing = true;
    final h = pumpApp(t, (o) {
      if (o.path == '/rooms' && failing) return jsonRes(500, apiErr('INTERNAL_ERROR', 'Gagal'));
      return api()(o);
    }, tokens: _tokens);
    await h;
    expect(find.text('Gagal memuat'), findsOneWidget);
    failing = false;
    await t.ensureVisible(find.text('Coba lagi'));
    await t.tap(find.text('Coba lagi'));
    await t.pumpAndSettle();
    expect(find.text('Ruang 2.03'), findsOneWidget);
  });

  testWidgets('Home: ketuk chip "Kosong sekarang" → tab Cari menampilkan hasil', (t) async {
    final calls = <RequestOptions>[];
    await pumpApp(t, api(onCall: calls.add), tokens: _tokens);
    await t.tap(find.widgetWithText(InkWell, 'Kosong sekarang').first);
    await t.pumpAndSettle();
    expect(find.text('1 ruangan ditemukan'), findsOneWidget);
    expect(find.text('Tersedia'), findsWidgets); // chip filter aktif + badge
  });

  testWidgets('Search: riwayat tampil, ketuk riwayat menjalankan pencarian, hapus satu & semua', (t) async {
    final calls = <RequestOptions>[];
    await pumpApp(
        t,
        api(history: [
          {'id': 'h1', 'query': 'Lab Jarkom', 'createdAt': '2026-12-04T00:00:00.000Z'},
          {'id': 'h2', 'query': 'Ruang 2.03', 'createdAt': '2026-12-04T00:00:00.000Z'},
        ], onCall: calls.add),
        tokens: _tokens);
    await t.tap(find.text('Cari'));
    await t.pumpAndSettle();
    expect(find.text('Pencarian terakhir'), findsOneWidget);
    expect(find.text('Lab Jarkom'), findsOneWidget);
    expect(find.text('Filter disarankan'), findsOneWidget);
    expect(find.text('Wi-Fi'), findsOneWidget);

    await t.tap(find.byTooltip('Hapus "Lab Jarkom" dari riwayat'));
    await t.pumpAndSettle();
    expect(find.text('Lab Jarkom'), findsNothing);
    expect(calls.any((o) => o.method == 'DELETE' && o.path == '/me/search-history/h1'), isTrue);

    await t.tap(find.text('Hapus semua'));
    await t.pumpAndSettle();
    expect(find.text('Pencarian terakhir'), findsNothing);
    expect(calls.any((o) => o.method == 'DELETE' && o.path == '/me/search-history'), isTrue);
  });

  testWidgets('Search: submit teks → memanggil API dengan q; kosong → EmptyState + reset', (t) async {
    final calls = <RequestOptions>[];
    await pumpApp(t, api(rooms: (o) => page(const []), onCall: calls.add), tokens: _tokens);
    await t.tap(find.text('Cari'));
    await t.pumpAndSettle();
    await t.enterText(find.byType(TextField), 'zzz');
    await t.testTextInput.receiveAction(TextInputAction.search);
    await t.pumpAndSettle();
    expect(calls.where((o) => o.path == '/rooms' && o.queryParameters['q'] == 'zzz'), isNotEmpty);
    expect(find.text('Ruangan tidak ditemukan'), findsOneWidget);
    await t.tap(find.text('Reset pencarian'));
    await t.pumpAndSettle();
    expect(find.text('Filter disarankan'), findsOneWidget);
  });

  testWidgets('Search: filter sheet → terapkan gedung + fasilitas', (t) async {
    final calls = <RequestOptions>[];
    await pumpApp(t, api(onCall: calls.add), tokens: _tokens);
    await t.tap(find.text('Cari'));
    await t.pumpAndSettle();
    await t.tap(find.byTooltip('Filter'));
    await t.pumpAndSettle();
    expect(find.text('Gedung'), findsOneWidget);
    await t.tap(find.text('Tokong Nanas'));
    await t.tap(find.text('30+ orang'));
    await t.tap(find.descendant(of: find.byType(BottomSheet), matching: find.text('Wi-Fi')));
    await t.pump();
    await t.tap(find.text('Terapkan'));
    await t.pumpAndSettle();
    final q = calls.lastWhere((o) => o.path == '/rooms').queryParameters;
    expect(q['building'], 'b1');
    expect(q['minCapacity'], 30);
    expect(q['facilities'], 'f1');
    expect(find.text('Tokong Nanas'), findsOneWidget); // chip aktif
  });

  testWidgets('Search: infinite scroll memuat halaman 2', (t) async {
    final pages = <dynamic>[];
    await pumpApp(t, api(rooms: (o) {
      final p = o.queryParameters['page'] as int;
      pages.add(p);
      return page(
        [for (var i = 0; i < 6; i++) roomJson('p$p-$i', '$p.0$i', name: 'Ruang $p-$i')],
        p: p, total: 12, pages: 2);
    }), tokens: _tokens);
    await t.tap(find.text('Cari'));
    await t.pumpAndSettle();
    await t.tap(find.text('Kosong sekarang'));
    await t.pumpAndSettle();
    expect(find.text('12 ruangan ditemukan'), findsOneWidget);
    await t.drag(find.byType(ListView).last, const Offset(0, -3000));
    await t.pumpAndSettle();
    expect(pages, contains(2));
  });

  testWidgets('Simpan ruangan: optimistis, panggil PUT; gagal → kembali + toast', (t) async {
    final calls = <RequestOptions>[];
    var failSave = false;
    await pumpApp(t, (o) {
      if (o.path.startsWith('/me/saved-rooms/') && failSave) return jsonRes(500, apiErr('INTERNAL_ERROR', 'Gagal menyimpan'));
      return api(onCall: calls.add)(o);
    }, tokens: _tokens);
    await t.tap(find.byTooltip('Simpan ruangan').first);
    await t.pumpAndSettle();
    expect(calls.any((o) => o.method == 'PUT' && o.path.startsWith('/me/saved-rooms/')), isTrue);
    expect(find.byTooltip('Hapus dari tersimpan'), findsWidgets);

    failSave = true;
    await t.tap(find.byTooltip('Hapus dari tersimpan').first);
    await t.pumpAndSettle();
    expect(find.text('Gagal menyimpan'), findsOneWidget);
    expect(find.byTooltip('Hapus dari tersimpan'), findsWidgets); // dikembalikan
  });

  testWidgets('Tersimpan: kosong → EmptyState; berisi → daftar', (t) async {
    await pumpApp(t, api(), tokens: _tokens);
    await t.tap(find.byTooltip('Ruangan tersimpan'));
    await t.pumpAndSettle();
    expect(find.text('Belum ada ruangan tersimpan'), findsOneWidget);
  });

  testWidgets('Tersimpan: daftar tampil', (t) async {
    await pumpApp(t, api(saved: [roomJson('s1', '5.01', name: 'Lab Jarkom', saved: true)]), tokens: _tokens);
    await t.tap(find.byTooltip('Ruangan tersimpan'));
    await t.pumpAndSettle();
    expect(find.text('Lab Jarkom'), findsOneWidget);
  });

  testWidgets('Realtime: event room:status mengubah badge tanpa muat ulang', (t) async {
    final h = await pumpApp(t, api(), tokens: _tokens);
    expect(find.text('Tersedia'), findsWidgets);
    h.socket.emitStatus('r1', 'OCCUPIED');
    await t.pumpAndSettle();
    expect(find.text('Terisi'), findsWidgets);
  });

  testWidgets('Ketuk kartu → halaman detail ruangan', (t) async {
    await pumpApp(t, api(), tokens: _tokens);
    await t.tap(find.text('Ruang 2.03'));
    await t.pumpAndSettle();
    expect(find.text('Pesan sekarang'), findsOneWidget);
  });
}
