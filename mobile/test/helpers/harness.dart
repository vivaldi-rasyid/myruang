import 'dart:ui' show Size;
import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:myruang/app.dart';
import 'package:myruang/core/network/api_client.dart';
import 'package:myruang/core/providers.dart';
import 'package:myruang/core/realtime/socket_service.dart';
import 'package:myruang/core/storage/app_prefs.dart';
import 'package:myruang/core/storage/token_storage.dart';
import 'package:myruang/features/push/data/push_service.dart';
import 'package:myruang/features/push/presentation/push_registrar.dart';
import 'package:shared_preferences/shared_preferences.dart';

class FakeAdapter implements HttpClientAdapter {
  FakeAdapter(this.handler);
  final ResponseBody Function(RequestOptions o) handler;
  final log = <RequestOptions>[];

  @override
  Future<ResponseBody> fetch(
      RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async {
    log.add(o);
    return handler(o);
  }

  @override
  void close({bool force = false}) {}
}

ResponseBody jsonRes(int code, Object body) => ResponseBody.fromString(
    jsonEncode(body), code,
    headers: {Headers.contentTypeHeader: ['application/json']});

Map<String, dynamic> apiErr(String code, [String msg = 'x']) =>
    {'error': {'code': code, 'message': msg, 'requestId': 'r1'}};

Map<String, dynamic> userJson({bool mustChange = false}) => {
      'id': 'u1',
      'name': 'Salman Baihaqi',
      'email': 'salman@student.telkomuniversity.ac.id',
      'nimNip': '1301223456',
      'role': 'STUDENT',
      'isActive': true,
      'mustChangePassword': mustChange,
    };

/// Socket tiruan: tidak membuka koneksi.
class FakeSocket extends SocketService {
  final _notif = StreamController<Map<String, dynamic>>.broadcast();
  @override
  Stream<Map<String, dynamic>> get notifications => _notif.stream;
  void emitNotification(Map<String, dynamic> n) => _notif.add(n);
  final _ctl = StreamController<RoomStatusEvent>.broadcast();
  @override
  Stream<RoomStatusEvent> get roomStatus => _ctl.stream;
  @override
  void watchAll() {}
  void emitStatus(String roomId, String status) =>
      _ctl.add(RoomStatusEvent(roomId: roomId, status: status, raw: const {}));

  bool connected = false;
  @override
  void connect(String accessToken) => connected = true;
  @override
  void disconnect() => connected = false;
}

/// Push tiruan: tanpa Firebase.
class FakePush implements PushService {
  FakePush([this.token = 'fcm-token-1234567890abcdef']);
  final String? token;
  @override
  Future<String?> start() async => token;
  @override
  Stream<String> get onTokenRefresh => const Stream.empty();
  @override
  String get platform => 'ANDROID';
}

class Harness {
  Harness(this.adapter, this.storage, this.socket);
  final FakeAdapter adapter;
  final MemoryTokenStorage storage;
  final FakeSocket socket;
}

/// Pasang aplikasi dengan semua dependensi tiruan.
Future<Harness> pumpApp(
  WidgetTester tester,
  ResponseBody Function(RequestOptions o) handler, {
  bool onboardingDone = true,
  TokenPair? tokens,
  List<Override> overrides = const [],
  PushService? push,
}) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  SharedPreferences.setMockInitialValues(
      {if (onboardingDone) 'onboarding_done': true});
  final prefs = AppPrefs(await SharedPreferences.getInstance());
  final storage = MemoryTokenStorage();
  if (tokens != null) await storage.write(tokens);
  final adapter = FakeAdapter(handler);
  final socket = FakeSocket();
  final dio = createApiClient(
      storage: storage, adapter: adapter, baseUrl: 'http://t');

  await tester.pumpWidget(ProviderScope(
    overrides: [
      appPrefsProvider.overrideWithValue(prefs),
      tokenStorageProvider.overrideWithValue(storage),
      dioProvider.overrideWithValue(dio),
      socketServiceProvider.overrideWithValue(socket),
      pushServiceProvider.overrideWithValue(push ?? FakePush()),
      ...overrides,
    ],
    child: Consumer(builder: (context, ref, _) {
      return const MyRuangApp();
    }),
  ));
  final container =
      ProviderScope.containerOf(tester.element(find.byType(MyRuangApp)));
  await tester.runAsync(() => container.read(sessionProvider.notifier).restore());
  await tester.pumpAndSettle();
  return Harness(adapter, storage, socket);
}
