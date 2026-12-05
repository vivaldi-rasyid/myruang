import 'package:flutter/foundation.dart' show kIsWeb;

/// Konfigurasi lingkungan, diisi saat build/run lewat `--dart-define`.
///
/// Contoh: `flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000`
/// (10.0.2.2 = localhost host dari emulator Android).
class Env {
  const Env._();

  static const String _apiBaseUrlDefine = String.fromEnvironment('API_BASE_URL');

  /// `--dart-define=API_BASE_URL` bila diisi. Bila kosong: di web = origin halaman
  /// (backend menyajikan web yang sama → tanpa CORS); di Android emulator = host.
  static String get apiBaseUrl => _apiBaseUrlDefine.isNotEmpty
      ? _apiBaseUrlDefine
      : (kIsWeb ? Uri.base.origin : 'http://10.0.2.2:3000');

  static const String apiPrefix = '/api/v1';

  /// Email admin/fasilitas untuk layar Customer service. Isi lewat
  /// `--dart-define=SUPPORT_EMAIL=...`; kosong = tombol Hubungi admin nonaktif.
  static const String supportEmail = String.fromEnvironment('SUPPORT_EMAIL');

  /// URL dasar untuk REST (`/api/v1`).
  static String get apiUrl => '$apiBaseUrl$apiPrefix';

  /// Mengubah path relatif dari API (mis. `/uploads/...`) menjadi URL penuh.
  static String resolveAsset(String path) =>
      path.startsWith('http') ? path : '$apiBaseUrl$path';

  static const Duration connectTimeout = Duration(seconds: 10);
  static const Duration receiveTimeout = Duration(seconds: 20);
}
