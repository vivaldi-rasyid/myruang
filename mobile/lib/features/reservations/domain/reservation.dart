import '../../../core/utils/app_clock.dart';
enum ReservationStatus { confirmed, checkedIn, completed, cancelled, noShow }

ReservationStatus _status(String? s) => switch (s) {
      'CHECKED_IN' => ReservationStatus.checkedIn,
      'COMPLETED' => ReservationStatus.completed,
      'CANCELLED' => ReservationStatus.cancelled,
      'NO_SHOW' => ReservationStatus.noShow,
      _ => ReservationStatus.confirmed,
    };

class Reservation {
  const Reservation({
    required this.id,
    required this.code,
    required this.isWalkIn,
    required this.status,
    required this.roomId,
    required this.roomName,
    required this.buildingName,
    required this.floor,
    required this.startsAt,
    required this.endsAt,
    required this.checkInOpensAt,
    this.purpose,
    this.checkedInAt,
    this.autoCheckedOut = false,
  });

  final String id, code, roomId, roomName, buildingName;
  final bool isWalkIn, autoCheckedOut;
  final ReservationStatus status;
  final int floor;
  final DateTime startsAt, endsAt, checkInOpensAt; // UTC
  final String? purpose;
  final DateTime? checkedInAt;

  String get location => '$buildingName · Lantai $floor';
  int get durationMinutes => endsAt.difference(startsAt).inMinutes;

  factory Reservation.fromJson(Map<String, dynamic> j) {
    final room = j['room'] as Map<String, dynamic>;
    final name = room['name'] as String?;
    return Reservation(
      id: j['id'] as String,
      code: '${j['code']}',
      isWalkIn: j['kind'] == 'WALK_IN',
      status: _status(j['status'] as String?),
      roomId: room['id'] as String,
      roomName: (name != null && name.isNotEmpty) ? name : '${room['number']}',
      buildingName: (room['building'] as Map)['name'] as String,
      floor: (room['floor'] as num).toInt(),
      startsAt: DateTime.parse('${j['startsAt']}'),
      endsAt: DateTime.parse('${j['endsAt']}'),
      checkInOpensAt: DateTime.parse('${j['checkInOpensAt']}'),
      purpose: j['purpose'] as String?,
      checkedInAt: j['checkedInAt'] == null ? null : DateTime.parse('${j['checkedInAt']}'),
      autoCheckedOut: j['autoCheckedOut'] == true,
    );
  }
}

/// Sesi check-in aktif. [deadline] dihitung dari `remainingSeconds` server
/// pada saat diterima (menghindari selisih jam perangkat).
class ActiveSession {
  ActiveSession(this.reservation, int remainingSeconds, {DateTime? now})
      : deadline = (now ?? AppClock.now()).add(Duration(seconds: remainingSeconds)),
        totalSeconds = reservation.endsAt
            .difference(reservation.checkedInAt ?? reservation.startsAt)
            .inSeconds;

  final Reservation reservation;
  final DateTime deadline;

  /// Durasi sesi total (untuk cincin hitung mundur).
  final int totalSeconds;

  int remaining([DateTime? now]) {
    final r = deadline.difference(now ?? AppClock.now()).inSeconds;
    return r < 0 ? 0 : r;
  }
}

class BusySlot {
  const BusySlot(this.startsAt, this.endsAt, this.source);
  final DateTime startsAt, endsAt; // UTC
  final String source;

  factory BusySlot.fromJson(Map<String, dynamic> j) => BusySlot(
      DateTime.parse('${j['startsAt']}'), DateTime.parse('${j['endsAt']}'), '${j['source']}');
}

class Availability {
  const Availability(this.busy, this.maxDurationMinutes, this.checkInOpensMinutesBefore);
  final List<BusySlot> busy;
  final int maxDurationMinutes, checkInOpensMinutesBefore;

  factory Availability.fromJson(Map<String, dynamic> j) => Availability(
        [for (final b in j['busy'] as List) BusySlot.fromJson(b as Map<String, dynamic>)],
        (j['maxDurationMinutes'] as num).toInt(),
        (j['checkInOpensMinutesBefore'] as num).toInt(),
      );

  /// Apakah [start, end) bertabrakan dengan slot sibuk.
  bool overlaps(DateTime start, DateTime end) =>
      busy.any((b) => b.startsAt.isBefore(end) && b.endsAt.isAfter(start));

  /// Batas durasi (menit) maksimum dari [start] sebelum menabrak slot berikutnya.
  int maxMinutesFrom(DateTime start) {
    var limit = maxDurationMinutes;
    for (final b in busy) {
      if (b.endsAt.isAfter(start) && b.startsAt.isAfter(start)) {
        final gap = b.startsAt.difference(start).inMinutes;
        if (gap < limit) limit = gap;
      }
    }
    return limit;
  }
}

/// Detail ruangan (`GET /rooms/:id`).
class RoomDetailExtras {
  const RoomDetailExtras({this.description, this.images = const [], this.schedule = const [], this.address});
  final String? description, address;
  final List<String> images; // path relatif
  final List<BusySlot> schedule;
}
