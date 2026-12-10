import 'dart:async';
import 'dart:io' show Platform;

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'api.dart';

/// Firebase settings come from `--dart-define` (or `--dart-define-from-file=firebase.json`), copied from the
/// Firebase console (Project settings → Your apps). Without them push is disabled and the app works as before.
class PushConfig {
  static const apiKey = String.fromEnvironment('FIREBASE_API_KEY');
  static const projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');
  static const senderId = String.fromEnvironment('FIREBASE_SENDER_ID');
  static const androidAppId = String.fromEnvironment('FIREBASE_ANDROID_APP_ID');
  static const iosAppId = String.fromEnvironment('FIREBASE_IOS_APP_ID');
  static const iosBundleId = String.fromEnvironment('FIREBASE_IOS_BUNDLE_ID', defaultValue: 'com.fade.fadeApp');

  static bool get supported => !kIsWeb && (Platform.isAndroid || Platform.isIOS);
  static String get appId => !supported ? '' : (Platform.isIOS ? iosAppId : androidAppId);
  static bool get enabled => supported && apiKey.isNotEmpty && projectId.isNotEmpty && senderId.isNotEmpty && appId.isNotEmpty;

  static FirebaseOptions get options => FirebaseOptions(
        apiKey: apiKey,
        appId: appId,
        messagingSenderId: senderId,
        projectId: projectId,
        iosBundleId: Platform.isIOS ? iosBundleId : null,
      );
}

/// Must match `channel_id` sent by the server (src/server/providers/push).
const _channel = AndroidNotificationChannel('bookings', 'Bookings', description: 'Booking confirmations, changes and reminders', importance: Importance.high);

/// Screens a push may open. Anything else from the payload is ignored.
const _allowedRoutes = {'/bookings', '/dashboard', '/notifications'};

@pragma('vm:entry-point')
Future<void> firebaseBackgroundHandler(RemoteMessage message) async {
  // Notification messages are displayed by the OS in the background; nothing else to do.
  if (Firebase.apps.isEmpty) await Firebase.initializeApp(options: PushConfig.options);
}

/// Registers this install's FCM token with the server while signed in, shows pushes that arrive in the
/// foreground, and opens the right screen when a notification is tapped.
class PushService {
  PushService(this._ref);
  final Ref _ref;
  final _local = FlutterLocalNotificationsPlugin();
  bool _ready = false;
  String? _registered;
  StreamSubscription<String>? _refreshSub;

  /// Called with a route when a notification is tapped; wired to the router by the app.
  void Function(String route)? onOpen;

  /// Called when a push arrives while the app is open (to refresh visible data).
  VoidCallback? onForeground;

  Future<void> init() async {
    if (!PushConfig.enabled || _ready) return;
    try {
      await Firebase.initializeApp(options: PushConfig.options);
      FirebaseMessaging.onBackgroundMessage(firebaseBackgroundHandler);
      await _local.initialize(
        settings: const InitializationSettings(android: AndroidInitializationSettings('@mipmap/ic_launcher'), iOS: DarwinInitializationSettings(requestAlertPermission: false, requestBadgePermission: false, requestSoundPermission: false)),
        onDidReceiveNotificationResponse: (r) => _open(r.payload),
      );
      await _local.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()?.createNotificationChannel(_channel);
      // iOS shows foreground notifications itself with these options; Android needs a local notification.
      await FirebaseMessaging.instance.setForegroundNotificationPresentationOptions(alert: true, badge: true, sound: true);
      FirebaseMessaging.onMessage.listen(_onForegroundMessage);
      FirebaseMessaging.onMessageOpenedApp.listen((m) => _open(m.data['route'] as String?));
      final initial = await FirebaseMessaging.instance.getInitialMessage();
      _ready = true;
      if (initial != null) {
        // let the first frame and router settle before navigating
        Future.delayed(const Duration(milliseconds: 600), () => _open(initial.data['route'] as String?));
      }
    } catch (e) {
      debugPrint('push init failed: $e');
    }
  }

  void _onForegroundMessage(RemoteMessage m) {
    onForeground?.call();
    final n = m.notification;
    if (n == null || !Platform.isAndroid) return;
    _local.show(
      id: m.hashCode,
      title: n.title,
      body: n.body,
      notificationDetails: NotificationDetails(android: AndroidNotificationDetails(_channel.id, _channel.name, channelDescription: _channel.description, importance: Importance.high, priority: Priority.high)),
      payload: m.data['route'] as String?,
    );
  }

  void _open(String? route) {
    if (route != null && _allowedRoutes.contains(route)) onOpen?.call(route);
  }

  /// After sign-in: ask permission (Android 13+/iOS) and register the token with the server.
  Future<void> register() async {
    if (!_ready) return;
    try {
      final settings = await FirebaseMessaging.instance.requestPermission();
      if (settings.authorizationStatus == AuthorizationStatus.denied) return;
      // The classic FCM registration token is what the server's HTTP v1 `message.token` expects. firebase_messaging 17
      // deprecates it in favour of register()/onRegistered (Installation IDs); switch once the server targets FIDs.
      // ignore: deprecated_member_use
      final token = await FirebaseMessaging.instance.getToken();
      if (token != null) await _send(token);
      // ignore: deprecated_member_use
      _refreshSub ??= FirebaseMessaging.instance.onTokenRefresh.listen(_send);
    } catch (e) {
      debugPrint('push register failed: $e');
    }
  }

  Future<void> _send(String token) async {
    await _ref.read(apiProvider).post('/api/account/devices', {'token': token, 'platform': Platform.isIOS ? 'ios' : 'android'});
    _registered = token;
  }

  /// Before sign-out (the server also drops the token with the session; this is the explicit, immediate path).
  Future<void> unregister() async {
    await _refreshSub?.cancel();
    _refreshSub = null;
    final token = _registered;
    _registered = null;
    if (!_ready || token == null) return;
    try {
      await _ref.read(apiProvider).delete('/api/account/devices', body: {'token': token});
    } catch (_) {/* session teardown removes it anyway */}
  }
}

final pushServiceProvider = Provider<PushService>((ref) => PushService(ref));
