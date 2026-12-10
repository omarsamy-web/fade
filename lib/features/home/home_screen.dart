import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../providers.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});
  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  final _q = TextEditingController();
  String? _area, _category;

  @override
  void dispose() {
    _q.dispose();
    super.dispose();
  }

  void _search() {
    final p = {'q': _q.text.trim(), 'area': _area ?? '', 'category': _category ?? ''}..removeWhere((_, v) => v.isEmpty);
    context.go(Uri(path: '/explore', queryParameters: p.isEmpty ? null : p).toString());
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final home = ref.watch(homeProvider);
    return Scaffold(
      body: RefreshIndicator(
        onRefresh: () => ref.refresh(homeProvider.future),
        child: CustomScrollView(slivers: [
          SliverAppBar(
            pinned: true,
            title: Text(t('brand'), style: const TextStyle(color: FadeColors.accent, fontWeight: FontWeight.w900, fontSize: 24)),
            actions: [IconButton(tooltip: t('app.notifications'), icon: const Icon(Icons.notifications_none_rounded), onPressed: () => context.push('/notifications'))],
          ),
          SliverToBoxAdapter(child: _hero(t, home.valueOrNull)),
          ...home.when(
            loading: () => [const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.all(40), child: Center(child: CircularProgressIndicator())))],
            error: (e, _) => [SliverToBoxAdapter(child: AsyncView(value: home, builder: (_) => const SizedBox(), onRetry: () => ref.invalidate(homeProvider)))],
            data: (d) => _sections(t, lang, d),
          ),
          const SliverToBoxAdapter(child: SizedBox(height: 24)),
        ]),
      ),
    );
  }

  Widget _hero(Translations t, Json? d) {
    final lang = t.lang;
    final areas = asList(d?['areas']);
    final cats = asList(d?['categories']);
    return Container(
      color: FadeColors.charcoal,
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(t('hero.title'), style: const TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w800, height: 1.25)),
        const SizedBox(height: 8),
        Text(t('hero.subtitle'), style: const TextStyle(color: Colors.white70)),
        const SizedBox(height: 16),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(10),
            child: Column(children: [
              TextField(controller: _q, decoration: InputDecoration(hintText: t('home.searchPlaceholder'), prefixIcon: const Icon(Icons.search)), textInputAction: TextInputAction.search, onSubmitted: (_) => _search()),
              const SizedBox(height: 8),
              Row(children: [
                Expanded(
                  child: DropdownButtonFormField<String>(
                    initialValue: _area,
                    isExpanded: true,
                    decoration: InputDecoration(labelText: t('home.city')),
                    items: [
                      DropdownMenuItem(value: null, child: Text(t('home.allAreas'))),
                      for (final a in areas) DropdownMenuItem(value: asStr(a['slug']), child: Text('${loc(a, 'name', lang)} — ${loc(a['city'], 'name', lang)}', overflow: TextOverflow.ellipsis)),
                    ],
                    onChanged: (v) => setState(() => _area = v),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: DropdownButtonFormField<String>(
                    initialValue: _category,
                    isExpanded: true,
                    decoration: InputDecoration(labelText: t('home.servicePlaceholder')),
                    items: [
                      DropdownMenuItem(value: null, child: Text(t('explore.allServices'))),
                      for (final c in cats) DropdownMenuItem(value: asStr(c['slug']), child: Text(loc(c, 'name', lang), overflow: TextOverflow.ellipsis)),
                    ],
                    onChanged: (v) => setState(() => _category = v),
                  ),
                ),
              ]),
              const SizedBox(height: 8),
              SizedBox(width: double.infinity, child: FilledButton.icon(onPressed: _search, icon: const Icon(Icons.search), label: Text(t('hero.search')))),
            ]),
          ),
        ),
      ]),
    );
  }

  Widget _hList(List<Json> items) => SizedBox(
        height: 262,
        child: ListView.separated(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          scrollDirection: Axis.horizontal,
          itemCount: items.length,
          separatorBuilder: (_, _) => const SizedBox(width: 12),
          itemBuilder: (_, i) => BusinessCard(b: items[i], width: 260),
        ),
      );

  List<Widget> _sections(Translations t, String lang, Json d) {
    final featured = asList(d['featured']);
    final top = asList(d['topRated']);
    final cats = asList(d['categories']);
    final offers = asList(d['offers']);
    final reviews = asList(d['reviews']);
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;
    Widget pad(Widget w) => Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: w);
    return [
      SliverToBoxAdapter(child: SectionTitle(t('home.featured'))),
      SliverToBoxAdapter(child: featured.isEmpty ? pad(EmptyText(t('common.empty'))) : _hList(featured)),
      SliverToBoxAdapter(child: SectionTitle(t('home.topRated'))),
      SliverToBoxAdapter(child: top.isEmpty ? pad(EmptyText(t('home.noReviews'))) : _hList(top)),
      SliverToBoxAdapter(child: SectionTitle(t('home.popularServices'))),
      SliverToBoxAdapter(
        child: pad(Wrap(spacing: 8, runSpacing: 8, children: [
          for (final c in cats) ActionChip(label: Text(loc(c, 'name', lang)), onPressed: () => context.go('/explore?category=${c['slug']}')),
        ])),
      ),
      SliverToBoxAdapter(
        child: SectionTitle(t('home.nearby'), trailing: TextButton(onPressed: () => context.go('/explore?near=1'), child: Text(t('home.viewAll')))),
      ),
      SliverToBoxAdapter(child: SectionTitle(t('home.offers'))),
      SliverToBoxAdapter(
        child: offers.isEmpty
            ? pad(EmptyText(t('home.noOffers')))
            : SizedBox(
                height: 112,
                child: ListView.separated(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  scrollDirection: Axis.horizontal,
                  itemCount: offers.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 12),
                  itemBuilder: (_, i) {
                    final s = offers[i];
                    return SizedBox(
                      width: 220,
                      child: Card(
                        child: InkWell(
                          onTap: () => context.push('/b/${asMap(s['business'])['slug']}'),
                          child: Padding(
                            padding: const EdgeInsets.all(12),
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(loc(s, 'name', lang), style: const TextStyle(fontWeight: FontWeight.w700), maxLines: 1, overflow: TextOverflow.ellipsis),
                              Text(loc(s['business'], 'name', lang), style: TextStyle(color: muted, fontSize: 13), maxLines: 1),
                              const Spacer(),
                              Row(children: [
                                Text(formatEGP(asNum(s['price']) ?? 0, lang), style: TextStyle(color: muted, decoration: TextDecoration.lineThrough)),
                                const SizedBox(width: 8),
                                Text(formatEGP(asNum(s['discountPrice']) ?? 0, lang), style: const TextStyle(color: FadeColors.accent, fontWeight: FontWeight.w800)),
                              ]),
                            ]),
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ),
      ),
      SliverToBoxAdapter(child: SectionTitle(t('home.how'))),
      SliverToBoxAdapter(
        child: pad(Column(children: [
          for (final (i, k) in [('1', 'how1'), ('2', 'how2'), ('3', 'how3')].indexed)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Card(
                child: ListTile(
                  leading: Text('${i + 1}', style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w900, color: FadeColors.accent)),
                  title: Text(t('home.${k.$2}'), style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text(t('home.${k.$2}d')),
                ),
              ),
            ),
        ])),
      ),
      SliverToBoxAdapter(child: SectionTitle(t('home.reviews'))),
      SliverToBoxAdapter(
        child: reviews.isEmpty
            ? pad(EmptyText(t('home.noReviews')))
            : pad(Column(children: [
                for (final r in reviews)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: PanelCard(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Stars(asInt(r['rating'])),
                        const SizedBox(height: 6),
                        Text(asStr(r['comment'])),
                        const SizedBox(height: 6),
                        Text('${asStr(asMap(r['user'])['name'])} · ${loc(r['business'], 'name', lang)}', style: TextStyle(color: muted, fontSize: 13)),
                      ]),
                    ),
                  ),
              ])),
      ),
      SliverToBoxAdapter(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 24, 16, 0),
          child: Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(color: FadeColors.charcoal, borderRadius: BorderRadius.circular(24)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(t('home.joinTitle'), style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w800)),
              const SizedBox(height: 6),
              Text(t('home.joinBody'), style: const TextStyle(color: Colors.white70)),
              const SizedBox(height: 14),
              FilledButton(onPressed: () => context.push('/register?owner=1'), child: Text(t('home.join'))),
            ]),
          ),
        ),
      ),
    ];
  }
}
