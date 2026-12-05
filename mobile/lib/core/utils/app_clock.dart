import 'package:dio/dio.dart';

/// Jam aplikasi. Sama dengan jam perangkat, kecuali server memakai tanggal demo (`DEMO_NOW`):
/// saat start, selisih jam server–perangkat dihitung dari `GET /time` dan dipakai di semua tempat
/// yang butuh "sekarang". Gagal menghubungi server = tetap jam perangkat.
class AppClock {
  const AppClock._();

  static Duration _offset = Duration.zero;

  static DateTime now() => DateTime.now().add(_offset);

  /// Selaraskan dengan jam server. Aman dipanggil berulang; tidak pernah melempar.
  static Future<void> sync(String apiBaseUrl) async {
    try {
      final dio = Dio(BaseOptions(
        connectTimeout: const Duration(seconds: 3),
        receiveTimeout: const Duration(seconds: 3),
      ));
      final before = DateTime.now();
      final r = await dio.get<Map<String, dynamic>>('$apiBaseUrl/time');
      final after = DateTime.now();
      final server = DateTime.parse(r.data!['now'] as String);
      // Perkiraan jam perangkat saat server menjawab = titik tengah permintaan.
      final mid = before.add(after.difference(before) ~/ 2);
      _offset = server.difference(mid);
    } catch (_) {
      _offset = Duration.zero;
    }
  }

  /// Hanya untuk tes.
  static void setOffsetForTest(Duration d) => _offset = d;
}
