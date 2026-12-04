import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:myruang/core/storage/token_storage.dart';
import 'package:myruang/features/profile/presentation/change_password_page.dart';

import '../helpers/harness.dart';

// Unit 9.1 — halaman Ubah kata sandi (mode paksa sandi sementara) + SecureTokenStorage.
const _tokens = TokenPair(accessToken: 'a', refreshToken: 'r');

Future<void> _fill(WidgetTester t, String cur, String next, String conf) async {
  final f = find.byType(TextField);
  expect(f, findsNWidgets(3));
  await t.enterText(f.at(0), cur);
  await t.enterText(f.at(1), next);
  await t.enterText(f.at(2), conf);
  await t.tap(find.text('Simpan'));
  await t.pumpAndSettle();
}

void main() {
  testWidgets('validasi di klien: konfirmasi beda & sandi lemah → tanpa request', (t) async {
    final h = await pumpApp(t, (o) =>
        o.path == '/auth/me' ? jsonRes(200, userJson(mustChange: true)) : jsonRes(404, apiErr('X')),
        tokens: _tokens);
    await _fill(t, '', 'abc', 'xyz');
    expect(find.text('Kata sandi saat ini wajib diisi'), findsOneWidget);
    expect(find.text('Minimal 8 karakter'), findsOneWidget);
    expect(find.text('Konfirmasi tidak sama'), findsOneWidget);
    expect(h.adapter.log.where((o) => o.path == '/auth/change-password'), isEmpty);
  });

  testWidgets('WRONG_PASSWORD → galat pada kolom sandi saat ini', (t) async {
    await pumpApp(t, (o) {
      if (o.path == '/auth/me') return jsonRes(200, userJson(mustChange: true));
      if (o.path == '/auth/change-password') return jsonRes(401, apiErr('WRONG_PASSWORD'));
      return jsonRes(404, apiErr('X'));
    }, tokens: _tokens);
    await _fill(t, 'Salah123', 'Baru12345', 'Baru12345');
    expect(find.text('Kata sandi saat ini salah'), findsOneWidget);
  });

  testWidgets('SAME_PASSWORD → pesan pada kolom sandi baru', (t) async {
    await pumpApp(t, (o) {
      if (o.path == '/auth/me') return jsonRes(200, userJson(mustChange: true));
      if (o.path == '/auth/change-password') return jsonRes(400, apiErr('SAME_PASSWORD'));
      return jsonRes(404, apiErr('X'));
    }, tokens: _tokens);
    await _fill(t, 'Lama12345', 'Lama12345', 'Lama12345');
    expect(find.text('Kata sandi baru harus berbeda dari yang lama'), findsOneWidget);
  });

  testWidgets('galat tak dikenal → banner pesan server', (t) async {
    await pumpApp(t, (o) {
      if (o.path == '/auth/me') return jsonRes(200, userJson(mustChange: true));
      if (o.path == '/auth/change-password') return jsonRes(503, apiErr('UNAVAILABLE', 'Server sibuk'));
      return jsonRes(404, apiErr('X'));
    }, tokens: _tokens);
    await _fill(t, 'Lama12345', 'Baru12345', 'Baru12345');
    expect(find.text('Server sibuk'), findsOneWidget);
  });

  testWidgets('sukses: token baru tersimpan, flag mustChange hilang → keluar dari halaman paksa', (t) async {
    var changed = false;
    final h = await pumpApp(t, (o) {
      if (o.path == '/auth/me') return jsonRes(200, userJson(mustChange: !changed));
      if (o.path == '/auth/change-password') {
        changed = true;
        return jsonRes(200, {'accessToken': 'a2', 'refreshToken': 'r2'});
      }
      return jsonRes(404, apiErr('X'));
    }, tokens: _tokens);
    // Simpan token baru seperti repositori asli (response dipakai AuthRepository.changePassword).
    await _fill(t, 'Lama12345', 'Baru12345', 'Baru12345');
    final p = await h.storage.read();
    expect(p?.refreshToken, 'r2');
    expect(find.textContaining('kata sandi sementara'), findsNothing);
    // Regresi bug #7 (9.3, ditemukan E2E nyata): setelah ganti sandi paksa pengguna harus dibawa ke Beranda, bukan tertahan di halaman ini.
    await t.pumpAndSettle();
    expect(find.text('Ubah kata sandi'), findsNothing);
    expect(find.textContaining('Halo'), findsOneWidget);
  });

  test('aturan sandi klien identik dengan backend PasswordSchema (tabel sama dgn backend/tests/unit/lib.test.ts)', () {
    const cases = <(String, bool)>[
      ('abc12', false),
      ('abcdefgh', false),
      ('12345678', false),
      ('abcdefg1', true),
      ('a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1', true), // 72
      ('a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1x', false), // 73
    ];
    for (final (pw, ok) in cases) {
      expect(ChangePasswordPageStateAccess.v(pw) == null, ok, reason: '${pw.length} karakter');
    }
    expect('a1' * 36, hasLength(72));
  });

  group('SecureTokenStorage', () {
    setUp(() => FlutterSecureStorage.setMockInitialValues({}));

    test('read kosong → null; write → read; clear → null', () async {
      final s = SecureTokenStorage();
      expect(await s.read(), isNull);
      await s.write(const TokenPair(accessToken: 'AT', refreshToken: 'RT'));
      final p = await s.read();
      expect(p?.accessToken, 'AT');
      expect(p?.refreshToken, 'RT');
      await s.clear();
      expect(await s.read(), isNull);
    });

    test('hanya satu token tersimpan → dianggap tidak ada sesi', () async {
      FlutterSecureStorage.setMockInitialValues({'access_token': 'AT'});
      expect(await SecureTokenStorage().read(), isNull);
    });
  });
}
