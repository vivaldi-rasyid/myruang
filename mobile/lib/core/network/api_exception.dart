import 'package:dio/dio.dart';

/// Detail validasi per field (`error.details[]` dari backend).
class FieldError {
  const FieldError(this.path, this.message);
  final String path;
  final String message;
}

/// Error seragam dari API: `{ error: { code, message, details, requestId } }`.
/// Semua kegagalan jaringan/HTTP dipetakan ke tipe ini oleh [ApiException.from].
class ApiException implements Exception {
  const ApiException({
    required this.code,
    required this.message,
    this.statusCode,
    this.details = const [],
    this.requestId,
  });

  final String code;
  final String message;
  final int? statusCode;
  final List<FieldError> details;
  final String? requestId;

  static const networkCode = 'NETWORK_ERROR';
  static const timeoutCode = 'TIMEOUT';
  static const unknownCode = 'UNKNOWN';

  bool get isNetwork => code == networkCode || code == timeoutCode;
  bool get isUnauthorized => statusCode == 401;

  /// Pesan galat per field, mis. untuk form.
  String? fieldMessage(String path) {
    for (final d in details) {
      if (d.path == path) return d.message;
    }
    return null;
  }

  factory ApiException.from(Object error) {
    if (error is ApiException) return error;
    if (error is DioException) {
      if (error.error is ApiException) return error.error as ApiException;
      final res = error.response;
      final data = res?.data;
      if (data is Map && data['error'] is Map) {
        final e = data['error'] as Map;
        final details = <FieldError>[];
        if (e['details'] is List) {
          for (final d in e['details'] as List) {
            if (d is Map) {
              details.add(FieldError('${d['path'] ?? ''}', '${d['message'] ?? ''}'));
            }
          }
        }
        return ApiException(
          code: '${e['code'] ?? unknownCode}',
          message: '${e['message'] ?? 'Terjadi kesalahan.'}',
          statusCode: res?.statusCode,
          details: details,
          requestId: e['requestId'] as String?,
        );
      }
      switch (error.type) {
        case DioExceptionType.connectionTimeout:
        case DioExceptionType.sendTimeout:
        case DioExceptionType.receiveTimeout:
          return const ApiException(
              code: timeoutCode,
              message: 'Koneksi terlalu lama. Coba lagi.');
        case DioExceptionType.connectionError:
          return const ApiException(
              code: networkCode,
              message: 'Tidak dapat terhubung ke server. Periksa koneksi internet.');
        default:
          break;
      }
      return ApiException(
        code: unknownCode,
        message: 'Terjadi kesalahan. Coba lagi.',
        statusCode: res?.statusCode,
      );
    }
    return const ApiException(
        code: unknownCode, message: 'Terjadi kesalahan. Coba lagi.');
  }

  @override
  String toString() => 'ApiException($code, $statusCode): $message';
}
