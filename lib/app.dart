import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';

import 'core/app_gate.dart';
import 'core/auth.dart';
import 'core/push.dart';
import 'core/i18n.dart';
import 'core/theme.dart';
import 'features/account/bookings_screen.dart';
import 'features/account/favorites_screen.dart';
import 'features/account/notifications_screen.dart';
import 'features/account/profile_screen.dart';
import 'features/admin/admin_screen.dart';
import 'features/auth/auth_screens.dart';
import 'features/booking/booking_flow_screen.dart';
import 'features/business/business_screen.dart';
import 'features/dashboard/dashboard_screen.dart';
import 'features/explore/explore_screen.dart';
import 'features/home/home_screen.dart';
import 'features/providers.dart';

final prefsProvider = Provider<SharedPreferences>((_) => throw UnimplementedError('overridden in main'));

/// Only these locations require a session; everything else is browsable as a guest (like the web).
bool _needsAuth(String path) =>
    path.startsWith('/favorites') || path.startsWith('/notifications') || path.startsWith('/dashboard') || path.startsWith('/admin');

final routerProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier(0);
  ref.listen(authProvider, (_, _) => refresh.value++);
  ref.onDispose(refresh.dispose);
  return GoRouter(
    initialLocation: '/home',
    refreshListenable: refresh,
    redirect: (context, state) {
      final auth = ref.read(authProvider);
      if (auth.isLoading) return null;
      final user = auth.valueOrNull;
      final path = state.uri.path;
      if (user == null && _needsAuth(path)) return '/login?next=${Uri.encodeComponent(state.uri.toString())}';
      if (user != null && path.startsWith('/dashboard') && !user.canManage) return '/home';
      if (user != null && path.startsWith('/admin') && !user.isAdmin) return '/home';
      return null;
    },
    routes: [
      StatefulShellRoute.indexedStack(
        builder: (context, state, shell) => _MainShell(shell: shell),
        branches: [
          StatefulShellBranch(routes: [GoRoute(path: '/home', builder: (_, _) => const HomeScreen())]),
          StatefulShellBranch(routes: [
            GoRoute(path: '/explore', builder: (_, s) => ExploreScreen(initial: s.uri.queryParameters)),
          ]),
          StatefulShellBranch(routes: [GoRoute(path: '/bookings', builder: (_, _) => const BookingsScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen())]),
        ],
      ),
      GoRoute(path: '/b/:slug', builder: (_, s) => BusinessScreen(slug: s.pathParameters['slug']!)),
      GoRoute(path: '/b/:slug/book', builder: (_, s) => BookingFlowScreen(slug: s.pathParameters['slug']!, preselect: s.uri.queryParameters['service'])),
      GoRoute(path: '/login', builder: (_, s) => LoginScreen(next: s.uri.queryParameters['next'])),
      GoRoute(path: '/register', builder: (_, s) => RegisterScreen(owner: s.uri.queryParameters['owner'] == '1', next: s.uri.queryParameters['next'])),
      GoRoute(path: '/forgot', builder: (_, _) => const ForgotScreen()),
      GoRoute(path: '/favorites', builder: (_, _) => const FavoritesScreen()),
      GoRoute(path: '/notifications', builder: (_, _) => const NotificationsScreen()),
      GoRoute(path: '/dashboard', builder: (_, s) => DashboardScreen(businessId: s.uri.queryParameters['businessId'])),
      GoRoute(path: '/admin', builder: (_, _) => const AdminScreen()),
    ],
  );
});

/// Keeps push in step with the session: register the device after sign-in, route taps, refresh on arrival.
final pushSyncProvider = Provider<bool>((ref) {
  final push = ref.read(pushServiceProvider);
  push.onOpen = (route) => ref.read(routerProvider).go(route);
  push.onForeground = () {
    ref.invalidate(accountProvider);
  };
  ref.listen(userProvider.select((u) => u?.id), (prev, next) {
    if (next != null && next != prev) push.register();
  }, fireImmediately: true);
  return true;
});

class FadeApp extends ConsumerWidget {
  const FadeApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final locale = ref.watch(localeProvider);
    final t = ref.watch(tProvider);
    ref.watch(pushSyncProvider);
    return MaterialApp.router(
      title: t('brand'),
      debugShowCheckedModeBanner: false,
      routerConfig: ref.watch(routerProvider),
      locale: locale,
      supportedLocales: const [Locale('ar'), Locale('en')],
      localizationsDelegates: const [GlobalMaterialLocalizations.delegate, GlobalWidgetsLocalizations.delegate, GlobalCupertinoLocalizations.delegate],
      theme: buildTheme(Brightness.light),
      darkTheme: buildTheme(Brightness.dark),
      themeMode: ref.watch(themeModeProvider),
      builder: (context, child) => _AppShell(child: child ?? const SizedBox()),
    );
  }
}

/// Blocks outdated builds (server-controlled minimum version) and refreshes account data whenever the app returns to
/// the foreground — e.g. after paying in the browser, so the booking shows as confirmed.
class _AppShell extends ConsumerStatefulWidget {
  const _AppShell({required this.child});
  final Widget child;
  @override
  ConsumerState<_AppShell> createState() => _AppShellState();
}

class _AppShellState extends ConsumerState<_AppShell> with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && ref.read(userProvider) != null) ref.invalidate(accountProvider);
  }

  @override
  Widget build(BuildContext context) {
    final gate = ref.watch(updateGateProvider).valueOrNull;
    if (gate?.required != true) return widget.child;
    final t = ref.watch(tProvider);
    return Directionality(
      textDirection: t.isRtl ? TextDirection.rtl : TextDirection.ltr,
      child: Material(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(32),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              const Icon(Icons.system_update, size: 64),
              const SizedBox(height: 16),
              Text(t('app.updateRequired'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
              const SizedBox(height: 20),
              if (gate!.storeUrl != null) FilledButton(onPressed: () => launchUrl(Uri.parse(gate.storeUrl!), mode: LaunchMode.externalApplication), child: Text(t('app.update'))),
            ]),
          ),
        ),
      ),
    );
  }
}

class _MainShell extends ConsumerWidget {
  const _MainShell({required this.shell});
  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    return Scaffold(
      body: shell,
      bottomNavigationBar: NavigationBar(
        selectedIndex: shell.currentIndex,
        onDestinationSelected: (i) => shell.goBranch(i, initialLocation: i == shell.currentIndex),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.home_outlined), selectedIcon: const Icon(Icons.home_rounded), label: t('app.home')),
          NavigationDestination(icon: const Icon(Icons.search_rounded), label: t('app.explore')),
          NavigationDestination(icon: const Icon(Icons.event_note_outlined), selectedIcon: const Icon(Icons.event_note_rounded), label: t('app.bookings')),
          NavigationDestination(icon: const Icon(Icons.person_outline_rounded), selectedIcon: const Icon(Icons.person_rounded), label: t('app.profile')),
        ],
      ),
    );
  }
}
