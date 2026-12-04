import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myruang/core/network/api_client.dart';
import 'package:myruang/core/network/api_exception.dart';
import 'package:myruang/core/storage/token_storage.dart';

/// Adapter tiruan: skrip respons per (method path) + log permintaan.
class FakeAdapter implements HttpClientAdapter {
  FakeAdapter(this.handler);
  final ResponseBody Function(RequestOptions o) handler;
  final log = <RequestOptions>[];

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async {
    log.add(o);
    return handler(o);
  }

  @override
  void close({bool force = false}) {}
}

ResponseBody json(int code, Object body) => ResponseBody.fromString(
    jsonEncode(body), code,
    headers: {Headers.contentTypeHeader: ['application/json']});

Map<String, dynamic> err(String code, [String msg = 'x']) =>
    {'error': {'code': code, 'message': msg, 'requestId': 'r1'}};

void main() {
  late MemoryTokenStorage storage;
  setUp(() {
    storage = MemoryTokenStorage();
  });

  test('permintaan tanpa body tidak membawa Content-Type (Fastify menolak JSON kosong; bug 8.1)', () async {
    final a = FakeAdapter((_) => json(200, {'ok': true}));
    final dio = createApiClient(storage: storage, adapter: a, baseUrl: 'http://t');
    await dio.put<void>('/me/saved-rooms/1', options: Options(extra: {'no_auth': true}));
    await dio.post<void>('/x', data: {'a': 1}, options: Options(extra: {'no_auth': true}));
    String? ct(RequestOptions o) => o.headers.entries
        .where((e) => e.key.toLowerCase() == 'content-type')
        .map((e) => '${e.value}')
        .firstOrNull;
    expect(ct(a.log[0]), isNull);
    expect(ct(a.log[1]), contains('application/json'));
  });

  test('error seragam dipetakan ke ApiException (+detail field)', () async {
    final a = FakeAdapter((_) => json(400, {
          'error': {
            'code': 'VALIDATION_ERROR',
            'message': 'Data tidak valid.',
            'details': [{'path': 'email', 'message': 'Wajib diisi'}],
            'requestId': 'abc'
          }
        }));
    final dio = createApiClient(storage: storage, adapter: a, baseUrl: 'http://t');
    try {
      await guardApi(() => dio.post('/x', data: {}));
      fail('harus melempar');
    } on ApiException catch (e) {
      expect(e.code, 'VALIDATION_ERROR');
      expect(e.statusCode, 400);
      expect(e.fieldMessage('email'), 'Wajib diisi');
      expect(e.requestId, 'abc');
    }
  });

  test('401 TOKEN_EXPIRED → refresh sekali, token diputar, request diulang', () async {
    await storage.write(const TokenPair(accessToken: 'old', refreshToken: 'r0'));
    final a = FakeAdapter((o) {
      if (o.path == '/auth/refresh') {
        return json(200, {'accessToken': 'new', 'refreshToken': 'r1'});
      }
      return o.headers['Authorization'] == 'Bearer new'
          ? json(200, {'ok': true})
          : json(401, err('TOKEN_EXPIRED'));
    });
    final dio = createApiClient(storage: storage, adapter: a, baseUrl: 'http://t');
    final res = await dio.get<Map>('/me');
    expect(res.data!['ok'], true);
    expect((await storage.read())!.refreshToken, 'r1');
    expect(a.log.where((o) => o.path == '/auth/refresh').length, 1);
  });

  test('request paralel yang kedaluwarsa → hanya SATU refresh (cegah TOKEN_REUSED)', () async {
    await storage.write(const TokenPair(accessToken: 'old', refreshToken: 'r0'));
    final a = FakeAdapter((o) {
      if (o.path == '/auth/refresh') {
        return json(200, {'accessToken': 'new', 'refreshToken': 'r1'});
      }
      return o.headers['Authorization'] == 'Bearer new'
          ? json(200, {'ok': o.path})
          : json(401, err('TOKEN_EXPIRED'));
    });
    final dio = createApiClient(storage: storage, adapter: a, baseUrl: 'http://t');
    final rs = await Future.wait([dio.get<Map>('/a'), dio.get<Map>('/b'), dio.get<Map>('/c')]);
    expect(rs.map((r) => r.data!['ok']), ['/a', '/b', '/c']);
    expect(a.log.where((o) => o.path == '/auth/refresh').length, 1);
  });

  test('refresh gagal → token dihapus + onSessionExpired', () async {
    await storage.write(const TokenPair(accessToken: 'old', refreshToken: 'r0'));
    var expired = false;
    final a = FakeAdapter((o) => o.path == '/auth/refresh'
        ? json(401, err('TOKEN_REUSED'))
        : json(401, err('TOKEN_EXPIRED')));
    final dio = createApiClient(
        storage: storage, adapter: a, baseUrl: 'http://t', onSessionExpired: () => expired = true);
    await expectLater(guardApi(() => dio.get('/me')), throwsA(isA<ApiException>()));
    expect(expired, true);
    expect(await storage.read(), isNull);
  });

  test('401 INVALID_CREDENTIALS pada login tidak memicu refresh', () async {
    await storage.write(const TokenPair(accessToken: 'old', refreshToken: 'r0'));
    final a = FakeAdapter((_) => json(401, err('INVALID_CREDENTIALS', 'Email atau kata sandi salah.')));
    final dio = createApiClient(storage: storage, adapter: a, baseUrl: 'http://t');
    try {
      await guardApi(() => dio.post('/auth/login', data: {}));
      fail('harus melempar');
    } on ApiException catch (e) {
      expect(e.code, 'INVALID_CREDENTIALS');
    }
    expect(a.log.length, 1);
  });
}
