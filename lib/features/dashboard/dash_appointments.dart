import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../../widgets/form_sheet.dart';
import 'dash_data.dart';

const _statuses = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'];

/// Day / week / month agenda with status actions and walk-ins (web: dashboard/appointments).
class DashAppointments extends ConsumerStatefulWidget {
  const DashAppointments({super.key, this.businessId});
  final String? businessId;
  @override
  ConsumerState<DashAppointments> createState() => _DashAppointmentsState();
}

class _DashAppointmentsState extends ConsumerState<DashAppointments> {
  String _view = 'day';
  String _date = cairoToday();
  String? _barber, _status;
  List<Json>? _items;
  Object? _err;
  int _req = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  (String, String) get _range {
    switch (_view) {
      case 'week':
        final start = addDays(_date, -weekdayOf(_date));
        return (start, addDays(start, 7));
      case 'month':
        final start = '${_date.substring(0, 8)}01';
        final y = int.parse(start.substring(0, 4)), m = int.parse(start.substring(5, 7));
        final next = m == 12 ? '${y + 1}-01-01' : '$y-${(m + 1).toString().padLeft(2, '0')}-01';
        return (start, next);
      default:
        return (_date, addDays(_date, 1));
    }
  }

  Future<void> _load() async {
    final id = ++_req;
    setState(() {
      _items = null;
      _err = null;
    });
    final (from, to) = _range;
    try {
      final r = await ref.read(apiProvider).get('/api/dashboard/appointments', query: {...dashQuery(widget.businessId), 'from': from, 'to': to, 'barberId': _barber, 'status': _status});
      if (mounted && id == _req) setState(() => _items = asList(r['items']));
    } catch (e) {
      if (mounted && id == _req) setState(() => _err = e);
    }
  }

  void _shift(int dir) {
    final step = _view == 'day' ? 1 : _view == 'week' ? 7 : 31;
    var d = addDays(_date, dir * step);
    if (_view == 'month') d = '${d.substring(0, 8)}01';
    setState(() => _date = d);
    _load();
  }

  Future<void> _act(Json a, String action, String label) async {
    final t = ref.read(tProvider);
    if ((action == 'reject' || action == 'cancel') && !await confirmDialog(context, '$label?', ok: label, cancel: t('app.cancel'), danger: true)) return;
    if (!mounted) return;
    final ok = await runAction(context, ref, () => ref.read(apiProvider).post('/api/dashboard/appointments/${a['id']}/status', {'action': action}, dashQuery(widget.businessId)), success: t('dash.saved'));
    if (ok) {
      _load();
      ref.invalidate(dashOverviewProvider(widget.businessId));
    }
  }

