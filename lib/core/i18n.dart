import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Translations come from the web project's catalogs (assets/i18n/{ar,en}.json, copied verbatim so both
/// clients share copy) plus mobile-only strings (assets/i18n/app_{ar,en}.json). Keys are dotted paths: t('book.s1').
class Translations {
  Translations(this.lang, this._data);
  final String lang;
  final Map<String, dynamic> _data;

  static Future<Translations> load(String lang) async {
    final base = jsonDecode(await rootBundle.loadString('assets/i18n/$lang.json')) as Map<String, dynamic>;
    final app = jsonDecode(await rootBundle.loadString('assets/i18n/app_$lang.json')) as Map<String, dynamic>;
    return Translations(lang, {...base, ...app});
  }

  Object? _lookup(String path) {
    Object? cur = _data;
    for (final part in path.split('.')) {
      if (cur is Map) {
        cur = cur[part];
      } else {
        return null;
      }
    }
    return cur;
  }

  String call(String path) {
    final v = _lookup(path);
    return v is String ? v : path;
  }

  List<String> list(String path) {
    final v = _lookup(path);
    return v is List ? v.map((e) => e.toString()).toList() : const [];
  }

  bool get isRtl => lang == 'ar';
}

/// Both catalogs are loaded once at startup (they are small) so switching language is instant.
final translationsCatalogProvider = Provider<Map<String, Translations>>((_) => throw UnimplementedError('overridden in main'));

final localeProvider = StateProvider<Locale>((_) => const Locale('ar'));
final themeModeProvider = StateProvider<ThemeMode>((_) => ThemeMode.system);

final tProvider = Provider<Translations>((ref) {
  final lang = ref.watch(localeProvider).languageCode;
  return ref.watch(translationsCatalogProvider)[lang]!;
});

extension TContext on BuildContext {
  /// Current language code ('ar' | 'en') from the widget tree's Localizations.
  String get lang => Localizations.localeOf(this).languageCode;
}
