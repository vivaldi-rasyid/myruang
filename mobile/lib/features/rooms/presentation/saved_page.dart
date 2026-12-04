import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/router/app_router.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/widgets/skeleton.dart';
import '../../../core/widgets/state_views.dart';
import 'room_providers.dart';
import 'room_tile.dart';

class SavedPage extends ConsumerWidget {
  const SavedPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final saved = ref.watch(savedRoomsProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Ruangan tersimpan')),
      body: saved.when(
        loading: () => ListView(padding: const EdgeInsets.all(AppSpace.s4), children: const [
          Skeleton.card(),
          SizedBox(height: AppSpace.s3),
          Skeleton.card(),
        ]),
        error: (e, _) =>
            ErrorState(error: e, onRetry: () => ref.invalidate(savedRoomsProvider)),
        data: (rooms) {


          final visible = rooms;
          if (visible.isEmpty) {
            return EmptyState(
              icon: LucideIcons.bookmark,
              title: 'Belum ada ruangan tersimpan',
              message: 'Simpan ruangan favorit agar mudah ditemukan lagi.',
              actionLabel: 'Cari ruangan',
              onAction: () => context.go(Routes.search),
            );
          }
          return RefreshIndicator(
            onRefresh: () async {
              ref.invalidate(savedRoomsProvider);
              try {
                await ref.read(savedRoomsProvider.future);
              } catch (_) {}
            },
            child: ListView.separated(
              padding: const EdgeInsets.all(AppSpace.s4),
              itemCount: visible.length,
              separatorBuilder: (_, _) => const SizedBox(height: AppSpace.s3),
              itemBuilder: (_, i) => RoomTile(visible[i]),
            ),
          );
        },
      ),
    );
  }
}
