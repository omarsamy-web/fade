import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/json.dart';

/// Dashboard calls are scoped to the owner's business; admins pass ?businessId= (same as the web).
Map<String, dynamic> dashQuery(String? businessId) => {'businessId': ?businessId};

final dashOverviewProvider = FutureProvider.autoDispose.family<Json, String?>((ref, id) => ref.watch(apiProvider).get('/api/dashboard/overview', query: dashQuery(id)));
final dashServicesProvider = FutureProvider.autoDispose.family<Json, String?>((ref, id) => ref.watch(apiProvider).get('/api/dashboard/services', query: dashQuery(id)));
final dashTeamProvider = FutureProvider.autoDispose.family<Json, String?>((ref, id) => ref.watch(apiProvider).get('/api/dashboard/barbers', query: dashQuery(id)));
final dashBusinessProvider = FutureProvider.autoDispose.family<Json, String?>((ref, id) => ref.watch(apiProvider).get('/api/dashboard/business', query: dashQuery(id)));
final dashAnalyticsProvider = FutureProvider.autoDispose.family<Json, String?>((ref, id) => ref.watch(apiProvider).get('/api/dashboard/analytics', query: {...dashQuery(id), 'days': 30}));
