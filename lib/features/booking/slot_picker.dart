import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../widgets/common.dart';
import '../providers.dart';

/// Date strip + grid of bookable times (shown in Cairo time) from the availability API (web: slot-picker.tsx).
class SlotPicker extends ConsumerStatefulWidget {
  const SlotPicker({super.key, required this.slug, required this.serviceIds, required this.barberId, required this.maxAdvanceDays, required this.onPick, this.selected});
  final String slug;
  final List<String> serviceIds;
  final String barberId;
  final int maxAdvanceDays;
  final Slot? selected;
  final ValueChanged<Slot> onPick;
  @override
  ConsumerState<SlotPicker> createState() => _SlotPickerState();
}

class _SlotPickerState extends ConsumerState<SlotPicker> {
  late final String _today = cairoToday();
  late String _date = widget.selected != null ? cairoDateOf(widget.selected!.startAt) : _today;
  List<Slot>? _slots;
  Object? _err;
  int _req = 0;

  @override
  void initState() {
    super.initState();
    _fetch();
  }

  @override
  void didUpdateWidget(SlotPicker old) {
    super.didUpdateWidget(old);
    if (old.barberId != widget.barberId || old.serviceIds.join(',') != widget.serviceIds.join(',')) _fetch();
  }

  Future<void> _fetch() async {
    final id = ++_req;
    setState(() {
      _slots = null;
      _err = null;
    });
    try {
      final s = await fetchSlots(ref.read(apiProvider), slug: widget.slug, date: _date, serviceIds: widget.serviceIds, barberId: widget.barberId);
      if (mounted && id == _req) setState(() => _slots = s);
    } catch (e) {
      if (mounted && id == _req) setState(() => _err = e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final days = [for (var i = 0; i <= widget.maxAdvanceDays.clamp(0, 90); i++) addDays(_today, i)];
    final scheme = Theme.of(context).colorScheme;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(t('book.date'), style: const TextStyle(fontWeight: FontWeight.w600)),
      const SizedBox(height: 8),
      SizedBox(
        height: 64,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          itemCount: days.length,
          separatorBuilder: (_, _) => const SizedBox(width: 8),
          itemBuilder: (_, i) {
            final d = days[i];
            final sel = d == _date;
            return ChoiceChip(
              selected: sel,
              label: Text(i == 0 ? t('app.today') : dayLabel(d, lang), textAlign: TextAlign.center),
              onSelected: (_) {
                setState(() => _date = d);
                _fetch();
              },
            );
          },
        ),
      ),
      const SizedBox(height: 12),
      if (_err != null)
        Column(children: [Text(errorText(_err!, t), style: TextStyle(color: scheme.error)), TextButton(onPressed: _fetch, child: Text(t('common.retry')))])
      else if (_slots == null)
        Padding(padding: const EdgeInsets.all(16), child: Center(child: Text(t('book.loadingSlots'))))
      else if (_slots!.isEmpty)
        Padding(padding: const EdgeInsets.all(16), child: Text(t('book.noSlots'), textAlign: TextAlign.center, style: TextStyle(color: scheme.onSurfaceVariant)))
      else
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final s in _slots!)
            ChoiceChip(
              selected: widget.selected?.iso == s.iso,
              label: SizedBox(width: 72, child: Text(formatTime(s.startAt, lang), textAlign: TextAlign.center)),
              onSelected: (_) => widget.onPick(s),
            ),
        ]),
    ]);
  }
}
