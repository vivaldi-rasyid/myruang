import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/widgets/app_bottom_nav.dart';
import '../../push/presentation/notification_listener.dart';
import '../../rooms/presentation/room_providers.dart';

/// Kerangka dengan BottomNav (Beranda / Cari / Kalender / Profil).
class MainShell extends ConsumerWidget {
  const MainShell({super.key, required this.shell});
  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Menjaga langganan status realtime tetap hidup selama sesi.
    ref.watch(liveStatusProvider);
    return NotificationToaster(
        child: Scaffold(
      body: shell,
      bottomNavigationBar: AppBottomNav(
        index: shell.currentIndex,
        onChanged: (i) =>
            shell.goBranch(i, initialLocation: i == shell.currentIndex),
      ),
    ));
  }
}
