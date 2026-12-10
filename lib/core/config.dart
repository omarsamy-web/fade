/// Build-time configuration. Pass with `--dart-define=API_BASE_URL=https://fade.example.com`.
/// Default targets a local `npm run dev` from the Android emulator (10.0.2.2 = host machine).
class AppConfig {
  static const apiBaseUrl = String.fromEnvironment('API_BASE_URL', defaultValue: 'http://10.0.2.2:3000');
  static const requestTimeout = Duration(seconds: 20);

  /// Uploaded images come back as `/uploads/...` (local disk storage) or absolute S3 URLs.
  static String? resolveUrl(String? url) {
    if (url == null || url.isEmpty) return null;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return '${apiBaseUrl.replaceAll(RegExp(r'/$'), '')}${url.startsWith('/') ? '' : '/'}$url';
  }
}
