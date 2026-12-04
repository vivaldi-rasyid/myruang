import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../reservations/presentation/reservation_providers.dart';
import '../data/push_service.dart';

final pushServiceProvider = Provider<PushService>((ref) => FcmPushService());

/// Mendaftarkan token FCM ke backend (`PUT /me/devices`) setelah masuk dan
/// mencabutnya saat keluar. Semua kegagalan ditelan: push bersifat pelengkap.
class PushRegistrar {
  PushRegistrar(this.ref);
  final Ref ref;
  String? _token;
  StreamSubscription<String>? _sub;

  Future<void> register() async {
    try {
      final svc = ref.read(pushServiceProvider);
      final repo = ref.read(reservationRepositoryProvider);
      final token = await svc.start();
      if (token == null) return;
      _token = token;
      await repo.registerDevice(token, svc.platform);
      await _sub?.cancel();
      _sub = svc.onTokenRefresh.listen((t) async {
        try {
          await repo.registerDevice(t, svc.platform);
          _token = t;
        } catch (_) {}
      });
    } catch (_) {}
  }

  /// Panggil SEBELUM token auth dihapus.
  Future<void> unregister() async {
    await _sub?.cancel();
    _sub = null;
    final t = _token;
    _token = null;
    if (t == null) return;
    try {
      await ref.read(reservationRepositoryProvider).unregisterDevice(t);
    } catch (_) {}
  }
}

final pushRegistrarProvider = Provider<PushRegistrar>((ref) => PushRegistrar(ref));
