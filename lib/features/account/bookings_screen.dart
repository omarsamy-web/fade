import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api.dart';
import '../../core/auth.dart';
import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../widgets/common.dart';
import '../booking/slot_picker.dart';
import '../providers.dart';

class BookingsScreen extends ConsumerWidget {
  const BookingsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final user = ref.watch(userProvider);
    if (user == null) return SignInPrompt(title: t('app.bookings'), next: '/bookings');
    final acc = ref.watch(accountProvider);
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: Text(t('app.bookings')),
          bottom: TabBar(
            labelColor: Colors.white,
            unselectedLabelColor: Colors.white70,
            tabs: [Tab(text: t('account.upcoming')), Tab(text: t('account.history'))],
          ),
        ),
        body: AsyncView(
          value: acc,
          onRetry: () => ref.invalidate(accountProvider),
          builder: (d) => TabBarView(children: [
            _List(rows: asList(d?['upcoming']), empty: t('account.noUpcoming'), manage: true),
            _List(rows: asList(d?['history']), empty: t('account.noHistory'), reviewable: true),
          ]),
        ),
      ),
    );
  }
}

/// Shown on account tabs for guests.
class SignInPrompt extends ConsumerWidget {
  const SignInPrompt({super.key, required this.title, required this.next});
  final String title;
  final String next;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Icon(Icons.lock_outline_rounded, size: 48),
            const SizedBox(height: 12),
            Text(t('app.signInPrompt'), textAlign: TextAlign.center),
            const SizedBox(height: 16),
            FilledButton(onPressed: () => context.push('/login?next=${Uri.encodeComponent(next)}'), child: Text(t('nav.signIn'))),
            TextButton(onPressed: () => context.push('/register'), child: Text(t('nav.register'))),
          ]),
        ),
      ),
    );
  }
}

class _List extends ConsumerWidget {
  const _List({required this.rows, required this.empty, this.manage = false, this.reviewable = false});
  final List<Json> rows;
  final String empty;
  final bool manage, reviewable;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return RefreshIndicator(
      onRefresh: () => ref.refresh(accountProvider.future),
      child: rows.isEmpty
          ? ListView(children: [Padding(padding: const EdgeInsets.all(32), child: Center(child: EmptyText(empty)))])
          : ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: rows.length,
              separatorBuilder: (_, _) => const SizedBox(height: 10),
              itemBuilder: (_, i) => _BookingCard(a: rows[i], manage: manage, reviewable: reviewable),
            ),
    );
  }
}

class _BookingCard extends ConsumerWidget {
  const _BookingCard({required this.a, required this.manage, required this.reviewable});
  final Json a;
  final bool manage, reviewable;

  Future<void> _cancel(BuildContext context, WidgetRef ref) async {
    final t = ref.read(tProvider);
    if (!await confirmDialog(context, t('book.cancelConfirm'), ok: t('book.yes'), cancel: t('book.no'), danger: true)) return;
    if (!context.mounted) return;
    await runAction(context, ref, () async {
      await ref.read(apiProvider).post('/api/bookings/${a['id']}/cancel');
      ref.invalidate(accountProvider);
    }, success: t('book.cancelled'));
  }

