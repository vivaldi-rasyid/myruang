import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';

/// Abstraksi push (FCM). Pada lingkungan tanpa konfigurasi Firebase
/// (`google-services.json` / `GoogleService-Info.plist` belum dipasang),
/// [start] mengembalikan `null` dan push dinonaktifkan tanpa memengaruhi app.
abstract class PushService {
  /// Minta izin + ambil token FCM; `null` bila tak tersedia.
  Future<String?> start();

  /// Token baru (rotasi FCM).
  Stream<String> get onTokenRefresh;

  /// Platform untuk `PUT /me/devices`.
  String get platform;
}

class FcmPushService implements PushService {
  bool _ready = false;

  @override
  String get platform =>
      defaultTargetPlatform == TargetPlatform.iOS ? 'IOS' : 'ANDROID';

  @override
  Future<String?> start() async {
    try {
      if (!_ready) {
        await Firebase.initializeApp();
        _ready = true;
      }
      final m = FirebaseMessaging.instance;
      await m.requestPermission();
      // Token registrasi FCM (yang dipakai backend 5E). API baru register()/onRegistered
      // memberi Firebase Installation ID — belum dipakai sebelum backend mendukungnya.
      return await m.getToken(); // ignore: deprecated_member_use
    } catch (e) {
      debugPrint('Push dinonaktifkan (Firebase belum dikonfigurasi?): $e');
      return null;
    }
  }

  @override
  Stream<String> get onTokenRefresh {
    if (!_ready) return const Stream.empty();
    // ignore: deprecated_member_use
    return FirebaseMessaging.instance.onTokenRefresh;
  }
}
