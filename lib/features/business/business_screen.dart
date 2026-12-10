import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api.dart';
import '../../core/auth.dart';
import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../providers.dart';

class BusinessScreen extends ConsumerWidget {
  const BusinessScreen({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = ref.watch(businessProvider(slug));
    final t = ref.watch(tProvider);
    return Scaffold(
      body: AsyncView(
        value: b,
        onRetry: () => ref.invalidate(businessProvider(slug)),
        builder: (d) => _Body(b: d),
      ),
      appBar: b.hasValue ? null : AppBar(),
      bottomNavigationBar: b.hasValue
          ? BottomBar(child: FilledButton.icon(onPressed: () => context.push('/b/$slug/book'), icon: const Icon(Icons.event_available), label: Text(t('shop.book'))))
          : null,
    );
  }
}

class _Body extends ConsumerWidget {
  const _Body({required this.b});
  final Json b;

  Future<void> _open(BuildContext context, Uri uri) async {
    if (!await launchUrl(uri, mode: LaunchMode.externalApplication) && context.mounted) showSnack(context, uri.toString());
  }

  Future<void> _toggleFav(BuildContext context, WidgetRef ref) async {
    final user = ref.read(userProvider);
    final slug = asStr(b['slug']);
    if (user == null) {
      context.push('/login?next=${Uri.encodeComponent('/b/$slug')}');
      return;
    }
    final api = ref.read(apiProvider);
    final fav = asBool(b['isFavorite']);
    await runAction(context, ref, () async {
      fav ? await api.delete('/api/favorites', body: {'businessId': b['id']}) : await api.post('/api/favorites', {'businessId': b['id']});
      ref.invalidate(businessProvider(slug));
      ref.invalidate(accountProvider);
    });
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;
    final name = loc(b, 'name', lang);
    final location = asMap(b['location']);
    final area = asMap(location['area']);
    final services = asList(b['services']);
    final barbers = asList(b['barbers']);
    final images = asList(b['images']);
    final reviews = asList(b['reviews']);
    final hours = asList(b['workingHours']);
    final days = t.list('shop.days');
    final rating = asDouble(b['ratingAvg']);
    final count = asInt(b['ratingCount']);
    final desc = loc(b, 'description', lang);
    final lat = asNum(location['lat']), lng = asNum(location['lng']);
    final mapQuery = lat != null && lng != null ? '$lat,$lng' : asStr(location['address']);
    final fav = asBool(b['isFavorite']);

    return CustomScrollView(slivers: [
      SliverAppBar(
        pinned: true,
        expandedHeight: 220,
        actions: [
          IconButton(
            tooltip: fav ? t('shop.unfavorite') : t('shop.favorite'),
            icon: Icon(fav ? Icons.favorite : Icons.favorite_border, color: fav ? FadeColors.accent : null),
            onPressed: () => _toggleFav(context, ref),
          ),
        ],
        flexibleSpace: FlexibleSpaceBar(background: Cover(business: b, lang: lang, height: 260)),
      ),
      SliverPadding(
        padding: const EdgeInsets.all(16),
        sliver: SliverList.list(children: [
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (b['logoUrl'] != null)
              Padding(padding: const EdgeInsetsDirectional.only(end: 12), child: ClipRRect(borderRadius: BorderRadius.circular(12), child: NetImage(b['logoUrl'] as String, width: 56, height: 56))),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(name, style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
                if (location.isNotEmpty) Text('${asStr(location['address'])} · ${loc(area, 'name', lang)}', style: TextStyle(color: muted)),
                const SizedBox(height: 4),
                Text(count > 0 ? '★ ${rating.toStringAsFixed(1)} ($count ${t('home.reviewsCount')})' : t('home.noReviews')),
              ]),
            ),
          ]),
          const SizedBox(height: 16),
          if (desc.isNotEmpty) ...[PanelCard(title: t('shop.about'), child: Text(desc)), const SizedBox(height: 12)],
          PanelCard(
            title: t('shop.services'),
            child: Column(children: [
              for (final s in services) ...[
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(loc(s, 'name', lang), style: const TextStyle(fontWeight: FontWeight.w600)),
                  subtitle: Text('${loc(s['category'], 'name', lang)} · ${asInt(s['durationMin'])} ${t('shop.min')}'),
                  trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                    _Price(price: asNum(s['price']) ?? 0, discount: asNum(s['discountPrice']), lang: lang),
                    const SizedBox(width: 8),
                    OutlinedButton(
                      style: OutlinedButton.styleFrom(minimumSize: const Size(0, 36), padding: const EdgeInsets.symmetric(horizontal: 12)),
                      onPressed: () => context.push('/b/${b['slug']}/book?service=${s['id']}'),
                      child: Text(t('shop.book')),
                    ),
                  ]),
                ),
                if (s != services.last) const Divider(),
              ],
              if (services.isEmpty) EmptyText(t('common.empty')),
            ]),
          ),
          const SizedBox(height: 12),
          PanelCard(
            title: t('shop.team'),
            child: Column(children: [
              for (final br in barbers)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: CircleAvatar(
                    backgroundColor: FadeColors.accent.withValues(alpha: 0.2),
                    foregroundImage: br['photoUrl'] != null ? NetworkImage(br['photoUrl'] as String) : null,
                    child: Text(loc(br, 'name', lang).characters.firstOrNull ?? '', style: const TextStyle(color: FadeColors.accent, fontWeight: FontWeight.w800)),
                  ),
                  title: Text(loc(br, 'name', lang), style: const TextStyle(fontWeight: FontWeight.w600)),
                  subtitle: loc(br, 'bio', lang).isEmpty ? null : Text(loc(br, 'bio', lang)),
                ),
            ]),
          ),
          const SizedBox(height: 12),
          PanelCard(
            title: t('shop.gallery'),
            child: images.isEmpty
                ? EmptyText(t('shop.noGallery'))
                : GridView.count(
                    crossAxisCount: 3,
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    mainAxisSpacing: 6,
                    crossAxisSpacing: 6,
                    children: [
                      for (final im in images)
                        GestureDetector(
                          onTap: () => showDialog(context: context, builder: (_) => Dialog(child: InteractiveViewer(child: NetImage(im['url'] as String, fit: BoxFit.contain)))),
                          child: ClipRRect(borderRadius: BorderRadius.circular(10), child: NetImage(im['url'] as String)),
                        ),
                    ],
                  ),
          ),
          const SizedBox(height: 12),
          PanelCard(
            title: t('shop.hours'),
            child: Column(children: [
              for (var wd = 0; wd < days.length; wd++)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 3),
                  child: Row(children: [
                    Expanded(child: Text(days[wd])),
                    Text(
                      () {
                        final rows = hours.where((h) => asInt(h['weekday']) == wd).toList();
                        return rows.isEmpty ? t('shop.closed') : rows.map((r) => '${hhmm(asInt(r['startMin']))}–${hhmm(asInt(r['endMin']))}').join(', ');
                      }(),
                      textDirection: TextDirection.ltr,
                    ),
                  ]),
                ),
            ]),
          ),
          const SizedBox(height: 12),
          PanelCard(
            title: t('shop.location'),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(asStr(location['address']), style: TextStyle(color: muted)),
              if (mapQuery.isNotEmpty)
                TextButton.icon(
                  icon: const Icon(Icons.map_outlined),
                  label: Text(t('shop.openMap')),
                  onPressed: () => _open(context, Uri.parse('https://www.google.com/maps/search/?api=1&query=${Uri.encodeComponent(mapQuery)}')),
                ),
            ]),
          ),
          const SizedBox(height: 12),
          PanelCard(
            title: t('shop.contact'),
            child: Wrap(spacing: 8, children: [
              OutlinedButton.icon(icon: const Icon(Icons.call), label: Text(t('shop.call')), onPressed: () => _open(context, Uri(scheme: 'tel', path: asStr(b['phone'])))),
              if (b['whatsapp'] != null)
                OutlinedButton.icon(
                  icon: const Icon(Icons.chat),
                  label: Text(t('shop.whatsapp')),
                  onPressed: () => _open(context, Uri.parse('https://wa.me/${asStr(b['whatsapp']).replaceAll('+', '')}')),
                ),
            ]),
          ),
          const SizedBox(height: 12),
          PanelCard(
            title: t('shop.reviews'),
            child: reviews.isEmpty
                ? EmptyText(t('home.noReviews'))
                : Column(children: [
                    for (final r in reviews)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Row(children: [Stars(asInt(r['rating']), size: 14), const SizedBox(width: 8), Flexible(child: Text(asStr(asMap(r['user'])['name']), style: TextStyle(color: muted, fontSize: 13)))]),
                        subtitle: r['comment'] == null ? null : Text(asStr(r['comment'])),
                        trailing: Text(formatDate(asDate(r['createdAt'])!, lang), style: TextStyle(color: muted, fontSize: 11)),
                      ),
                  ]),
          ),
          const SizedBox(height: 24),
        ]),
      ),
    ]);
  }
}

class _Price extends StatelessWidget {
  const _Price({required this.price, required this.discount, required this.lang});
  final num price;
  final num? discount;
  final String lang;
  @override
  Widget build(BuildContext context) {
    if (discount == null) return Text(formatEGP(price, lang), style: const TextStyle(fontWeight: FontWeight.w800));
    return Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
      Text(formatEGP(price, lang), style: TextStyle(fontSize: 11, color: Theme.of(context).colorScheme.onSurfaceVariant, decoration: TextDecoration.lineThrough)),
      Text(formatEGP(discount!, lang), style: const TextStyle(fontWeight: FontWeight.w800, color: FadeColors.accent)),
    ]);
  }
}
