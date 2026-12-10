import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:timezone/data/latest.dart' as tzdata;

import 'app.dart';
import 'core/format.dart';
import 'core/i18n.dart';
import 'core/push.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  tzdata.initializeTimeZones();
  initCairo();
  await Future.wait([initializeDateFormatting('ar_EG'), initializeDateFormatting('en')]);
  final prefs = await SharedPreferences.getInstance();
  final catalogs = {'ar': await Translations.load('ar'), 'en': await Translations.load('en')};

  // Arabic is the default market language, like the web's defaultLocale.
  final savedLang = prefs.getString('lang') ?? (WidgetsBinding.instance.platformDispatcher.locale.languageCode == 'en' ? 'en' : 'ar');
  final savedTheme = ThemeMode.values.firstWhere((m) => m.name == prefs.getString('theme'), orElse: () => ThemeMode.system);

  final container = ProviderContainer(overrides: [
    translationsCatalogProvider.overrideWithValue(catalogs),
    prefsProvider.overrideWithValue(prefs),
    localeProvider.overrideWith((_) => Locale(savedLang)),
    themeModeProvider.overrideWith((_) => savedTheme),
  ]);
  // No-op unless Firebase is configured via --dart-define (see README).
  await container.read(pushServiceProvider).init();

  runApp(UncontrolledProviderScope(container: container, child: const FadeApp()));
}