  Future<void> _reschedule(BuildContext context, WidgetRef ref) async {
    final t = ref.read(tProvider);
    final business = asMap(a['business']);
    final picked = await showModalBottomSheet<Slot>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (c) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
        child: SingleChildScrollView(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(t('book.reschedule'), style: Theme.of(c).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
            const SizedBox(height: 12),
            SlotPicker(
              slug: asStr(business['slug']),
              serviceIds: asList(a['items']).map((i) => asStr(i['serviceId'])).toList(),
              barberId: asStr(a['barberId']),
              maxAdvanceDays: asInt(business['maxAdvanceDays'], 30),
              onPick: (s) => Navigator.pop(c, s),
            ),
          ]),
        ),
      ),
    );
    if (picked == null || !context.mounted) return;
    await runAction(context, ref, () async {
      await ref.read(apiProvider).post('/api/bookings/${a['id']}/reschedule', {'startAt': picked.iso});
      ref.invalidate(accountProvider);
    }, success: t('book.moved'));
  }

  Future<void> _review(BuildContext context, WidgetRef ref) async {
    final t = ref.read(tProvider);
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => _ReviewSheet(appointmentId: asStr(a['id'])),
    );
    if (ok == true && context.mounted) {
      ref.invalidate(accountProvider);
      showSnack(context, t('community.thanks'));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final business = asMap(a['business']);
    final status = asStr(a['status']);
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;
    final canReview = reviewable && status == 'COMPLETED' && a['review'] == null;
    return PanelCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Expanded(
            child: InkWell(
              onTap: () => context.push('/b/${business['slug']}'),
              child: Text(loc(business, 'name', lang), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
            ),
          ),
          StatusPill(status),
        ]),
        const SizedBox(height: 4),
        Text('${formatDateTime(asDate(a['startAt'])!, lang)} · ${loc(a['barber'], 'name', lang)}', style: TextStyle(color: muted)),
        Text(asList(a['items']).map((i) => asStr(i['nameSnapshot'])).join(' · '), style: TextStyle(color: muted, fontSize: 13)),
        const SizedBox(height: 6),
        Text(formatEGP(asNum(a['total']) ?? 0, lang), style: const TextStyle(fontWeight: FontWeight.w700)),
        if (manage) ...[
          const SizedBox(height: 10),
          Row(children: [
            Expanded(child: OutlinedButton.icon(onPressed: () => _reschedule(context, ref), icon: const Icon(Icons.schedule), label: Text(t('book.reschedule')))),
            const SizedBox(width: 8),
            Expanded(child: TextButton.icon(onPressed: () => _cancel(context, ref), icon: const Icon(Icons.close), label: Text(t('book.cancel')))),
          ]),
        ],
        if (canReview) ...[
          const SizedBox(height: 10),
          FilledButton.tonalIcon(onPressed: () => _review(context, ref), icon: const Icon(Icons.star_outline), label: Text(t('community.leaveReview'))),
        ],
      ]),
    );
  }
}

class _ReviewSheet extends ConsumerStatefulWidget {
  const _ReviewSheet({required this.appointmentId});
  final String appointmentId;
  @override
  ConsumerState<_ReviewSheet> createState() => _ReviewSheetState();
}

class _ReviewSheetState extends ConsumerState<_ReviewSheet> {
  int _rating = 5;
  final _comment = TextEditingController();
  bool _busy = false;
  String? _err;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 0, 16, 24 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(t('community.leaveReview'), style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
        const SizedBox(height: 12),
        Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          for (var i = 1; i <= 5; i++)
            IconButton(iconSize: 36, onPressed: () => setState(() => _rating = i), icon: Icon(i <= _rating ? Icons.star_rounded : Icons.star_outline_rounded, color: Colors.amber.shade700)),
        ]),
        TextField(controller: _comment, maxLines: 3, maxLength: 1000, decoration: InputDecoration(labelText: t('community.comment'))),
        if (_err != null) Text(_err!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
        const SizedBox(height: 8),
        FilledButton(
          onPressed: _busy
              ? null
              : () async {
                  setState(() {
                    _busy = true;
                    _err = null;
                  });
                  try {
                    await ref.read(apiProvider).post('/api/reviews', {
                      'appointmentId': widget.appointmentId,
                      'rating': _rating,
                      if (_comment.text.trim().isNotEmpty) 'comment': _comment.text.trim(),
                    });
                    if (context.mounted) Navigator.pop(context, true);
                  } catch (e) {
                    setState(() => _err = errorText(e, t));
                  } finally {
                    if (mounted) setState(() => _busy = false);
                  }
                },
          child: Text(t('community.submit')),
        ),
      ]),
    );
  }
}
