import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Pasangan token hasil login/refresh.
class TokenPair {
  const TokenPair({required this.accessToken, required this.refreshToken});
  final String accessToken;
  final String refreshToken;
}

/// Penyimpanan token. Abstraksi agar mudah ditiru di tes.
abstract class TokenStorage {
  Future<TokenPair?> read();
  Future<void> write(TokenPair pair);
  Future<void> clear();
}

/// Implementasi aman (Keystore Android / Keychain iOS).
class SecureTokenStorage implements TokenStorage {
  SecureTokenStorage([FlutterSecureStorage? storage])
      : _s = storage ?? const FlutterSecureStorage();
  final FlutterSecureStorage _s;

  static const _kAccess = 'access_token';
  static const _kRefresh = 'refresh_token';

  @override
  Future<TokenPair?> read() async {
    final a = await _s.read(key: _kAccess);
    final r = await _s.read(key: _kRefresh);
    if (a == null || r == null) return null;
    return TokenPair(accessToken: a, refreshToken: r);
  }

  @override
  Future<void> write(TokenPair pair) async {
    await _s.write(key: _kAccess, value: pair.accessToken);
    await _s.write(key: _kRefresh, value: pair.refreshToken);
  }

  @override
  Future<void> clear() async {
    await _s.delete(key: _kAccess);
    await _s.delete(key: _kRefresh);
  }
}

/// Penyimpanan di memori (tes / fallback).
class MemoryTokenStorage implements TokenStorage {
  TokenPair? _pair;
  @override
  Future<TokenPair?> read() async => _pair;
  @override
  Future<void> write(TokenPair pair) async => _pair = pair;
  @override
  Future<void> clear() async => _pair = null;
}
