import 'package:dio/dio.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/auth_interceptor.dart';
import '../../../core/storage/token_storage.dart';
import '../domain/user.dart';

/// Akses API auth (Unit 5A).
class AuthRepository {
  AuthRepository({required this.dio, required this.storage});
  final Dio dio;
  final TokenStorage storage;

  Future<AppUser> login(String email, String password) => guardApi(() async {
        final res = await dio.post<Map<String, dynamic>>(
          '/auth/login',
          data: {'email': email.trim(), 'password': password},
          options: Options(extra: {AuthInterceptor.noAuthKey: true}),
        );
        final d = res.data!;
        await storage.write(TokenPair(
          accessToken: d['accessToken'] as String,
          refreshToken: d['refreshToken'] as String,
        ));
        return AppUser.fromJson(d['user'] as Map<String, dynamic>);
      });

  Future<AppUser> me() => guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>('/auth/me');
        return AppUser.fromJson(res.data!);
      });

  /// Ganti sandi: server mencabut sesi lain dan menerbitkan token baru.
  Future<void> changePassword(String current, String next) =>
      guardApi(() async {
        final res = await dio.post<Map<String, dynamic>>(
          '/auth/change-password',
          data: {'currentPassword': current, 'newPassword': next},
        );
        final d = res.data!;
        await storage.write(TokenPair(
          accessToken: d['accessToken'] as String,
          refreshToken: d['refreshToken'] as String,
        ));
      });

  /// `DELETE /me/search-history` (Unit 5B).
  Future<void> clearSearchHistory() =>
      guardApi(() => dio.delete<void>('/me/search-history'));

  /// Cabut sesi di server (best-effort) lalu hapus token lokal.
  Future<void> logout() async {
    final pair = await storage.read();
    if (pair != null) {
      try {
        await dio.post<void>(
          '/auth/logout',
          data: {'refreshToken': pair.refreshToken},
          options: Options(extra: {AuthInterceptor.noAuthKey: true}),
        );
      } catch (_) {
        // Tetap keluar secara lokal walau server tak terjangkau.
      }
    }
    await storage.clear();
  }
}
