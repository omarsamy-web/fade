import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api.dart';
import '../../core/auth.dart';
import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../core/phone.dart';
import '../../widgets/common.dart';
import '../providers.dart';
import 'slot_picker.dart';

/// 5-step booking: services → barber → time → details → review & pay (web: booking-flow.tsx).
class BookingFlowScreen extends ConsumerWidget {
  const BookingFlowScreen({super.key, required this.slug, this.preselect});
  final String slug;
  final String? preselect;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final b = ref.watch(businessProvider(slug));
    return Scaffold(
      appBar: AppBar(title: Text(t('book.title'))),
      body: AsyncView(value: b, onRetry: () => ref.invalidate(businessProvider(slug)), builder: (d) => _Flow(b: d, preselect: preselect)),
    );
  }
}

class _Flow extends ConsumerStatefulWidget {
  const _Flow({required this.b, this.preselect});
  final Json b;
  final String? preselect;
  @override
  ConsumerState<_Flow> createState() => _FlowState();
}

class _FlowState extends ConsumerState<_Flow> {
  int _step = 1;
  late final Set<String> _picked = {
    if (widget.preselect != null && asList(widget.b['services']).any((s) => s['id'] == widget.preselect)) widget.preselect!,
  };
  String _barberId = 'any';
  Slot? _slot;
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _notes = TextEditingController();
  final _coupon = TextEditingController();
  String _method = 'CASH';
  bool _busy = false;
  String? _err;
  Json? _done;

  @override
  void initState() {
    super.initState();
    final u = ref.read(userProvider);
    _name.text = u?.name ?? '';
    _phone.text = u?.phone ?? '';
    // Prefer the phone saved on the profile (same as the web book page).
    ref.read(accountProvider.future).then((a) {
      final saved = asMap(a?['profile'])['savedPhone'] as String?;
      if (mounted && saved != null && _phone.text.isEmpty) _phone.text = saved;
    }).catchError((_) {});
  }

  @override
  void dispose() {
    for (final c in [_name, _phone, _notes, _coupon]) {
      c.dispose();
    }
    super.dispose();
  }

  List<Json> get _services => asList(widget.b['services']);
  List<Json> get _barbers => asList(widget.b['barbers']);
  List<Json> get _chosen => _services.where((s) => _picked.contains(s['id'])).toList();
  List<Json> get _eligible => _barbers.where((br) => _picked.every((id) => (br['serviceIds'] as List).contains(id))).toList();
  num _priceOf(Json s) => asNum(s['discountPrice']) ?? asNum(s['price']) ?? 0;
  num get _total => _chosen.fold<num>(0, (a, s) => a + _priceOf(s));
  int get _minutes => _chosen.fold<int>(0, (a, s) => a + asInt(s['durationMin']));
  String _barberName(String id, String lang) => loc(_barbers.firstWhere((x) => x['id'] == id, orElse: () => {}), 'name', lang);

  bool get _canNext => switch (_step) {
        1 => _picked.isNotEmpty,
        2 => _eligible.isNotEmpty,
        3 => _slot != null,
        4 => _name.text.trim().length >= 2 && isEgyptPhone(_phone.text),
        _ => true,
      };

