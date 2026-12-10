import 'dart:io' show Platform;

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:package_info_plus/package_info_plus.dart';

import 'api.dart';
import 'json.dart';

/// Result of asking the server whether this build may still be used (`GET /api/app-config`).
class UpdateInfo {
  const UpdateInfo({required this.required, this.storeUrl});
  final bool required;
  final String? storeUrl;
}

/// Compares dotted versions numerically ("1.10.0" > "1.9.2"). Missing parts count as 0.
int compareVersions(String a, String b) {
  List<int> parts(String v) => v.split('+').first.split('.').map((p) => int.tryParse(p.replaceAll(RegExp(r'[^0-9]'), '')) ?? 0).toList();
  final x = parts(a), y = parts(b);
  for (var i = 0; i < (x.length > y.length ? x.length : y.length); i++) {
    final d = (i < x.length ? x[i] : 0) - (i < y.length ? y[i] : 0);
    if (d != 0) return d.sign;
  }
  return 0;
}

/// Fails open: if the server is unreachable or has no minimum configured, the app stays usable.
final updateGateProvider = FutureProvider<UpdateInfo>((ref) async {
  if (kIsWeb) return const UpdateInfo(required: false);
  try {
    final info = await PackageInfo.fromPlatform();
    final r = await ref.read(apiProvider).get('/api/app-config', query: {'platform': Platform.isIOS ? 'ios' : 'android'});
    final min = r['minVersion'] as String?;
    final required = min != null && min.isNotEmpty && compareVersions(info.version, min) < 0;
    return UpdateInfo(required: required, storeUrl: asStr(r['storeUrl']).isEmpty ? null : asStr(r['storeUrl']));
  } catch (_) {
    return const UpdateInfo(required: false);
  }
});
