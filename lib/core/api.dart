import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'config.dart';
import 'json.dart';

/// Error from the JSON API. [code] is the server error code (VALIDATION, CONFLICT, …);
/// [detail] is the optional machine message (SLOT_UNAVAILABLE, INVALID_COUPON, …).
class ApiException implements Exception {
  ApiException(this.code, {this.detail, this.status});
  final String code;
  final String? detail;
  final int? status;
  bool get isNetwork => code == 'NETWORK';
  @override
  String toString() => 'ApiException($code, $detail)';
}

/// Holds the session token in memory; persisted by AuthController in secure storage.
class TokenHolder {
  String? token;
}

final tokenHolderProvider = Provider<TokenHolder>((_) => TokenHolder());

/// Called when the server says the session is gone (401) so the app can drop local auth state.
final onUnauthorizedProvider = StateProvider<void Function()?>((_) => null);

class Api {
  Api(this._dio);
  final Dio _dio;

  Future<Json> get(String path, {Map<String, dynamic>? query}) => _run(() => _dio.get(path, queryParameters: _clean(query)));
  Future<Json> post(String path, [Object? body, Map<String, dynamic>? query]) => _run(() => _dio.post(path, data: body ?? {}, queryParameters: _clean(query)));
  Future<Json> patch(String path, Object body, [Map<String, dynamic>? query]) => _run(() => _dio.patch(path, data: body, queryParameters: _clean(query)));
  Future<Json> put(String path, Object body, [Map<String, dynamic>? query]) => _run(() => _dio.put(path, data: body, queryParameters: _clean(query)));
  Future<Json> delete(String path, {Object? body, Map<String, dynamic>? query}) => _run(() => _dio.delete(path, data: body, queryParameters: _clean(query)));

  Future<Json> upload(String path, {required String filePath, required Map<String, String> fields, Map<String, dynamic>? query}) async {
    final form = FormData.fromMap({...fields, 'file': await MultipartFile.fromFile(filePath)});
    return _run(() => _dio.post(path, data: form, queryParameters: _clean(query)));
  }

  static Map<String, dynamic>? _clean(Map<String, dynamic>? q) {
    if (q == null) return null;
    return {for (final e in q.entries) if (e.value != null && e.value.toString().isNotEmpty) e.key: e.value};
  }

  Future<Json> _run(Future<Response<dynamic>> Function() call) async {
    try {
      final res = await call();
      final data = res.data;
      return data is Map ? Map<String, dynamic>.from(data) : <String, dynamic>{'data': data};
    } on DioException catch (e) {
      final data = e.response?.data;
      if (e.response == null) throw ApiException('NETWORK');
      if (data is Map) throw ApiException(asStr(data['error'], 'INTERNAL'), detail: data['message']?.toString(), status: e.response?.statusCode);
      throw ApiException('INTERNAL', status: e.response?.statusCode);
    }
  }
}

final apiProvider = Provider<Api>((ref) {
  final holder = ref.watch(tokenHolderProvider);
  final dio = Dio(BaseOptions(
    baseUrl: AppConfig.apiBaseUrl,
    connectTimeout: AppConfig.requestTimeout,
    receiveTimeout: AppConfig.requestTimeout,
    contentType: Headers.jsonContentType,
    responseType: ResponseType.json,
    headers: {'x-client': 'mobile', 'accept': 'application/json'},
  ));
  dio.interceptors.add(InterceptorsWrapper(
    onRequest: (o, h) {
      final token = holder.token;
      if (token != null) o.headers['authorization'] = 'Bearer $token';
      h.next(o);
    },
    onError: (e, h) {
      final path = e.requestOptions.path;
      if (e.response?.statusCode == 401 && holder.token != null && !path.startsWith('/api/auth/')) {
        ref.read(onUnauthorizedProvider)?.call();
      }
      h.next(e);
    },
  ));
  return Api(dio);
});