  Future<void> _walkIn() async {
    final t = ref.read(tProvider);
    final lang = t.lang;
    final team = await ref.read(dashTeamProvider(widget.businessId).future);
    final svc = await ref.read(dashServicesProvider(widget.businessId).future);
    if (!mounted) return;
    final ok = await showFormSheet(
      context,
      title: t('dash.addWalkIn'),
      submitLabel: t('dash.add'),
      fields: [
        FieldSpec('customerName', t('book.name'), FieldType.text, required: true),
        FieldSpec('customerPhone', t('book.phone'), FieldType.tel, required: true),
        FieldSpec('serviceIds', t('dash.service'), FieldType.multi, options: [
          for (final s in asList(svc['services']).where((s) => s['isActive'] == true)) Opt(asStr(s['id']), loc(s, 'name', lang)),
        ]),
        FieldSpec('barberId', t('dash.barber'), FieldType.select, options: [
          Opt('any', t('book.anyBarber')),
          for (final b in asList(team['barbers']).where((b) => b['isActive'] == true)) Opt(asStr(b['id']), loc(b, 'name', lang)),
        ]),
        FieldSpec('startAt', t('dash.pickTime'), FieldType.datetime, required: true),
      ],
      onSubmit: (body) {
        if ((body['serviceIds'] as List).isEmpty) throw ApiException('VALIDATION', detail: t('book.selectService'));
        return ref.read(apiProvider).post('/api/dashboard/appointments', body, dashQuery(widget.businessId));
      },
    );
    if (ok) {
      _load();
      ref.invalidate(dashOverviewProvider(widget.businessId));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final team = ref.watch(dashTeamProvider(widget.businessId)).valueOrNull;
    final (from, to) = _range;
    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(onPressed: _walkIn, icon: const Icon(Icons.person_add_alt), label: Text(t('dash.addWalkIn'))),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 4),
          child: Column(children: [
            SegmentedButton<String>(
              segments: [for (final v in ['day', 'week', 'month']) ButtonSegment(value: v, label: Text(t('dash.$v')))],
              selected: {_view},
              onSelectionChanged: (s) {
                setState(() => _view = s.first);
                _load();
              },
            ),
            Row(children: [
              IconButton(onPressed: () => _shift(-1), icon: const Icon(Icons.chevron_left)),
              Expanded(
                child: TextButton(
                  onPressed: () {
                    setState(() => _date = cairoToday());
                    _load();
                  },
                  child: Text(_view == 'day' ? dayLabel(from, lang) : '${dayLabel(from, lang)} → ${dayLabel(addDays(to, -1), lang)}', textAlign: TextAlign.center),
                ),
              ),
              IconButton(onPressed: () => _shift(1), icon: const Icon(Icons.chevron_right)),
            ]),
            Row(children: [
              Expanded(
                child: DropdownButtonFormField<String>(
                  initialValue: _barber,
                  isExpanded: true,
                  decoration: InputDecoration(isDense: true, labelText: t('dash.barber')),
                  items: [
                    DropdownMenuItem(value: null, child: Text(t('dash.allBarbers'))),
                    for (final b in asList(team?['barbers'])) DropdownMenuItem(value: asStr(b['id']), child: Text(loc(b, 'name', lang))),
                  ],
                  onChanged: (v) {
                    setState(() => _barber = v);
                    _load();
                  },
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: DropdownButtonFormField<String>(
                  initialValue: _status,
                  isExpanded: true,
                  decoration: InputDecoration(isDense: true, labelText: t('dash.status')),
                  items: [
                    DropdownMenuItem(value: null, child: Text(t('dash.allStatuses'))),
                    for (final s in _statuses) DropdownMenuItem(value: s, child: Text(t('book.status.$s'))),
                  ],
                  onChanged: (v) {
                    setState(() => _status = v);
                    _load();
                  },
                ),
              ),
            ]),
          ]),
        ),
        Expanded(child: _list(t, lang)),
      ]),
    );
  }

  Widget _list(Translations t, String lang) {
    if (_err != null) return AsyncView<void>(value: AsyncError(_err!, StackTrace.empty), builder: (_) => const SizedBox(), onRetry: _load);
    if (_items == null) return const Center(child: CircularProgressIndicator());
    if (_view == 'month') {
      final (from, to) = _range;
      final days = <String>[];
      for (var d = from; d.compareTo(to) < 0; d = addDays(d, 1)) {
        days.add(d);
      }
      final counts = <String, int>{};
      for (final a in _items!) {
        final d = cairoDateOf(asDate(a['startAt'])!);
        counts[d] = (counts[d] ?? 0) + 1;
      }
      return GridView.count(
        padding: const EdgeInsets.all(12),
        crossAxisCount: 4,
        mainAxisSpacing: 6,
        crossAxisSpacing: 6,
        children: [
          for (final d in days)
            InkWell(
              onTap: () {
                setState(() {
                  _date = d;
                  _view = 'day';
                });
                _load();
              },
              child: Container(
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: (counts[d] ?? 0) > 0 ? FadeColors.accent : Theme.of(context).colorScheme.outline),
                  color: (counts[d] ?? 0) > 0 ? FadeColors.accent.withValues(alpha: 0.1) : null,
                ),
                alignment: Alignment.center,
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  Text(d.substring(8), style: const TextStyle(fontSize: 12)),
                  Text('${counts[d] ?? 0}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
                ]),
              ),
            ),
        ],
      );
    }
    if (_items!.isEmpty) return RefreshIndicator(onRefresh: _load, child: ListView(children: [Padding(padding: const EdgeInsets.all(32), child: Center(child: EmptyText(t('common.empty'))))]));
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(12, 8, 12, 96),
        itemCount: _items!.length,
        separatorBuilder: (_, _) => const SizedBox(height: 8),
        itemBuilder: (_, i) {
          final a = _items![i];
          final status = asStr(a['status']);
          final muted = Theme.of(context).colorScheme.onSurfaceVariant;
          Widget btn(String action, String label, {bool primary = false, bool danger = false}) => primary
              ? FilledButton(onPressed: () => _act(a, action, label), child: Text(label))
              : OutlinedButton(
                  style: danger ? OutlinedButton.styleFrom(foregroundColor: FadeColors.danger) : null,
                  onPressed: () => _act(a, action, label),
                  child: Text(label),
                );
          return PanelCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(children: [
                Expanded(child: Text('${_view == 'day' ? formatTime(asDate(a['startAt'])!, lang) : formatDateTime(asDate(a['startAt'])!, lang)} · ${asStr(a['customerName'])}', style: const TextStyle(fontWeight: FontWeight.w700))),
                StatusPill(status),
              ]),
              Text(asStr(a['customerPhone']), textDirection: TextDirection.ltr, style: TextStyle(color: muted, fontSize: 13)),
              Text('${loc(a['barber'], 'name', lang)} · ${asList(a['items']).map((x) => asStr(x['nameSnapshot'])).join(', ')}${a['notes'] != null ? ' · ${a['notes']}' : ''}', style: TextStyle(color: muted, fontSize: 13)),
              Row(children: [
                if (a['source'] == 'WALK_IN') Pill(t('dash.walkIn')),
                const Spacer(),
                Text(formatEGP(asNum(a['total']) ?? 0, lang), style: const TextStyle(fontWeight: FontWeight.w800)),
              ]),
              if (status == 'PENDING' || status == 'CONFIRMED') ...[
                const SizedBox(height: 8),
                Wrap(spacing: 8, runSpacing: 8, children: [
                  if (status == 'PENDING') ...[btn('confirm', t('dash.confirm'), primary: true), btn('reject', t('dash.reject'), danger: true)],
                  if (status == 'CONFIRMED') ...[btn('complete', t('dash.complete'), primary: true), btn('no_show', t('dash.noShow')), btn('cancel', t('dash.cancel'), danger: true)],
                ]),
              ],
            ]),
          );
        },
      ),
    );
  }
}
