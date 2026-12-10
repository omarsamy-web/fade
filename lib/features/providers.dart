import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/api.dart';
import '../core/auth.dart';
import '../core/json.dart';

/// Home sections: featured, topRated, areas, categories, offers, reviews.
final homeProvider = FutureProvider.autoDispose<Json>((ref) => ref.watch(apiProvider).get('/api/catalog/home'));

/// Governorates, cities, areas (with city), categories. Rarely changes: cached for the app's lifetime.
final metaProvider = FutureProvider<Json>((ref) => ref.watch(apiProvider).get('/api/catalog/meta'));

/// Public business profile (+ barbers with serviceIds, isFavorite, onlinePayment). Re-fetched when the user changes.
final businessProvider = FutureProvider.autoDispose.family<Json, String>((ref, slug) {
  ref.watch(userProvider.select((u) => u?.id));
  return ref.watch(apiProvider).get('/api/businesses/$slug');
});

/// Account data: user, profile, upcoming, history, favorites, notifications.
final accountProvider = FutureProvider.autoDispose<Json?>((ref) async {
  final user = ref.watch(userProvider);
  if (user == null) return null;
  return ref.watch(apiProvider).get('/api/account');
});

class Slot {
  Slot(this.startAt, this.barberIds);
  final DateTime startAt;
  final List<String> barberIds;
  String get iso => startAt.toIso8601String();
}

Future<List<Slot>> fetchSlots(Api api, {required String slug, required String date, required List<String> serviceIds, required String barberId}) async {
  final r = await api.get('/api/businesses/$slug/availability', query: {'date': date, 'serviceIds': serviceIds.join(','), 'barberId': barberId});
  return asList(r['slots']).map((s) => Slot(asDate(s['startAt'])!, (s['barberIds'] as List).map((e) => e.toString()).toList())).toList();
}
