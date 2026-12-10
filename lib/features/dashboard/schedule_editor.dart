import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../widgets/common.dart';

class _Range {
  _Range(this.start, this.end);
  int start, end;
  Map<String, int> toJson(int wd) => {'weekday': wd, 'startMin': start, 'endMin': end};
}

/// One working range (and optionally one break) per weekday, like the web's ScheduleEditor.
/// The API accepts several ranges per day; the editor keeps the first one, as the web UI does.
class ScheduleEditor extends ConsumerStatefulWidget {
  const ScheduleEditor({super.key, required this.hours, this.breaks = const [], this.withBreaks = false, required this.onSave});
  final List<Json> hours;
  final List<Json> breaks;
  final bool withBreaks;
  final Future<void> Function(List<Map<String, int>> hours, List<Map<String, int>> breaks) onSave;
  @override
  ConsumerState<ScheduleEditor> createState() => _ScheduleEditorState();
}

class _ScheduleEditorState extends ConsumerState<ScheduleEditor> {
  late final List<_Range?> _h = List.generate(7, (wd) => _first(widget.hours, wd));
  late final List<_Range?> _b = List.generate(7, (wd) => _first(widget.breaks, wd));
  bool _busy = false;

  static _Range? _first(List<Json> rows, int wd) {
    final r = rows.where((x) => asInt(x['weekday']) == wd).toList()..sort((a, b) => asInt(a['startMin']).compareTo(asInt(b['startMin'])));
    return r.isEmpty ? null : _Range(asInt(r.first['startMin']), asInt(r.first['endMin']));
  }

  Future<int?> _pick(int current) async {
    final c = current >= 1440 ? 1439 : current;
    final tm = await showTimePicker(context: context, initialTime: TimeOfDay(hour: c ~/ 60, minute: c % 60), builder: (ctx, child) => MediaQuery(data: MediaQuery.of(ctx).copyWith(alwaysUse24HourFormat: true), child: child!));
    return tm == null ? null : tm.hour * 60 + tm.minute;
  }

  Widget _rangeRow(List<_Range?> list, int wd, {required int defStart, required int defEnd}) {
    final r = list[wd];
    if (r == null) {
      return TextButton.icon(onPressed: () => setState(() => list[wd] = _Range(defStart, defEnd)), icon: const Icon(Icons.add, size: 18), label: Text(ref.read(tProvider)('dash.closed')));
    }
    return Row(mainAxisSize: MainAxisSize.min, children: [
      OutlinedButton(
        style: OutlinedButton.styleFrom(minimumSize: const Size(64, 36), padding: const EdgeInsets.symmetric(horizontal: 8)),
        onPressed: () async {
          final v = await _pick(r.start);
          if (v != null) setState(() => r.start = v);
        },
        child: Text(hhmm(r.start), textDirection: TextDirection.ltr),
      ),
      const Text(' – '),
      OutlinedButton(
        style: OutlinedButton.styleFrom(minimumSize: const Size(64, 36), padding: const EdgeInsets.symmetric(horizontal: 8)),
        onPressed: () async {
          final v = await _pick(r.end);
          if (v != null) setState(() => r.end = v == 1439 ? 1440 : v);
        },
        child: Text(hhmm(r.end), textDirection: TextDirection.ltr),
      ),
      IconButton(visualDensity: VisualDensity.compact, onPressed: () => setState(() => list[wd] = null), icon: const Icon(Icons.close, size: 18)),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    final days = t.list('dash.weekdays');
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      for (var wd = 0; wd < 7; wd++)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [SizedBox(width: 84, child: Text(days[wd], style: const TextStyle(fontWeight: FontWeight.w600))), Flexible(child: _rangeRow(_h, wd, defStart: 600, defEnd: 1320))]),
            if (widget.withBreaks && _h[wd] != null)
              Row(children: [SizedBox(width: 84, child: Text(t('dash.breaks'), style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant, fontSize: 12))), Flexible(child: _rangeRow(_b, wd, defStart: 840, defEnd: 900))]),
          ]),
        ),
      const SizedBox(height: 8),
      FilledButton(
        onPressed: _busy
            ? null
            : () async {
                setState(() => _busy = true);
                final hours = [for (var wd = 0; wd < 7; wd++) if (_h[wd] != null) _h[wd]!.toJson(wd)];
                final breaks = [for (var wd = 0; wd < 7; wd++) if (widget.withBreaks && _h[wd] != null && _b[wd] != null) _b[wd]!.toJson(wd)];
                await runAction(context, ref, () => widget.onSave(hours, breaks), success: t('dash.saved'));
                if (mounted) setState(() => _busy = false);
              },
        child: Text(t('dash.save')),
      ),
    ]);
  }
}
