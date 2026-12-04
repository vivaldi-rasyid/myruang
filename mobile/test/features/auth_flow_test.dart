import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myruang/core/router/app_router.dart';
import 'package:myruang/core/storage/token_storage.dart';
import 'package:myruang/features/auth/domain/user.dart';
import 'package:myruang/features/auth/presentation/session_controller.dart';
import 'package:myruang/features/profile/presentation/change_password_page.dart';
import 'package:myruang/features/profile/presentation/profile_page.dart';

import '../helpers/harness.dart';

const _tokens = TokenPair(accessToken: 'a', refreshToken: 'r');

void main() {
  group('resolveRedirect', () {
    const out = SessionState(SessionStatus.signedOut);
    final inn = SessionState(SessionStatus.signedIn, _user());

    test('unknown → splash', () {
      expect(
          resolveRedirect(
              session: const SessionState(SessionStatus.unknown),
              onboardingDone: true,
              location: Routes.home),
          Routes.splash);
    });
    test('keluar + belum onboarding → onboarding; sudah → login', () {
      expect(resolveRedirect(session: out, onboardingDone: false, location: Routes.splash), Routes.onboarding);
      expect(resolveRedirect(session: out, onboardingDone: true, location: Routes.splash), Routes.login);
      expect(resolveRedirect(session: out, onboardingDone: true, location: Routes.login), isNull);
      expect(resolveRedirect(session: out, onboardingDone: true, location: Routes.home), Routes.login);
    });
    test('masuk → keluar dari layar auth, tetap di rute lain', () {
      expect(resolveRedirect(session: inn, onboardingDone: true, location: Routes.login), Routes.home);
      expect(resolveRedirect(session: inn, onboardingDone: true, location: Routes.profile), isNull);
    });
    test('mustChangePassword dipaksa ke ganti sandi', () {
      final must = SessionState(SessionStatus.signedIn, _user(must: true));
      expect(resolveRedirect(session: must, onboardingDone: true, location: Routes.home), Routes.changePassword);
      expect(resolveRedirect(session: must, onboardingDone: true, location: Routes.changePassword), isNull);
    });
  });

  test('initialsOf', () {
    expect(initialsOf('Salman Baihaqi'), 'SB');
    expect(initialsOf('Dzikra Langit Nandiasa'), 'DN');
    expect(initialsOf('  budi '), 'B');
    expect(initialsOf(''), '?');
  });

  test('validateNewPassword mengikuti aturan backend', () {
    expect(ChangePasswordPageStateAccess.v('abc1'), 'Minimal 8 karakter');
    expect(ChangePasswordPageStateAccess.v('abcdefgh'), 'Harus mengandung angka');
    expect(ChangePasswordPageStateAccess.v('12345678'), 'Harus mengandung huruf');
    expect(ChangePasswordPageStateAccess.v('abcdefg1'), isNull);
  });

  testWidgets('belum onboarding → onboarding, Lewati → Login', (t) async {
    await pumpApp(t, (_) => jsonRes(404, apiErr('X')), onboardingDone: false);
    expect(find.text('Cari ruangan kosong'), findsOneWidget);
    await t.tap(find.text('Lanjut'));
    await t.pumpAndSettle();
    expect(find.text('Status real-time'), findsOneWidget);
    await t.tap(find.text('Lewati'));
    await t.pumpAndSettle();
    expect(find.text('Gunakan email kampus Telkom University'), findsOneWidget);
  });

  testWidgets('login: validasi lokal tanpa memanggil API', (t) async {
    final h = await pumpApp(t, (_) => jsonRes(404, apiErr('X')));
    await t.tap(find.widgetWithText(ElevatedButton, 'Masuk'));
    await t.pumpAndSettle();
    expect(find.text('Email wajib diisi'), findsOneWidget);
    expect(find.text('Kata sandi wajib diisi'), findsOneWidget);
    expect(h.adapter.log, isEmpty);
  });

  testWidgets('login: kredensial salah → banner, tetap di Login', (t) async {
    await pumpApp(t, (o) => jsonRes(401, apiErr('INVALID_CREDENTIALS')));
    await t.enterText(find.byType(TextField).at(0), 'a@student.telkomuniversity.ac.id');
    await t.enterText(find.byType(TextField).at(1), 'salah123');
    await t.tap(find.widgetWithText(ElevatedButton, 'Masuk'));
    await t.pumpAndSettle();
    expect(find.textContaining('Email atau kata sandi salah'), findsOneWidget);
    expect(find.text('Gunakan email kampus Telkom University'), findsOneWidget);
  });

  testWidgets('login berhasil → Profil bisa dibuka; token disimpan; socket tersambung', (t) async {
    final h = await pumpApp(t, (o) {
      if (o.path == '/auth/login') {
        return jsonRes(200, {
          'accessToken': 'acc', 'refreshToken': 'ref', 'tokenType': 'Bearer',
          'expiresIn': 900, 'user': userJson(),
        });
      }
      return jsonRes(404, apiErr('X'));
    });
    await t.enterText(find.byType(TextField).at(0), 'salman@student.telkomuniversity.ac.id');
    await t.enterText(find.byType(TextField).at(1), 'Rahasia123');
    await t.tap(find.widgetWithText(ElevatedButton, 'Masuk'));
    await t.pumpAndSettle();
    expect(find.text('Halo, Salman'), findsOneWidget);
    expect((await h.storage.read())!.accessToken, 'acc');
    expect(h.socket.connected, isTrue);

    await t.tap(find.text('Profil'));
    await t.pumpAndSettle();
    expect(find.text('Salman Baihaqi'), findsOneWidget);
    expect(find.text('SB'), findsOneWidget);
    expect(find.textContaining('1301223456'), findsOneWidget);
  });

  testWidgets('sesi dipulihkan dari token tersimpan → langsung Beranda', (t) async {
    final h = await pumpApp(t, (o) =>
        o.path == '/auth/me' ? jsonRes(200, userJson()) : jsonRes(404, apiErr('X')),
        tokens: _tokens);
    expect(find.text('Halo, Salman'), findsOneWidget);
    expect(h.socket.connected, isTrue);
  });

  testWidgets('logout: dialog konfirmasi → token dihapus → Login', (t) async {
    final h = await pumpApp(t, (o) {
      if (o.path == '/auth/me') return jsonRes(200, userJson());
      if (o.path == '/auth/logout') return jsonRes(200, {'success': true});
      return jsonRes(404, apiErr('X'));
    }, tokens: _tokens);
    await t.tap(find.text('Profil'));
    await t.pumpAndSettle();
    await t.tap(find.text('Keluar'));
    await t.pumpAndSettle();
    expect(find.text('Keluar dari akun?'), findsOneWidget);

    // Batal tidak keluar.
    await t.tap(find.text('Batal'));
    await t.pumpAndSettle();
    expect(await h.storage.read(), isNotNull);

    await t.tap(find.text('Keluar'));
    await t.pumpAndSettle();
    await t.tap(find.widgetWithText(ElevatedButton, 'Keluar'));
    await t.pumpAndSettle();
    expect(await h.storage.read(), isNull);
    expect(h.socket.connected, isFalse);
    expect(find.text('Gunakan email kampus Telkom University'), findsOneWidget);
    expect(h.adapter.log.any((o) => o.path == '/auth/logout'), isTrue);
  });

  testWidgets('akun sandi sementara → dipaksa ke Ubah kata sandi', (t) async {
    await pumpApp(t, (o) =>
        o.path == '/auth/me' ? jsonRes(200, userJson(mustChange: true)) : jsonRes(404, apiErr('X')),
        tokens: _tokens);
    expect(find.text('Ubah kata sandi'), findsWidgets);
    expect(find.textContaining('kata sandi sementara'), findsOneWidget);
  });

  testWidgets('tema: pilih Gelap tersimpan', (t) async {
    await pumpApp(t, (o) =>
        o.path == '/auth/me' ? jsonRes(200, userJson()) : jsonRes(404, apiErr('X')),
        tokens: _tokens);
    await t.tap(find.text('Profil'));
    await t.pumpAndSettle();
    await t.tap(find.text('Pengaturan'));
    await t.pumpAndSettle();
    expect(find.text('Ikuti sistem'), findsOneWidget);
    await t.tap(find.text('Tema'));
    await t.pumpAndSettle();
    await t.tap(find.text('Gelap'));
    await t.pumpAndSettle();
    expect(find.text('Gelap'), findsOneWidget);
    final app = t.widget<MaterialApp>(find.byType(MaterialApp));
    expect(app.themeMode, ThemeMode.dark);
  });
}

AppUser _user({bool must = false}) => AppUser(
    id: 'u1', name: 'A', email: 'a@x', role: UserRole.student, mustChangePassword: must);
