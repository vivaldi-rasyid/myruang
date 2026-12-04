import 'package:dio/dio.dart';

import '../../../core/network/api_client.dart';
import '../../../core/utils/wib.dart';
import '../domain/reservation.dart';

class StatusActionResult {
  const StatusActionResult(this.status, this.effective);
  final String status; // AVAILABLE|RESERVED|OCCUPIED
  final bool effective;
}

class ReservationRepository {
  ReservationRepository(this.dio);
  final Dio dio;

  Future<Availability> availability(String roomId, DateTime wibDay) =>
      guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>('/rooms/$roomId/availability',
            queryParameters: {'date': Wib.ymd(wibDay)});
        return Availability.fromJson(res.data!);
      });

  Future<Reservation> create({
    required String roomId,
    required DateTime startsAtUtc,
    required int durationMinutes,
    String? purpose,
  }) =>
      guardApi(() async {
        final res = await dio.post<Map<String, dynamic>>('/reservations', data: {
          'roomId': roomId,
          'startsAt': startsAtUtc.toUtc().toIso8601String(),
          'durationMinutes': durationMinutes,
          if (purpose != null && purpose.trim().isNotEmpty) 'purpose': purpose.trim(),
        });
        return Reservation.fromJson(res.data!);
      });

  /// `GET /reservations/mine?tab=` (upcoming | active | history).
  Future<List<Reservation>> mine(String tab, {int pageSize = 50}) => guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>('/reservations/mine',
            queryParameters: {'tab': tab, 'pageSize': pageSize});
        return [
          for (final r in res.data!['data'] as List)
            Reservation.fromJson(r as Map<String, dynamic>)
        ];
      });

  Future<void> cancel(String id) =>
      guardApi(() => dio.post<void>('/reservations/$id/cancel'));

  Future<ActiveSession?> active() => guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>('/checkins/active');
        final a = res.data!['active'];
        if (a == null) return null;
        return ActiveSession(
            Reservation.fromJson((a as Map)['reservation'] as Map<String, dynamic>),
            (a['remainingSeconds'] as num).toInt());
      });

  /// Check-in via QR ([qrCode]) atau manual ([roomId]). Tanpa pemesanan → walk-in.
  Future<ActiveSession> checkIn({
    String? qrCode,
    String? roomId,
    String? reservationId,
    int? durationMinutes,
    String? purpose,
  }) =>
      guardApi(() async {
        final res = await dio.post<Map<String, dynamic>>('/checkins', data: {
          'qrCode': ?qrCode,
          'roomId': ?roomId,
          'reservationId': ?reservationId,
          'durationMinutes': ?durationMinutes,
          'purpose': ?purpose,
        });
        final d = res.data!;
        return ActiveSession(Reservation.fromJson(d['reservation'] as Map<String, dynamic>),
            (d['remainingSeconds'] as num).toInt());
      });

  Future<int> checkOut(String reservationId) => guardApi(() async {
        final res = await dio.post<Map<String, dynamic>>('/checkins/$reservationId/checkout');
        return (res.data!['earlyBySeconds'] as num?)?.toInt() ?? 0;
      });

  /// `enter` = Saya Masuk, `leave` = Saya Keluar, `confirm` = Confirm Occupied.
  Future<StatusActionResult> statusAction(String roomId, String action) =>
      guardApi(() async {
        final res = await dio.post<Map<String, dynamic>>('/rooms/$roomId/status',
            data: {'action': action});
        final d = res.data!;
        return StatusActionResult(
            '${(d['status'] as Map)['status']}', d['effective'] == true);
      });

  Future<void> registerDevice(String token, String platform) => guardApi(() =>
      dio.put<void>('/me/devices', data: {'token': token, 'platform': platform}));

  Future<void> unregisterDevice(String token) => guardApi(
      () => dio.delete<void>('/me/devices/${Uri.encodeComponent(token)}'));
}
