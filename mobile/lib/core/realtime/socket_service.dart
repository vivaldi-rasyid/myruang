import 'dart:async';

import 'package:socket_io_client/socket_io_client.dart' as io;

import '../config/env.dart';

/// Event `room:status` dari server (Unit 5C).
class RoomStatusEvent {
  const RoomStatusEvent({required this.roomId, required this.status, required this.raw});
  final String roomId;
  final String status; // AVAILABLE | RESERVED | OCCUPIED
  final Map<String, dynamic> raw;
}

/// Pembungkus Socket.IO. Auth lewat `auth: {token}` di handshake.
class SocketService {
  SocketService({String? url}) : _url = url ?? Env.apiBaseUrl;
  final String _url;
  io.Socket? _socket;
  final _status = StreamController<RoomStatusEvent>.broadcast();
  final _notifications = StreamController<Map<String, dynamic>>.broadcast();
  final _connected = StreamController<bool>.broadcast();
  final _subscribed = <String>{};
  bool _watchAll = false;

  Stream<RoomStatusEvent> get roomStatus => _status.stream;
  Stream<Map<String, dynamic>> get notifications => _notifications.stream;
  Stream<bool> get connection => _connected.stream;
  bool get isConnected => _socket?.connected ?? false;

  void connect(String accessToken) {
    disconnect();
    final s = io.io(
      _url,
      io.OptionBuilder()
          .setTransports(['websocket'])
          .setAuth({'token': accessToken})
          .enableReconnection()
          .disableAutoConnect()
          .build(),
    );
    s.onConnect((_) {
      _connected.add(true);
      // Berlangganan ulang setelah (re)connect.
      if (_watchAll) s.emit('rooms:watch-all');
      if (_subscribed.isNotEmpty) s.emit('rooms:subscribe', _subscribed.toList());
    });
    s.onDisconnect((_) => _connected.add(false));
    s.on('room:status', (data) {
      if (data is Map) {
        final m = Map<String, dynamic>.from(data);
        final st = m['status'];
        _status.add(RoomStatusEvent(
          roomId: '${m['roomId']}',
          status: st is Map ? '${st['status']}' : '$st',
          raw: m,
        ));
      }
    });
    s.on('notification:new', (data) {
      if (data is Map) _notifications.add(Map<String, dynamic>.from(data));
    });
    _socket = s..connect();
  }

  void subscribe(List<String> roomIds) {
    _subscribed.addAll(roomIds);
    _socket?.emit('rooms:subscribe', roomIds);
  }

  void unsubscribe(List<String> roomIds) {
    _subscribed.removeAll(roomIds);
    _socket?.emit('rooms:unsubscribe', roomIds);
  }

  void watchAll() {
    _watchAll = true;
    _socket?.emit('rooms:watch-all');
  }

  void disconnect() {
    _socket?.dispose();
    _socket = null;
    _subscribed.clear();
    _watchAll = false;
  }

  void dispose() {
    disconnect();
    _status.close();
    _notifications.close();
    _connected.close();
  }
}
