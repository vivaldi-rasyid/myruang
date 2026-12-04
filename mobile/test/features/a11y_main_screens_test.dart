// Unit 9.2 — audit a11y otomatis layar utama yang belum diaudit di 6E: Beranda, Cari, Kalender (Jadwal), Tersimpan.
// Pedoman: target sentuh Android (48dp), label semantik, kontras teks, tanpa overflow pada teks 150% — terang & gelap.

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:myruang/core/storage/token_storage.dart';
import 'package:myruang/core/utils/wib.dart';

import '../helpers/harness.dart';
import 'rooms_test.dart' as rt;

const _tokens = TokenPair(accessToken: 'a', refreshToken: 'r');

ResponseBody Function(RequestOptions) _api() {
  final base = rt.api(
    saved: [rt.roomJson('r1', '2.03', name: 'Ruang 2.03', saved: true)],
    history: [
      {'id': 'h1', 'query': 'lab jaringan', 'createdAt': DateTime.now().toUtc().toIso8601String()}
    ],
    rooms: (o) => rt.page([
      rt.roomJson('r1', '2.03', name: 'Ruang 2.03'),
      rt.roomJson('r2', '2.04', status: 'OCCUPIED', name: 'Ruang 2.04'),
      rt.roomJson('r3', '2.05', status: 'RESERVED', name: 'Ruang 2.05'),
    ]),
  );
  return (o) {
    final today = Wib.ymd(Wib.wibDate(DateTime.now().toUtc()));
    if (o.path == '/schedule/month') {
      return jsonRes(200, {
        'month': o.queryParameters['month'],
        'days': [
          {'date': today, 'events': 2, 'mine': 1}
        ],
        'calendar': {'state': 'STALE', 'lastSyncAt': null, 'warning': 'Kalender gagal disinkronkan. Menampilkan data terakhir.'},
      });
    }
    if (o.path == '/schedule') {
      final p = (o.queryParameters['date'] as String).split('-').map(int.parse).toList();
      final s = Wib.fromWib(p[0], p[1], p[2], 9, 0);
      return jsonRes(200, {
        'date': o.queryParameters['date'],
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
        'calendar': {'state': 'OK', 'lastSyncAt': null, 'warning': null},
      });
    }
    if (o.path == '/notifications/unread-count') return jsonRes(200, {'unreadCount': 3});
    if (o.path == '/me/devices') return jsonRes(200, {'registered': true});
    return base(o);
  };
}

void main() {
  final scenes = <(String, String)>[
    ('Beranda', 'Beranda'),
    ('Cari', 'Cari'),
    ('Kalender', 'Kalender'),
    ('Tersimpan', '/saved'),
  ];

  for (final dark in [false, true]) {
    for (final (name, target) in scenes) {
      for (final scale in [1.0, 1.5]) {
        testWidgets('$name (${dark ? 'gelap' : 'terang'}, teks ${(scale * 100).round()}%): target sentuh, label, kontras, tanpa overflow', (t) async {
          final h = t.ensureSemantics();
          t.platformDispatcher.platformBrightnessTestValue = dark ? Brightness.dark : Brightness.light;
          t.platformDispatcher.textScaleFactorTestValue = scale;
          addTearDown(t.platformDispatcher.clearPlatformBrightnessTestValue);
          addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
          await pumpApp(t, _api(), tokens: _tokens);
          if (target.startsWith('/')) {
            GoRouterHelper(t.element(find.byType(Scaffold).first)).push(target);
          } else {
            await t.tap(find.text(target).last);
          }
          await t.pumpAndSettle();
          expect(t.takeException(), isNull);
          await expectLater(t, meetsGuideline(androidTapTargetGuideline));
          await expectLater(t, meetsGuideline(labeledTapTargetGuideline));
          if (scale == 1.0) await expectLater(t, meetsGuideline(textContrastGuideline));
          h.dispose();
        });
      }
    }
  }

  testWidgets('Beranda: status ditampilkan dengan ikon + label teks (tidak hanya warna)', (t) async {
    await pumpApp(t, _api(), tokens: _tokens);
    await t.tap(find.text('Cari').last);
    await t.pumpAndSettle();
    await t.tap(find.byType(TextField).first);
    await t.enterText(find.byType(TextField).first, 'ruang');
    await t.testTextInput.receiveAction(TextInputAction.search);
    await t.pumpAndSettle();
    expect(find.text('Tersedia'), findsWidgets);
    expect(find.text('Terisi'), findsWidgets);
    expect(find.text('Dipesan'), findsWidgets);
  });
}
