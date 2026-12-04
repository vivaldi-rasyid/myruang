import 'package:dio/dio.dart';

import '../../../core/network/api_client.dart';
import '../domain/app_notification.dart';

class NotificationRepository {
  NotificationRepository(this.dio);
  final Dio dio;

  Future<NotificationPage> list({int pageSize = 50}) => guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>('/notifications',
            queryParameters: {'pageSize': pageSize});
        final d = res.data!;
        return NotificationPage([
          for (final n in d['data'] as List) AppNotification.fromJson(n as Map<String, dynamic>)
        ], (d['unreadCount'] as num).toInt());
      });

  Future<int> unreadCount() => guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>('/notifications/unread-count');
        return (res.data!['unreadCount'] as num).toInt();
      });

  Future<void> markRead(String id) =>
      guardApi(() => dio.post<void>('/notifications/$id/read'));

  Future<void> markAllRead() =>
      guardApi(() => dio.post<void>('/notifications/read-all'));
}
