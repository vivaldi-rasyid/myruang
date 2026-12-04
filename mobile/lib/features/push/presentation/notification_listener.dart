import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers.dart';
import '../../../core/widgets/app_toast.dart';

/// Notifikasi in-app realtime (`notification:new`) ditampilkan sebagai toast
/// saat aplikasi terbuka (push FCM hanya relevan di latar belakang).
final inAppNotificationProvider =
    StreamProvider<Map<String, dynamic>>((ref) => ref.watch(socketServiceProvider).notifications);

class NotificationToaster extends ConsumerWidget {
  const NotificationToaster({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.listen<AsyncValue<Map<String, dynamic>>>(inAppNotificationProvider, (_, next) {
      final n = next.value;
      if (n == null) return;
      final title = '${n['title'] ?? ''}';
      final body = '${n['body'] ?? ''}';
      final text = [title, body].where((s) => s.isNotEmpty).join(': ');
      if (text.isNotEmpty) showAppToast(context, text);
    });
    return child;
  }
}
