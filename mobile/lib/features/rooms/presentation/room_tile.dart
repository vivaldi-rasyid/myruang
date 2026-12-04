import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/router/app_router.dart';
import '../../../core/widgets/app_toast.dart';
import '../../../core/widgets/room_card.dart';
import '../domain/room.dart';
import 'facility_icon.dart';
import 'room_providers.dart';

/// RoomCard terhubung data: status realtime, simpan/hapus simpan, buka detail.
class RoomTile extends ConsumerWidget {
  const RoomTile(this.room, {super.key});
  final Room room;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final live = ref.watch(liveStatusProvider);
    final saved = ref.watch(savedOverridesProvider);
    return RoomCard(
      name: room.displayName,
      location: room.location,
      capacity: room.capacity,
      status: effectiveStatus(room, live),
      facilityIcons: [for (final f in room.facilities) facilityIcon(f)],
      imageUrl: room.thumbnail,
      isSaved: isRoomSaved(room, saved),
      onToggleSave: () async {
        try {
          await ref.read(savedOverridesProvider.notifier).toggle(room);
        } catch (e) {
          if (context.mounted) {
            showAppToast(context, ApiException.from(e).message,
                type: ToastType.error);
          }
        }
      },
      onTap: () => context.push(Routes.roomDetail(room.id)),
    );
  }
}
