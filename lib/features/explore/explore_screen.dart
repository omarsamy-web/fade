import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';

import '../../core/api.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../widgets/common.dart';
import '../providers.dart';

/// Search with the same query parameters as the web's /explore (q, city, area, category, minPrice, maxPrice, minRating, sort, available, lat, lng, page).
class ExploreScreen extends ConsumerStatefulWidget {
  const ExploreScreen({super.key, this.initial = const {}});
  final Map<String, String> initial;
  @override
  ConsumerState<ExploreScreen> createState() => _ExploreScreenState();
}

class _ExploreScreenState extends ConsumerState<ExploreScreen> {
  late Map<String, String> _f;
  final _q = TextEditingController();
  final _scroll = ScrollController();
  final _items = <Json>[];
  int _total = 0, _page = 0;
  bool _loading = false, _done = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _f = {...widget.initial}..remove('near');
    _q.text = _f['q'] ?? '';
    _scroll.addListener(() {
      if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 400) _load();
    });
    if (widget.initial['near'] == '1') {
      WidgetsBinding.instance.addPostFrameCallback((_) => _locate());
    } else {
      _reload();
    }
  }

  @override
  void didUpdateWidget(ExploreScreen old) {
    super.didUpdateWidget(old);
    if (old.initial.toString() != widget.initial.toString()) {
      _f = {...widget.initial}..remove('near');
      _q.text = _f['q'] ?? '';
      widget.initial['near'] == '1' ? _locate() : _reload();
    }
  }

  @override
  void dispose() {
    _q.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _reload() {
    _items.clear();
    _page = 0;
    _done = false;
    _error = null;
    _load();
  }

  Future<void> _load() async {
    if (_loading || _done) return;
    setState(() => _loading = true);
    try {
      final r = await ref.read(apiProvider).get('/api/businesses', query: {..._f, 'page': _page + 1});
      final list = asList(r['items']);
      setState(() {
        _page++;
        _total = asInt(r['total']);
        _items.addAll(list);
        _done = _items.length >= _total || list.isEmpty;
      });
    } catch (e) {
      setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _locate() async {
    final t = ref.read(tProvider);
    try {
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
      if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) throw Exception('denied');
      final pos = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.medium, timeLimit: Duration(seconds: 15)));
      setState(() {
        _f['lat'] = pos.latitude.toStringAsFixed(5);
        _f['lng'] = pos.longitude.toStringAsFixed(5);
        _f['sort'] = 'distance';
      });
    } catch (_) {
      if (mounted) showSnack(context, t('explore.locationDenied'), error: true);
    }
    _reload();
  }

  Future<void> _openFilters() async {
    final meta = await ref.read(metaProvider.future).catchError((_) => <String, dynamic>{});
    if (!mounted) return;
    final r = await showModalBottomSheet<Map<String, String>>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => _FilterSheet(initial: _f, meta: meta),
    );
    if (r != null) {
      setState(() => _f = {...r, if (_q.text.trim().isNotEmpty) 'q': _q.text.trim()});
      _reload();
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    final activeFilters = _f.keys.where((k) => !['q', 'lat', 'lng', 'page'].contains(k)).length;
    return Scaffold(
      appBar: AppBar(
        title: Text(t('explore.title')),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(64),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 0, 12, 10),
            child: Row(children: [
              Expanded(
                child: TextField(
                  controller: _q,
                  textInputAction: TextInputAction.search,
                  decoration: InputDecoration(hintText: t('home.searchPlaceholder'), prefixIcon: const Icon(Icons.search), isDense: true),
                  onSubmitted: (v) {
                    setState(() => v.trim().isEmpty ? _f.remove('q') : _f['q'] = v.trim());
                    _reload();
                  },
                ),
              ),
              const SizedBox(width: 6),
              IconButton.filledTonal(tooltip: t('explore.useLocation'), onPressed: _locate, icon: const Icon(Icons.my_location)),
              Badge(
                isLabelVisible: activeFilters > 0,
                label: Text('$activeFilters'),
                child: IconButton.filledTonal(tooltip: t('app.filters'), onPressed: _openFilters, icon: const Icon(Icons.tune)),
              ),
            ]),
          ),
        ),
      ),
      body: RefreshIndicator(
        onRefresh: () async => _reload(),
        child: _error != null && _items.isEmpty
            ? ListView(children: [AsyncView<void>(value: AsyncError(_error!, StackTrace.empty), builder: (_) => const SizedBox(), onRetry: _reload)])
            : ListView.builder(
                controller: _scroll,
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(16),
                itemCount: _items.length + 2,
                itemBuilder: (_, i) {
                  if (i == 0) {
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Text(_page == 0 ? '' : '$_total ${t('explore.results')}', style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant)),
                    );
                  }
                  if (i == _items.length + 1) {
                    if (_loading) return const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()));
                    if (_items.isEmpty && _page > 0) return Padding(padding: const EdgeInsets.all(32), child: Text(t('explore.empty'), textAlign: TextAlign.center));
                    if (_error != null) return TextButton(onPressed: _load, child: Text(t('common.retry')));
                    return const SizedBox(height: 24);
                  }
                  return Padding(padding: const EdgeInsets.only(bottom: 14), child: BusinessCard(b: _items[i - 1]));
                },
              ),
      ),
    );
  }
}

