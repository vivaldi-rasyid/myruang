// ignore_for_file: invalid_use_of_visible_for_testing_member
// E2E Unit 9.3 — APLIKASI MOBILE UTUH (UI Flutter asli: router, provider, widget) ↔ backend NYATA (HTTP + Socket.IO + Postgres).
// Tanpa emulator: widget dirender oleh test harness Flutter, tetapi jaringan NYATA (bukan adapter tiruan).
// Tidak tercakup (butuh perangkat): kamera QR, izin sistem, FCM, secure storage OS.
//
// Prasyarat: backend jalan di localhost:3000 dengan seed; sandi admin seed = SEED_PASSWORD (default dev di bawah).
// Jalankan:
//   flutter test integration_real/app_e2e_test.dart --dart-define=API_BASE_URL=http://localhost:3000 [--dart-define=ADMIN_PASSWORD=...]
// Data uji bertanda "E2E-"; bersihkan dengan: cd backend && npx tsx scripts/purge-e2e.ts
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myruang/app.dart';
import 'package:myruang/core/network/api_client.dart';
import 'package:myruang/core/providers.dart';
import 'package:myruang/core/storage/app_prefs.dart';
import 'package:myruang/core/storage/token_storage.dart';
import 'package:myruang/features/checkin/presentation/qr_scanner.dart';
import 'package:myruang/features/push/presentation/push_registrar.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../test/helpers/harness.dart' show FakePush;

const _base = String.fromEnvironment('API_BASE_URL', defaultValue: 'http://localhost:3000');
const _adminPass = String.fromEnvironment('ADMIN_PASSWORD', defaultValue: 'MyRuang-Dev-2026!');
const _newPass = 'E2e-Sandi-Baru-123';

final _run = DateTime.now().millisecondsSinceEpoch.toRadixString(36);
final _num = 'E${_run.toUpperCase()}'.substring(0, 9);
final _roomName = 'E2E-$_run Lab';
final _email = 'e2e-$_run-app@student.telkomuniversity.ac.id';

/// Tunggu hingga [finder] muncul; jaringan nyata → beri event loop waktu lewat runAsync.
Future<void> until(WidgetTester t, Finder f, {int seconds = 20}) async {
  final end = DateTime.now().add(Duration(seconds: seconds));
  while (DateTime.now().isBefore(end)) {
    await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 120)));
    await t.pump(const Duration(milliseconds: 120));
    if (f.evaluate().isNotEmpty) {
      await t.pump(const Duration(milliseconds: 200));
      return;
    }
  }
  final texts = find.byType(Text).evaluate().map((e) => (e.widget as Text).data ?? (e.widget as Text).textSpan?.toPlainText() ?? '').where((x) => x.isNotEmpty).take(100).toList();
  fail('Tidak muncul dalam ${seconds}s: $f | Teks di layar: $texts');
}

Future<void> tapAndWait(WidgetTester t, Finder f, Finder next) async {
  await t.ensureVisible(f);
  await t.tap(f);
  await until(t, next);
}

