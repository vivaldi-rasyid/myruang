import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers.dart';
import '../../push/presentation/push_registrar.dart';
import '../domain/user.dart';

enum SessionStatus { unknown, signedOut, signedIn }

class SessionState {
  const SessionState(this.status, [this.user]);
  final SessionStatus status;
  final AppUser? user;
}

/// Status sesi untuk router (guard) — dipulihkan dari token tersimpan saat start.
class SessionController extends Notifier<SessionState> {
  @override
  SessionState build() => const SessionState(SessionStatus.unknown);

  Future<void> restore() async {
    final pair = await ref.read(tokenStorageProvider).read();
    if (pair == null) {
      state = const SessionState(SessionStatus.signedOut);
      return;
    }
    try {
      final user = await ref.read(authRepositoryProvider).me();
      final fresh = await ref.read(tokenStorageProvider).read();
      _enter(user, fresh?.accessToken ?? pair.accessToken);
    } catch (_) {
      // Token yang tak terpulihkan sudah dihapus oleh interceptor. Bila hanya
      // jaringan yang gagal, token tetap tersimpan tetapi pengguna diminta
      // masuk ulang (6B: belum ada mode offline).
      state = const SessionState(SessionStatus.signedOut);
    }
  }

  Future<void> login(String email, String password) async {
    final user = await ref.read(authRepositoryProvider).login(email, password);
    final pair = await ref.read(tokenStorageProvider).read();
    _enter(user, pair?.accessToken);
  }

  /// Setelah ganti sandi: token baru sudah tersimpan; muat ulang profil
  /// (membersihkan `mustChangePassword`) dan sambung ulang socket.
  Future<void> passwordChanged() async {
    final user = await ref.read(authRepositoryProvider).me();
    final pair = await ref.read(tokenStorageProvider).read();
    _enter(user, pair?.accessToken);
  }

  Future<void> logout() async {
    await ref.read(pushRegistrarProvider).unregister();
    ref.read(socketServiceProvider).disconnect();
    await ref.read(authRepositoryProvider).logout();
    state = const SessionState(SessionStatus.signedOut);
  }

  /// Dipanggil interceptor saat refresh gagal (token sudah dihapus).
  void expire() {
    ref.read(socketServiceProvider).disconnect();
    state = const SessionState(SessionStatus.signedOut);
  }

  void _enter(AppUser user, String? accessToken) {
    if (accessToken != null && !user.mustChangePassword) {
      ref.read(socketServiceProvider).connect(accessToken);
      // Daftarkan token FCM (tidak menunggu; kegagalan diabaikan).
      unawaited(ref.read(pushRegistrarProvider).register());
    }
    state = SessionState(SessionStatus.signedIn, user);
  }
}
