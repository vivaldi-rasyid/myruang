import '../../../core/utils/app_clock.dart';
class AppNotification {
  const AppNotification({
    required this.id,
    required this.type,
    required this.title,
    required this.body,
    required this.createdAt,
    this.readAt,
    this.data,
  });

  final String id, type, title, body;
  final DateTime createdAt; // UTC
  final DateTime? readAt;
  final Map<String, dynamic>? data;

  bool get unread => readAt == null;

  AppNotification markRead() => AppNotification(
      id: id, type: type, title: title, body: body, createdAt: createdAt,
      readAt: readAt ?? AppClock.now().toUtc(), data: data);

  factory AppNotification.fromJson(Map<String, dynamic> j) => AppNotification(
        id: '${j['id']}',
        type: '${j['type']}',
        title: '${j['title']}',
        body: '${j['body']}',
        createdAt: DateTime.parse('${j['createdAt']}'),
        readAt: j['readAt'] == null ? null : DateTime.parse('${j['readAt']}'),
        data: j['data'] is Map ? Map<String, dynamic>.from(j['data'] as Map) : null,
      );
}

class NotificationPage {
  const NotificationPage(this.items, this.unreadCount);
  final List<AppNotification> items;
  final int unreadCount;
}
