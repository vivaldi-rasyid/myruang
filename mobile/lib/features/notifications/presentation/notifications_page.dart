import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/router/app_router.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/utils/wib.dart';
import '../../../core/widgets/app_toast.dart';
import '../../../core/widgets/skeleton.dart';
import '../../../core/widgets/state_views.dart';
import '../domain/app_notification.dart';
import 'notification_providers.dart';
import '../../../core/utils/app_clock.dart';

/// "5 mnt lalu", "2 jam lalu", "Kemarin, 16:20", "8 Des, 09:05".
String notificationTime(DateTime createdUtc, DateTime nowUtc) {
  final diff = nowUtc.difference(createdUtc);
  final sameDay = Wib.wibDate(createdUtc) == Wib.wibDate(nowUtc);
  if (diff.inMinutes < 1) return 'Baru saja';
  if (sameDay && diff.inMinutes < 60) return '${diff.inMinutes} mnt lalu';
  if (sameDay) return '${diff.inHours} jam lalu';
  final yesterday = Wib.wibDate(nowUtc).subtract(const Duration(days: 1));
  if (Wib.wibDate(createdUtc) == yesterday) return 'Kemarin, ${Wib.hhmm(createdUtc)}';
  return '${Wib.dayMonth(Wib.wibDate(createdUtc))}, ${Wib.hhmm(createdUtc)}';
}

String _group(DateTime createdUtc, DateTime nowUtc) {
  final d = Wib.wibDate(createdUtc);
  final today = Wib.wibDate(nowUtc);
  if (d == today) return 'Hari ini';
  if (d == today.subtract(const Duration(days: 1))) return 'Kemarin';
  return 'Sebelumnya';
}

(IconData, Color Function(AppColors)) _icon(String type) => switch (type) {
      'BOOKING_REMINDER' => (LucideIcons.clock, (c) => c.brandPrimary),
      'CHECKOUT_REMINDER' => (LucideIcons.clock, (c) => c.reserved),
      'AUTO_CHECKOUT' => (LucideIcons.logOut, (c) => c.reserved),
      'REPORT_VALIDATED' => (LucideIcons.circleCheck, (c) => c.available),
      'REPORT_REJECTED' => (LucideIcons.circleX, (c) => c.occupied),
      'SAVED_ROOM_AVAILABLE' => (LucideIcons.mapPin, (c) => c.brandPrimary),
      _ => (LucideIcons.bell, (c) => c.textSecondary),
    };

class NotificationsPage extends ConsumerWidget {
  const NotificationsPage({super.key});

  Future<void> _open(BuildContext context, WidgetRef ref, AppNotification n) async {
    try {
      await ref.read(notificationsProvider.notifier).markRead(n);
    } catch (e) {
      if (context.mounted) {
        showAppToast(context, ApiException.from(e).message, type: ToastType.error);
      }
    }
    if (!context.mounted) return;
    final roomId = n.data?['roomId'];
    final reservationId = n.data?['reservationId'];
    if (roomId is String && roomId.isNotEmpty) {
      context.push(Routes.roomDetail(roomId));
    } else if (reservationId is String && reservationId.isNotEmpty) {
      context.push(Routes.bookings);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final async = ref.watch(notificationsProvider);
    final now = AppClock.now().toUtc();

    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifikasi'),
        actions: [
          if ((async.value?.unreadCount ?? 0) > 0)
            TextButton(
              onPressed: () async {
                try {
                  await ref.read(notificationsProvider.notifier).markAllRead();
                } catch (e) {
                  if (context.mounted) {
                    showAppToast(context, ApiException.from(e).message, type: ToastType.error);
                  }
                }
              },
              child: Text('Tandai dibaca', style: AppText.label.copyWith(color: c.brandPrimary)),
            ),
        ],
      ),
      body: async.when(
        loading: () => ListView(padding: const EdgeInsets.all(AppSpace.s4), children: const [
          Skeleton.row(),
          SizedBox(height: AppSpace.s3),
          Skeleton.row(),
          SizedBox(height: AppSpace.s3),
          Skeleton.row(),
        ]),
        error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(notificationsProvider)),
        data: (page) {
          if (page.items.isEmpty) {
            return const EmptyState(
              icon: LucideIcons.bellOff,
              title: 'Belum ada notifikasi',
              message: 'Pengingat booking dan pembaruan laporan akan muncul di sini.',
            );
          }
          final children = <Widget>[];
          String? last;
          for (final n in page.items) {
            final g = _group(n.createdAt, now);
            if (g != last) {
              children.add(Padding(
                padding: const EdgeInsets.only(top: AppSpace.s2, bottom: AppSpace.s2),
                child: Semantics(
                    header: true,
                    child: Text(g, style: AppText.label.copyWith(color: c.textSecondary))),
              ));
              last = g;
            }
            final (icon, colorOf) = _icon(n.type);
            children.add(Padding(
              padding: const EdgeInsets.only(bottom: AppSpace.s3),
              child: Semantics(
                button: true,
                label: '${n.unread ? 'Belum dibaca. ' : ''}${n.title}. ${n.body}. ${notificationTime(n.createdAt, now)}',
                excludeSemantics: true,
                child: Material(
                  color: n.unread ? c.brandSubtle : c.bgDefault,
                  shape: RoundedRectangleBorder(
                      borderRadius: AppRadius.rLg,
                      side: BorderSide(color: n.unread ? c.brandSubtle : c.borderDefault)),
                  child: InkWell(
                    borderRadius: AppRadius.rLg,
                    onTap: () => _open(context, ref, n),
                    child: Padding(
                      padding: const EdgeInsets.all(AppSpace.s4),
                      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Container(
                          width: 40,
                          height: 40,
                          decoration: BoxDecoration(color: c.bgDefault, shape: BoxShape.circle),
                          child: Icon(icon, size: 20, color: colorOf(c)),
                        ),
                        const SizedBox(width: AppSpace.s3),
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(n.title,
                                style: AppText.label.copyWith(
                                    color: c.textPrimary,
                                    fontWeight: n.unread ? FontWeight.w700 : FontWeight.w600)),
                            const SizedBox(height: AppSpace.s1),
                            Text(n.body, style: AppText.bodyMedium.copyWith(color: c.textSecondary)),
                            const SizedBox(height: AppSpace.s1),
                            Text(notificationTime(n.createdAt, now),
                                style: AppText.caption.copyWith(color: c.textMuted)),
                          ]),
                        ),
                        if (n.unread)
                          Container(
                            margin: const EdgeInsets.only(top: AppSpace.s1, left: AppSpace.s2),
                            width: 8,
                            height: 8,
                            decoration: BoxDecoration(color: c.brandPrimary, shape: BoxShape.circle),
                          ),
                      ]),
                    ),
                  ),
                ),
              ),
            ));
          }
          return RefreshIndicator(
            onRefresh: () async {
              ref.invalidate(notificationsProvider);
              try {
                await ref.read(notificationsProvider.future);
              } catch (_) {}
            },
            child: ListView(padding: const EdgeInsets.all(AppSpace.s4), children: children),
          );
        },
      ),
    );
  }
}