class _FilterSheet extends ConsumerStatefulWidget {
  const _FilterSheet({required this.initial, required this.meta});
  final Map<String, String> initial;
  final Json meta;
  @override
  ConsumerState<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends ConsumerState<_FilterSheet> {
  late final Map<String, String> _f = {...widget.initial}..remove('q');
  late final _min = TextEditingController(text: _f['minPrice'] ?? '');
  late final _max = TextEditingController(text: _f['maxPrice'] ?? '');

  @override
  void dispose() {
    _min.dispose();
    _max.dispose();
    super.dispose();
  }

  void _set(String k, String? v) => setState(() => v == null || v.isEmpty ? _f.remove(k) : _f[k] = v);

  Widget _drop(String label, String key, List<(String, String)> opts, String anyLabel) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: DropdownButtonFormField<String>(
          initialValue: opts.any((o) => o.$1 == _f[key]) ? _f[key] : null,
          isExpanded: true,
          decoration: InputDecoration(labelText: label),
          items: [DropdownMenuItem(value: null, child: Text(anyLabel)), for (final o in opts) DropdownMenuItem(value: o.$1, child: Text(o.$2, overflow: TextOverflow.ellipsis))],
          onChanged: (v) => _set(key, v),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final cities = asList(widget.meta['cities']);
    final areas = asList(widget.meta['areas']).where((a) => _f['city'] == null || asStr(asMap(a['city'])['slug']) == _f['city']).toList();
    final cats = asList(widget.meta['categories']);
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: ListView(shrinkWrap: true, padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), children: [
        Text(t('app.filters'), style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
        const SizedBox(height: 16),
        _drop(t('explore.allCities'), 'city', [for (final c in cities) (asStr(c['slug']), loc(c, 'name', lang))], t('explore.allCities')),
        _drop(t('home.city'), 'area', [for (final a in areas) (asStr(a['slug']), '${loc(a, 'name', lang)} — ${loc(a['city'], 'name', lang)}')], t('home.allAreas')),
        _drop(t('home.servicePlaceholder'), 'category', [for (final c in cats) (asStr(c['slug']), loc(c, 'name', lang))], t('explore.allServices')),
        Row(children: [
          Expanded(child: TextField(controller: _min, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: t('explore.minPrice')), onChanged: (v) => _set('minPrice', v.trim()))),
          const SizedBox(width: 8),
          Expanded(child: TextField(controller: _max, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: t('explore.maxPrice')), onChanged: (v) => _set('maxPrice', v.trim()))),
        ]),
        const SizedBox(height: 12),
        _drop(t('explore.anyRating'), 'minRating', [for (final r in ['4.5', '4', '3']) (r, '★ $r+ ${t('explore.ratingUp')}')], t('explore.anyRating')),
        _drop(t('explore.sort'), 'sort', [
          ('rating', t('explore.rating')),
          ('price_asc', t('explore.priceAsc')),
          ('price_desc', t('explore.priceDesc')),
          if (_f['lat'] != null) ('distance', t('explore.distance')),
        ], t('explore.popularity')),
        _drop(t('explore.availability'), 'available', [('today', t('explore.availToday')), ('week', t('explore.availWeek'))], t('explore.availability')),
        Row(children: [
          Expanded(child: OutlinedButton(onPressed: () => Navigator.pop(context, <String, String>{}), child: Text(t('explore.reset')))),
          const SizedBox(width: 8),
          Expanded(child: FilledButton(onPressed: () => Navigator.pop(context, _f), child: Text(t('explore.apply')))),
        ]),
      ]),
    );
  }
}
