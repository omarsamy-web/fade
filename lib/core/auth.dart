import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'api.dart';
import 'json.dart';
import 'push.dart';

/// Signed-in user as returned by /api/auth/me: id, name, email, phone, role, status, locale.
class SessionUser {
  SessionUser(this.raw);
  final Json raw;
  String get id => asStr(raw['id']);
  String get name => asStr(raw['name']);
  String? get email => raw['email'] as String?;
  String? get phone => raw['phone'] as String?;
  String get role => asStr(raw['role'], 'CUSTOMER');
  String get locale => asStr(raw['locale'], 'ar');
  bool get isOwner => role == 'OWNER';
  bool get isAdmin => role == 'ADMIN';
  bool get canManage => isOwner || isAdmin;
}

const _tokenKey = 'fade_session_token';

class AuthController extends AsyncNotifier<SessionUser?> {
  final _storage = const FlutterSecureStorage();

  Api get _api => ref.read(apiProvider);
  TokenHolder get _holder => ref.read(tokenHolderProvider);

  @override
  Future<SessionUser?> build() async {
    ref.read(onUnauthorizedProvider.notifier).state = _expire;
    _holder.token = await _storage.read(key: _tokenKey);
    if (_holder.token == null) return null;
    try {
      final r = await _api.get('/api/auth/me');
      final u = r['user'];
      if (u == null) {
        await _clear();
        return null;
      }
      return SessionUser(asMap(u));
    } on ApiException catch (e) {
      if (e.isNetwork) rethrow; // keep the token; the user can retry when online
      await _clear();
      return null;
    }
  }

  Future<void> _clear() async {
    _holder.token = null;
    await _storage.delete(key: _tokenKey);
  }

  void _expire() {
    _clear();
    state = const AsyncData(null);
  }

  Future<void> _adopt(Json r) async {
    final token = r['token'] as String?;
    if (token == null) throw ApiException('INTERNAL', detail: 'Server did not return a session token (is the mobile API deployed?)');
    _holder.token = token;
    await _storage.write(key: _tokenKey, value: token);
    await refresh();
  }

  Future<void> refresh() async {
    final r = await _api.get('/api/auth/me');
    state = AsyncData(r['user'] == null ? null : SessionUser(asMap(r['user'])));
  }

  Future<void> login(String email, String password) async => _adopt(await _api.post('/api/auth/login', {'email': email.trim(), 'password': password}));

  Future<void> register({required String name, required String email, required String password, String? phone, bool owner = false}) async =>
      _adopt(await _api.post('/api/auth/register', {
        'name': name.trim(),
        'email': email.trim(),
        'password': password,
        if (phone != null && phone.trim().isNotEmpty) 'phone': phone.trim(),
        'role': owner ? 'OWNER' : 'CUSTOMER',
      }));

  Future<void> requestOtp(String phone) async => _api.post('/api/auth/otp/request', {'phone': phone.trim()});

  Future<void> verifyOtp(String phone, String code, String? name) async => _adopt(await _api.post('/api/auth/otp/verify', {
        'phone': phone.trim(),
        'code': code.trim(),
        if (name != null && name.trim().isNotEmpty) 'name': name.trim(),
      }));

  Future<void> forgotPassword(String email) async => _api.post('/api/auth/password/forgot', {'email': email.trim()});

  /// Permanently deletes the account on the server, then drops the local session.
  Future<void> deleteAccount({String? password}) async {
    await _api.post('/api/account/delete', password != null ? {'password': password} : {'confirm': true});
    await ref.read(pushServiceProvider).unregister();
    await _clear();
    state = const AsyncData(null);
  }

  Future<void> logout() async {
    await ref.read(pushServiceProvider).unregister();
    try {
      await _api.post('/api/auth/logout');
    } catch (_) {/* best effort: drop the local session anyway */}
    await _clear();
    state = const AsyncData(null);
  }
}

final authProvider = AsyncNotifierProvider<AuthController, SessionUser?>(AuthController.new);

/// Convenience: current user or null (while loading/error → null).
final userProvider = Provider<SessionUser?>((ref) => ref.watch(authProvider).valueOrNull);
