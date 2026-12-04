import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers.dart';
import '../../rooms/domain/room.dart';
import '../../rooms/presentation/room_providers.dart';
import '../data/reservation_repository.dart';
import '../domain/reservation.dart';

final reservationRepositoryProvider = Provider<ReservationRepository>(
    (ref) => ReservationRepository(ref.watch(dioProvider)));

class RoomDetail {
  const RoomDetail(this.room, this.extras);
  final Room room;
  final RoomDetailExtras extras;
}

final roomDetailProvider =
    FutureProvider.autoDispose.family<RoomDetail, String>((ref, id) async {
  final (room, extras) = await ref.watch(roomRepositoryProvider).detail(id);
  return RoomDetail(room, extras);
});

typedef AvailabilityKey = ({String roomId, DateTime day});

final availabilityProvider =
    FutureProvider.autoDispose.family<Availability, AvailabilityKey>((ref, k) =>
        ref.watch(reservationRepositoryProvider).availability(k.roomId, k.day));

/// Sesi check-in aktif milik pengguna (null = tidak ada).
class ActiveSessionNotifier extends AsyncNotifier<ActiveSession?> {
  @override
  Future<ActiveSession?> build() {
    final uid = ref.watch(sessionProvider.select((s) => s.user?.id));
    if (uid == null) return Future.value(null);
    return ref.watch(reservationRepositoryProvider).active();
  }

  void set(ActiveSession s) => state = AsyncData(s);
  void clear() => state = const AsyncData(null);

  /// Muat ulang dari server (mis. setelah auto-checkout).
  Future<void> reload() async {
    try {
      state = AsyncData(await ref.read(reservationRepositoryProvider).active());
    } catch (_) {}
  }
}

final activeSessionProvider =
    AsyncNotifierProvider<ActiveSessionNotifier, ActiveSession?>(
        ActiveSessionNotifier.new);
