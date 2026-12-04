import 'dart:async';

import 'package:dio/dio.dart';

import '../storage/token_storage.dart';
import 'api_exception.dart';

/// Menempelkan access token dan menangani refresh token dengan rotasi (Unit 5A).
///
/// - 401 `TOKEN_EXPIRED` / `INVALID_TOKEN` → panggil `/auth/refresh` **satu kali**
///   untuk semua request yang gagal bersamaan (single-flight). Refresh token
///   dirotasi server; memakai token lama dua kali = `TOKEN_REUSED` dan seluruh
///   sesi dicabut, sehingga refresh paralel harus dihindari.
/// - Bila refresh gagal → token dihapus dan [onSessionExpired] dipanggil.
class AuthInterceptor extends QueuedInterceptor {
  AuthInterceptor({
    required this.dio,
    required this.refreshDio,
    required this.storage,
    this.onSessionExpired,
  });

  /// Dio utama (untuk mengulang request).
  final Dio dio;

  /// Dio tanpa interceptor ini (untuk memanggil /auth/refresh).
  final Dio refreshDio;
  final TokenStorage storage;
  final void Function()? onSessionExpired;

  static const _retriedKey = 'auth_retried';
  static const noAuthKey = 'no_auth';
  static const _refreshable = {'TOKEN_EXPIRED', 'INVALID_TOKEN', 'UNAUTHORIZED'};

  @override
  Future<void> onRequest(
      RequestOptions options, RequestInterceptorHandler handler) async {
    if (options.extra[noAuthKey] != true) {
      final pair = await storage.read();
      if (pair != null) {
        options.headers['Authorization'] = 'Bearer ${pair.accessToken}';
      }
    }
    handler.next(options);
  }

  @override
  Future<void> onError(DioException err, ErrorInterceptorHandler handler) async {
    final req = err.requestOptions;
    final apiErr = ApiException.from(err);
    final canRefresh = err.response?.statusCode == 401 &&
        req.extra[noAuthKey] != true &&
        req.extra[_retriedKey] != true &&
        _refreshable.contains(apiErr.code);

    if (!canRefresh) {
      return handler.next(err.copyWith(error: apiErr));
    }

    final current = await storage.read();
    if (current == null) {
      return handler.next(err.copyWith(error: apiErr));
    }

    // QueuedInterceptor memproses error satu per satu: request kedua melihat
    // token yang sudah diputar oleh yang pertama dan cukup mengulang.
    final sentAuth = req.headers['Authorization'];
    var pair = current;
    if (sentAuth == 'Bearer ${current.accessToken}') {
      try {
        final res = await refreshDio.post<Map<String, dynamic>>(
          '/auth/refresh',
          data: {'refreshToken': current.refreshToken},
          options: Options(extra: {noAuthKey: true}),
        );
        final data = res.data!;
        pair = TokenPair(
          accessToken: data['accessToken'] as String,
          refreshToken: data['refreshToken'] as String,
        );
        await storage.write(pair);
      } catch (_) {
        await storage.clear();
        onSessionExpired?.call();
        return handler.next(err.copyWith(error: apiErr));
      }
    }

    try {
      req.extra[_retriedKey] = true;
      req.headers['Authorization'] = 'Bearer ${pair.accessToken}';
      final retry = await dio.fetch<dynamic>(req);
      handler.resolve(retry);
    } on DioException catch (e) {
      handler.next(e.copyWith(error: ApiException.from(e)));
    }
  }
}
