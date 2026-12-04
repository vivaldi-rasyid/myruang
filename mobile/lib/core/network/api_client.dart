import 'package:dio/dio.dart';

import '../config/env.dart';
import '../storage/token_storage.dart';
import 'api_exception.dart';
import 'auth_interceptor.dart';

/// Membuat Dio terkonfigurasi: base URL dari [Env], bearer + refresh otomatis,
/// dan error seragam ([ApiException] pada `DioException.error`).
Dio createApiClient({
  required TokenStorage storage,
  void Function()? onSessionExpired,
  String? baseUrl,
  HttpClientAdapter? adapter,
}) {
  final options = BaseOptions(
    baseUrl: baseUrl ?? Env.apiUrl,
    connectTimeout: Env.connectTimeout,
    receiveTimeout: Env.receiveTimeout,
    headers: {'Accept': 'application/json'},
    contentType: Headers.jsonContentType,
  );
  final dio = Dio(options);
  final refreshDio = Dio(options.copyWith());
  if (adapter != null) {
    dio.httpClientAdapter = adapter;
    refreshDio.httpClientAdapter = adapter;
  }
  // Dio memasang `Content-Type: application/json` dari BaseOptions walau tanpa body;
  // Fastify menolaknya (400 "body kosong") → PUT/DELETE/POST tanpa body (simpan ruangan,
  // batalkan, check-out, hapus riwayat) gagal di backend nyata. Buang header bila tak ada body.
  dio.interceptors.add(InterceptorsWrapper(onRequest: (o, handler) {
    if (o.data == null) {
      o.headers.removeWhere((k, _) => k.toLowerCase() == 'content-type');
      o.contentType = null;
    }
    handler.next(o);
  }));
  dio.interceptors.add(AuthInterceptor(
    dio: dio,
    refreshDio: refreshDio,
    storage: storage,
    onSessionExpired: onSessionExpired,
  ));
  return dio;
}

/// Jalankan panggilan API dan petakan semua kegagalan ke [ApiException].
Future<T> guardApi<T>(Future<T> Function() call) async {
  try {
    return await call();
  } catch (e) {
    throw ApiException.from(e);
  }
}