  Future<void> _confirm() async {
    final t = ref.read(tProvider);
    setState(() {
      _busy = true;
      _err = null;
    });
    try {
      final r = await ref.read(apiProvider).post('/api/bookings', {
        'businessId': widget.b['id'],
        'serviceIds': _picked.toList(),
        'barberId': _barberId,
        'startAt': _slot!.iso,
        'customerName': _name.text.trim(),
        'customerPhone': _phone.text.trim(),
        if (_notes.text.trim().isNotEmpty) 'notes': _notes.text.trim(),
        if (_coupon.text.trim().isNotEmpty) 'couponCode': _coupon.text.trim(),
        'paymentMethod': _method,
      });
      ref.invalidate(accountProvider);
      final redirect = r['redirectUrl'] as String?;
      if (redirect != null) await launchUrl(Uri.parse(redirect), mode: LaunchMode.externalApplication);
      setState(() => _done = r);
    } on ApiException catch (e) {
      setState(() {
        _err = errorText(e, t);
        if (e.detail == 'SLOT_UNAVAILABLE') {
          _slot = null;
          _step = 3;
        }
      });
    } catch (e) {
      setState(() => _err = errorText(e, t));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final user = ref.watch(userProvider);
    if (_done != null) return _success(t, lang);
    final steps = [t('book.s1'), t('book.s2'), t('book.s3'), t('book.s4'), t('book.s5')];
    final scheme = Theme.of(context).colorScheme;
    return Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(loc(widget.b, 'name', lang), style: TextStyle(color: scheme.onSurfaceVariant)),
          const SizedBox(height: 8),
          Row(children: [
            for (var i = 0; i < 5; i++)
              Expanded(child: Container(height: 6, margin: const EdgeInsets.symmetric(horizontal: 2), decoration: BoxDecoration(color: i < _step ? scheme.primary : scheme.outline, borderRadius: BorderRadius.circular(99)))),
          ]),
          const SizedBox(height: 6),
          Text('${t('book.step')} $_step/5 — ${steps[_step - 1]}', style: const TextStyle(fontWeight: FontWeight.w700)),
        ]),
      ),
      Expanded(child: ListView(padding: const EdgeInsets.all(16), children: [_stepBody(t, lang, user), if (_err != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_err!, style: TextStyle(color: scheme.error)))])),
      BottomBar(
        child: Row(children: [
          if (_step > 1) Expanded(child: OutlinedButton(onPressed: () => setState(() {
                _err = null;
                _step--;
              }), child: Text(t('book.back')))),
          if (_step > 1) const SizedBox(width: 12),
          Expanded(
            flex: 2,
            child: _step < 5
                ? FilledButton(onPressed: _canNext ? () => setState(() {
                      _err = null;
                      _step++;
                    }) : null, child: Text(t('book.next')))
                : user == null
                    ? FilledButton(onPressed: () => context.push('/login?next=${Uri.encodeComponent('/b/${widget.b['slug']}/book')}'), child: Text(t('book.signIn')))
                    : FilledButton(onPressed: _busy ? null : _confirm, child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2)) : Text(t('book.confirm'))),
          ),
        ]),
      ),
    ]);
  }

  Widget _stepBody(Translations t, String lang, SessionUser? user) {
    switch (_step) {
      case 1:
        return Column(children: [
          for (final s in _services)
            CheckboxListTile(
              value: _picked.contains(s['id']),
              onChanged: (v) => setState(() {
                v == true ? _picked.add(s['id'] as String) : _picked.remove(s['id']);
                _slot = null;
                _barberId = 'any';
              }),
              title: Text(loc(s, 'name', lang), style: const TextStyle(fontWeight: FontWeight.w600)),
              subtitle: Text('${asInt(s['durationMin'])} ${t('book.min')}'),
              secondary: Text(formatEGP(_priceOf(s), lang), style: const TextStyle(fontWeight: FontWeight.w800)),
              controlAffinity: ListTileControlAffinity.leading,
            ),
          if (_picked.isEmpty) EmptyText(t('book.selectService')),
          if (_picked.isNotEmpty) Text('${_picked.length} ${t('app.selectedCount')} · ${formatEGP(_total, lang)} · $_minutes ${t('book.min')}', style: const TextStyle(fontWeight: FontWeight.w700)),
        ]);
      case 2:
        return RadioGroup<String>(
          groupValue: _barberId,
          onChanged: (v) => setState(() {
            _barberId = v ?? 'any';
            _slot = null;
          }),
          child: Column(children: [
            for (final br in [<String, dynamic>{'id': 'any', 'nameAr': t('book.anyBarber'), 'nameEn': t('book.anyBarber')}, ..._eligible])
              Card(
                margin: const EdgeInsets.only(bottom: 8),
                child: RadioListTile<String>(value: br['id'] as String, title: Text(loc(br, 'name', lang), style: const TextStyle(fontWeight: FontWeight.w600))),
              ),
            if (_eligible.isEmpty) Text(t('common.empty'), style: TextStyle(color: Theme.of(context).colorScheme.error)),
          ]),
        );
      case 3:
        return SlotPicker(
          slug: asStr(widget.b['slug']),
          serviceIds: _picked.toList(),
          barberId: _barberId,
          maxAdvanceDays: asInt(widget.b['maxAdvanceDays'], 30),
          selected: _slot,
          onPick: (s) => setState(() => _slot = s),
        );
      case 4:
        return Column(children: [
          TextField(controller: _name, decoration: InputDecoration(labelText: t('book.name')), onChanged: (_) => setState(() {})),
          const SizedBox(height: 12),
          TextField(
            controller: _phone,
            decoration: InputDecoration(labelText: t('book.phone'), hintText: '01XXXXXXXXX', errorText: _phone.text.isNotEmpty && !isEgyptPhone(_phone.text) ? t('auth.invalidPhone') : null),
            keyboardType: TextInputType.phone,
            textDirection: TextDirection.ltr,
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: 12),
          TextField(controller: _notes, decoration: InputDecoration(labelText: t('book.notes')), maxLength: 500, maxLines: 2),
          TextField(controller: _coupon, decoration: InputDecoration(labelText: t('book.coupon')), textDirection: TextDirection.ltr, textCapitalization: TextCapitalization.characters),
        ]);
      default:
        final resolved = _slot == null ? null : (_barberId == 'any' ? _slot!.barberIds.first : _barberId);
        final online = asBool(widget.b['onlinePayment']);
        Widget row(String a, String b, {bool bold = false}) => Padding(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Row(children: [Expanded(child: Text(a, style: TextStyle(fontWeight: bold ? FontWeight.w800 : null, fontSize: bold ? 18 : null))), Text(b, style: TextStyle(fontWeight: bold ? FontWeight.w800 : null, fontSize: bold ? 18 : null))]),
            );
        return PanelCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            for (final s in _chosen) row('${loc(s, 'name', lang)} (${asInt(s['durationMin'])} ${t('book.min')})', formatEGP(_priceOf(s), lang)),
            row(t('book.with'), resolved == null ? t('book.anyBarber') : _barberName(resolved, lang)),
            if (_slot != null) row(t('book.date'), formatDateTime(_slot!.startAt, lang)),
            row(t('book.duration'), '$_minutes ${t('book.min')}'),
            const Divider(height: 20),
            row(t('book.total'), formatEGP(_total, lang), bold: true),
            if (_coupon.text.trim().isNotEmpty) Text('${t('book.coupon')}: ${_coupon.text.trim()}', style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant, fontSize: 12)),
            const SizedBox(height: 12),
            if (online)
              RadioGroup<String>(
                groupValue: _method,
                onChanged: (v) => setState(() => _method = v ?? 'CASH'),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(t('book.payMethod'), style: const TextStyle(fontWeight: FontWeight.w600)),
                  RadioListTile<String>(value: 'CASH', title: Text(t('book.payAtShop'))),
                  RadioListTile<String>(value: 'ONLINE', title: Text(t('book.payOnline'))),
                ]),
              )
            else
              Text(t('book.payAtShop'), style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant)),
            if (user == null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(t('book.loginFirst'))),
          ]),
        );
    }
  }

  Widget _success(Translations t, String lang) {
    final pendingPayment = _done!['redirectUrl'] != null;
    return Center(
      child: ListView(shrinkWrap: true, padding: const EdgeInsets.all(24), children: [
        Icon(pendingPayment ? Icons.payment : Icons.check_circle_rounded, size: 72, color: Theme.of(context).colorScheme.primary),
        const SizedBox(height: 12),
        Text(t('book.done'), textAlign: TextAlign.center, style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        Text(pendingPayment ? t('app.payInBrowser') : (_done!['status'] == 'PENDING' ? t('book.donePending') : t('book.doneConfirmed')), textAlign: TextAlign.center),
        if (_slot != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(formatDateTime(_slot!.startAt, lang), textAlign: TextAlign.center)),
        const SizedBox(height: 20),
        if (pendingPayment)
          OutlinedButton(onPressed: () => launchUrl(Uri.parse(_done!['redirectUrl'] as String), mode: LaunchMode.externalApplication), child: Text(t('app.openPayment'))),
        const SizedBox(height: 8),
        FilledButton(
          onPressed: () {
            ref.invalidate(accountProvider);
            context.go('/bookings');
          },
          child: Text(t('book.viewBookings')),
        ),
      ]),
    );
  }
}
