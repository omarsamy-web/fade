import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../widgets/common.dart';
import '../../widgets/form_sheet.dart';
import '../providers.dart';
import 'dash_data.dart';

class DashOverview extends ConsumerWidget {
  const DashOverview({super.key, this.businessId});
  final String? businessId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final ov = ref.watch(dashOverviewProvider(businessId));
    return AsyncView(
      value: ov,
      onRetry: () => ref.invalidate(dashOverviewProvider(businessId)),
      builder: (d) {
        if (d['business'] == null) return _RegisterBusiness(onDone: () => ref.invalidate(dashOverviewProvider(businessId)));
        final b = asMap(d['business']);
        final o = asMap(d['overview']);
        final month = asMap(o['month']), prev = asMap(o['prevMonth']);
        final todays = asList(o['todays']);
        Widget stat(String label, String value) => Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
                  Text(label, style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant, fontSize: 13)),
                  const SizedBox(height: 4),
                  FittedBox(child: Text(value, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800))),
                ]),
              ),
            );
        return RefreshIndicator(
          onRefresh: () => ref.refresh(dashOverviewProvider(businessId).future),
          child: ListView(padding: const EdgeInsets.all(16), children: [
            if (b['verification'] != 'APPROVED')
              Card(
                color: Theme.of(context).colorScheme.primary.withValues(alpha: 0.15),
                child: Padding(padding: const EdgeInsets.all(14), child: Text(t('admin.pendingNotice'), style: const TextStyle(fontWeight: FontWeight.w700))),
              ),
            const SizedBox(height: 8),
            GridView.count(
              crossAxisCount: 2,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              childAspectRatio: 1.7,
              children: [
                stat(t('dash.todays'), '${todays.length}'),
                stat(t('dash.totalBookings'), '${asInt(o['totalBookings'])}'),
                stat(t('dash.revenue'), formatEGP(asNum(o['revenue']) ?? 0, lang)),
                stat(t('dash.upcoming'), '${asInt(o['upcoming'])}'),
                stat(t('dash.completed'), '${asInt(o['completedCount'])}'),
                stat(t('dash.cancelRate'), '${(asDouble(o['cancellationRate']) * 100).round()}%'),
                stat(t('dash.thisMonth'), '${formatEGP(asNum(month['revenue']) ?? 0, lang)} · ${asInt(month['bookings'])}'),
                stat(t('dash.lastMonth'), '${formatEGP(asNum(prev['revenue']) ?? 0, lang)} · ${asInt(prev['bookings'])}'),
              ],
            ),
            const SizedBox(height: 12),
            PanelCard(
              title: t('dash.todays'),
              child: todays.isEmpty
                  ? EmptyText(t('dash.none'))
                  : Column(children: [
                      for (final a in todays)
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text('${formatTime(asDate(a['startAt'])!, lang)} · ${asStr(a['customerName'])}', style: const TextStyle(fontWeight: FontWeight.w600)),
                          subtitle: Text(loc(a['barber'], 'name', lang)),
                          trailing: StatusPill(asStr(a['status'])),
                        ),
                    ]),
            ),
          ]),
        );
      },
    );
  }
}

/// Owner self-service registration (pending admin approval).
class _RegisterBusiness extends ConsumerWidget {
  const _RegisterBusiness({required this.onDone});
  final VoidCallback onDone;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final meta = ref.watch(metaProvider);
    return AsyncView(
      value: meta,
      onRetry: () => ref.invalidate(metaProvider),
      builder: (m) => ListView(padding: const EdgeInsets.all(16), children: [
        PanelCard(
          title: t('admin.registerBusiness'),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(t('admin.registerIntro')),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: () async {
                final ok = await showFormSheet(
                  context,
                  title: t('admin.registerBusiness'),
                  submitLabel: t('dash.add'),
                  fields: [
                    FieldSpec('type', t('admin.shopType'), FieldType.select, options: [Opt('SHOP', t('admin.SHOP')), Opt('INDEPENDENT', t('admin.INDEPENDENT'))]),
                    FieldSpec('nameAr', t('dash.nameAr'), FieldType.text, required: true),
                    FieldSpec('nameEn', t('dash.nameEn'), FieldType.text, required: true),
                    FieldSpec('phone', t('dash.phone'), FieldType.tel, required: true),
                    FieldSpec('areaId', t('dash.area'), FieldType.select, options: [
                      for (final a in asList(m['areas'])) Opt(asStr(a['id']), '${loc(a, 'name', lang)} — ${loc(a['city'], 'name', lang)}'),
                    ]),
                    FieldSpec('address', t('dash.address'), FieldType.text, required: true),
                  ],
                  onSubmit: (body) => ref.read(apiProvider).post('/api/businesses', body),
                );
                if (ok) onDone();
              },
              child: Text(t('admin.registerBusiness')),
            ),
          ]),
        ),
      ]),
    );
  }
}
