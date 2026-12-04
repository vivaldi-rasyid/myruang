import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers.dart';
import '../../push/presentation/notification_listener.dart';
import '../data/notification_repository.dart';
import '../domain/app_notification.dart';

final notificationRepositoryProvider = Provider<NotificationRepository>(
    (ref) => NotificationRepository(ref.watch(dioProvider)));

/// Jumlah belum dibaca (badge). Dimuat ulang tiap ada `notification:new`.
final unreadCountProvider = FutureProvider<int>((ref) {
  final uid = ref.watch(sessionProvider.select((s) => s.user?.id));
  ref.watch(inAppNotificationProvider);
  if (uid == null) return 0;
  return ref.watch(notificationRepositoryProvider).unreadCount();
});

class NotificationsNotifier extends AsyncNotifier<NotificationPage> {
  @override
  Future<NotificationPage> build() {
    ref.watch(sessionProvider.select((s) => s.user?.id));
    ref.watch(inAppNotificationProvider);
    return ref.watch(notificationRepositoryProvider).list();
  }

  Future<void> markRead(AppNotification n) async {
    final cur = state.value;
    if (cur == null || !n.unread) return;
    state = AsyncData(NotificationPage(
      [for (final x in cur.items) x.id == n.id ? x.markRead() : x],
      cur.unreadCount > 0 ? cur.unreadCount - 1 : 0,
    ));
    try {
      await ref.read(notificationRepositoryProvider).markRead(n.id);
    } catch (_) {
      state = AsyncData(cur);
      rethrow;
    } finally {
      ref.invalidate(unreadCountProvider);
    }
  }

  Future<void> markAllRead() async {
    final cur = state.value;
    if (cur == null) return;
    state = AsyncData(NotificationPage([for (final x in cur.items) x.markRead()], 0));
    try {
      await ref.read(notificationRepositoryProvider).markAllRead();
    } catch (_) {
      state = AsyncData(cur);
      rethrow;
    } finally {
      ref.invalidate(unreadCountProvider);
    }
  }
}

final notificationsProvider =
    AsyncNotifierProvider<NotificationsNotifier, NotificationPage>(NotificationsNotifier.new);
