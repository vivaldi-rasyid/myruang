import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'network/api_client.dart';
import 'realtime/socket_service.dart';
import 'storage/app_prefs.dart';
import 'storage/token_storage.dart';
import '../features/auth/data/auth_repository.dart';
import '../features/auth/presentation/session_controller.dart';

final tokenStorageProvider =
    Provider<TokenStorage>((ref) => SecureTokenStorage());

/// Wajib di-override di `main()` dengan instance yang sudah dimuat.
final appPrefsProvider = Provider<AppPrefs>(
    (ref) => throw UnimplementedError('appPrefsProvider belum di-override'));

final dioProvider = Provider<Dio>((ref) => createApiClient(
      storage: ref.watch(tokenStorageProvider),
      onSessionExpired: () =>
          Future.microtask(() => ref.read(sessionProvider.notifier).expire()),
    ));

final socketServiceProvider = Provider<SocketService>((ref) {
  final s = SocketService();
  ref.onDispose(s.dispose);
  return s;
});

final authRepositoryProvider = Provider<AuthRepository>((ref) =>
    AuthRepository(
        dio: ref.watch(dioProvider), storage: ref.watch(tokenStorageProvider)));

final sessionProvider =
    NotifierProvider<SessionController, SessionState>(SessionController.new);

class _OnboardingNotifier extends Notifier<bool> {
  @override
  bool build() => ref.read(appPrefsProvider).onboardingDone;
  Future<void> complete() async {
    await ref.read(appPrefsProvider).setOnboardingDone();
    state = true;
  }
}

/// Apakah onboarding sudah dilihat (memengaruhi redirect router).
final onboardingDoneProvider =
    NotifierProvider<_OnboardingNotifier, bool>(_OnboardingNotifier.new);

class _ThemeNotifier extends Notifier<ThemeMode> {
  @override
  ThemeMode build() => ref.read(appPrefsProvider).themeMode;
  Future<void> set(ThemeMode m) async {
    await ref.read(appPrefsProvider).setThemeMode(m);
    state = m;
  }
}

final themeModeProvider =
    NotifierProvider<_ThemeNotifier, ThemeMode>(_ThemeNotifier.new);
