import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import 'dash_data.dart';

class DashAnalytics extends ConsumerWidget {
  const DashAnalytics({super.key, this.businessId});
  final String? businessId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final data = ref.watch(dashAnalyticsProvider(businessId));
    return AsyncView(
      value: data,
      onRetry: () => ref.invalidate(dashAnalyticsProvider(businessId)),
      builder: (a) {
        final daily = asList(a['daily']);
        final retention = asMap(a['retention']);
        final statusCounts = asMap(a['statusCounts']);
        return RefreshIndicator(
          onRefresh: () => ref.refresh(dashAnalyticsProvider(businessId).future),
          child: ListView(padding: const EdgeInsets.all(12), children: [
            Text('${t('dash.last30')} · ${t('dash.revenue')}: ${formatEGP(asNum(a['revenue']) ?? 0, lang)} · ${t('dash.cancelRate')}: ${(asDouble(a['cancellationRate']) * 100).round()}%',
                style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant)),
            const SizedBox(height: 12),
            PanelCard(title: t('dash.revenueDaily'), child: daily.isEmpty ? EmptyText(t('common.empty')) : _Bars(values: [for (final d in daily) asDouble(d['revenue'])], labels: [for (final d in daily) asStr(d['date'])], color: FadeColors.accent, height: 140, format: (v) => formatEGP(v, lang))),
            const SizedBox(height: 12),
            PanelCard(title: t('dash.trend'), child: daily.isEmpty ? EmptyText(t('common.empty')) : _Bars(values: [for (final d in daily) asDouble(d['bookings'])], labels: [for (final d in daily) asStr(d['date'])], color: Theme.of(context).colorScheme.onSurfaceVariant, height: 90, format: (v) => '${v.round()}')),
            const SizedBox(height: 12),
            PanelCard(
              title: t('dash.popular'),
              child: asList(a['popularServices']).isEmpty
                  ? EmptyText(t('dash.none'))
                  : Column(children: [for (final s in asList(a['popularServices'])) _kv(asStr(s['name']), '${asInt(s['count'])}')]),
            ),
            const SizedBox(height: 12),
            PanelCard(
              title: t('dash.bestBarbers'),
              child: asList(a['barbers']).isEmpty
                  ? EmptyText(t('dash.none'))
                  : Column(children: [for (final b in asList(a['barbers'])) _kv(asStr(b['name']), '${formatEGP(asNum(b['revenue']) ?? 0, lang)} · ${asInt(b['count'])}')]),
            ),
            const SizedBox(height: 12),
            PanelCard(title: t('dash.retention'), child: Text('${t('dash.returning')}: ${asInt(retention['returning'])} / ${asInt(retention['customers'])} (${(asDouble(retention['rate']) * 100).round()}%)')),
            const SizedBox(height: 12),
            PanelCard(title: t('dash.status'), child: Column(children: [for (final e in statusCounts.entries) _kv(t('book.status.${e.key}'), '${e.value}')])),
            const SizedBox(height: 24),
          ]),
        );
      },
    );
  }

  Widget _kv(String k, String v) => Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: Row(children: [Expanded(child: Text(k)), Text(v, style: const TextStyle(fontWeight: FontWeight.w700))]));
}

/// Minimal bar chart (no chart dependency); tap a bar to see its value.
class _Bars extends StatelessWidget {
  const _Bars({required this.values, required this.labels, required this.color, required this.height, required this.format});
  final List<double> values;
  final List<String> labels;
  final Color color;
  final double height;
  final String Function(double) format;
  @override
  Widget build(BuildContext context) {
    final maxV = math.max(1.0, values.fold<double>(0, math.max));
    return SizedBox(
      height: height,
      child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        for (var i = 0; i < values.length; i++)
          Expanded(
            child: Tooltip(
              message: '${labels[i]}: ${format(values[i])}',
              triggerMode: TooltipTriggerMode.tap,
              child: Container(
                margin: const EdgeInsets.symmetric(horizontal: 1),
                height: math.max(3, values[i] / maxV * height),
                decoration: BoxDecoration(color: color, borderRadius: const BorderRadius.vertical(top: Radius.circular(3))),
              ),
            ),
          ),
      ]),
    );
  }
}