void main() {
  late Dio api; // klien admin (tanpa interceptor)
  late Map<String, String> admin;
  late String roomId;
  late String qrCode;
  late String tempPassword;

  setUpAll(() async {
    HttpOverrides.global = null; // izinkan HTTP nyata di harness tes
    api = Dio(BaseOptions(baseUrl: '$_base/api/v1', validateStatus: (_) => true));
    final l = await api.post('/auth/login', data: {'email': 'admin.demo@telkomuniversity.ac.id', 'password': _adminPass});
    expect(l.statusCode, 200, reason: 'login admin seed gagal — set --dart-define=ADMIN_PASSWORD');
    admin = {'authorization': 'Bearer ${l.data['accessToken']}'};
    Options o() => Options(headers: admin);

    final b = await api.get('/buildings', options: o());
    final buildingId = (b.data['data'] as List).first['id'] as String;
    final r = await api.post('/admin/rooms', options: o(), data: {
      'buildingId': buildingId, 'number': _num, 'name': _roomName, 'floor': 1, 'capacity': 30, 'isActive': true, 'facilities': []
    });
    expect(r.statusCode, 201, reason: '${r.data}');
    roomId = r.data['id'] as String;
    final d = await api.get('/admin/rooms/$roomId', options: o());
    qrCode = d.data['qrCode'] as String;
    final u = await api.post('/admin/users', options: o(), data: {'name': 'E2E-$_run Mahasiswa App', 'email': _email, 'role': 'STUDENT'});
    expect(u.statusCode, 201, reason: '${u.data}');
    tempPassword = u.data['temporaryPassword'] as String;
  });

  testWidgets('UC1–UC4 di UI mobile: masuk (sandi sementara→ganti) → cari → detail → status → check-in manual → check-out', (t) async {
    t.view.physicalSize = const Size(390, 844);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.resetPhysicalSize);
    addTearDown(t.view.resetDevicePixelRatio);
    SharedPreferences.setMockInitialValues({'onboarding_done': true});
    final prefs = AppPrefs(await SharedPreferences.getInstance());
    final storage = MemoryTokenStorage();
    final dio = createApiClient(storage: storage, baseUrl: '$_base/api/v1');

    await t.pumpWidget(ProviderScope(
      overrides: [
        appPrefsProvider.overrideWithValue(prefs),
        tokenStorageProvider.overrideWithValue(storage),
        dioProvider.overrideWithValue(dio),
        pushServiceProvider.overrideWithValue(FakePush()),
        // Kamera tidak ada di harness: pemindai diganti tombol yang "memindai" kode QR ruangan sungguhan (jalur POST /checkins dengan qrCode tetap nyata).
        qrScannerBuilderProvider.overrideWithValue((ctx, onCode) => Center(child: ElevatedButton(onPressed: () => onCode(qrCode), child: const Text('Simulasi pindai')))),
        // socketServiceProvider NYATA → Socket.IO ke backend
      ],
      child: const MyRuangApp(),
    ));
    final container = ProviderScope.containerOf(t.element(find.byType(MyRuangApp)));
    await t.runAsync(() => container.read(sessionProvider.notifier).restore());
    await t.pumpAndSettle();

    // ── Login dengan kata sandi sementara → dipaksa ganti sandi ──
    await until(t, find.text('Masuk').first);
    await t.enterText(find.byType(TextField).at(0), _email);
    await t.enterText(find.byType(TextField).at(1), tempPassword);
    await tapAndWait(t, find.widgetWithText(ElevatedButton, 'Masuk').first, find.text('Ubah kata sandi'));
    final fields = find.byType(TextField);
    for (final (i, v) in [(0, tempPassword), (1, _newPass), (2, _newPass)]) {
      await t.tap(fields.at(i));
      await t.pump(const Duration(milliseconds: 200));
      await t.enterText(fields.at(i), v);
      await t.pump(const Duration(milliseconds: 200));
    }
    expect(fields.evaluate().map((e) => (e.widget as TextField).controller!.text).toList(), [tempPassword, _newPass, _newPass]);
    await t.ensureVisible(find.text('Simpan'));
    await t.tap(find.text('Simpan'));
    await t.pump(const Duration(milliseconds: 500));
    await until(t, find.textContaining('Halo'));

    // ── UC1: cari ruangan lewat kata kunci ──
    await t.tap(find.text('Cari').last);
    await t.pumpAndSettle();
    await t.enterText(find.byType(TextField).first, _num);
    await t.testTextInput.receiveAction(TextInputAction.search);
    await until(t, find.textContaining(_roomName));
    expect(find.text('Tersedia'), findsWidgets); // status + label teks

    // ── Detail ruangan ──
    await tapAndWait(t, find.textContaining(_roomName).first, find.text('Saya masuk'));

    // ── UC3: crowdsourcing Saya masuk → Terisi → Saya keluar → Tersedia ──
    await t.drag(find.byType(Scrollable).first, const Offset(0, -400));
    await t.pump(const Duration(milliseconds: 300));
    await t.tap(find.text('Saya masuk'));
    await until(t, find.text('Saya keluar'));
    expect(find.text('Terisi'), findsWidgets);
    await t.drag(find.byType(Scrollable).first, const Offset(0, -400));
    await t.pump(const Duration(milliseconds: 300));
    await t.tap(find.text('Saya keluar'));
    await until(t, find.text('Saya masuk'));

    // ── UC2: perubahan dari ADMIN tampil realtime tanpa refresh (Socket.IO nyata) ──
    final ov = await t.runAsync(() => api.put('/admin/rooms/$roomId/status', options: Options(headers: admin), data: {'status': 'OCCUPIED', 'reason': 'E2E'}));
    expect(ov!.statusCode, 200, reason: '${ov.data}');
    await until(t, find.textContaining('Terisi'), seconds: 15);
    await t.runAsync(() => api.delete('/admin/rooms/$roomId/status', options: Options(headers: admin)));
    await until(t, find.textContaining('Tersedia'), seconds: 15);

    // ── UC4: check-in dengan kode manual → sesi aktif → check-out ──
    await t.drag(find.byType(Scrollable).first, const Offset(0, -400));
    await t.pump(const Duration(milliseconds: 300));
    await tapAndWait(t, find.text('Check-in dengan QR'), find.text('Pindai QR ruangan'));
    await tapAndWait(t, find.text('Simulasi pindai'), find.text('Sesi check-in'));
    expect(find.text('Check Out'), findsOneWidget);
    await tapAndWait(t, find.text('Check Out'), find.text('Check out sekarang?'));
    await tapAndWait(t, find.text('Check out'), find.textContaining('Halo')); // konfirmasi → kembali ke Beranda
    // Sisi server: sesi selesai & ruangan kembali tersedia
    final done = await t.runAsync(() => api.get('/admin/reservations', options: Options(headers: admin), queryParameters: {'roomId': roomId}));
    expect((done!.data['data'] as List).first['status'], 'COMPLETED');

    // Bongkar pohon widget (menutup socket, timer toast) agar tidak ada Timer tertunda.
    await t.pumpWidget(const SizedBox());
    await t.runAsync(() => Future<void>.delayed(const Duration(seconds: 3)));
    await t.pump(const Duration(minutes: 2));
  });
}
