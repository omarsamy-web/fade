import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/format.dart';
import '../core/i18n.dart';
import 'common.dart';

enum FieldType { text, textarea, number, tel, email, select, multi, checkbox, date, datetime }

class Opt {
  const Opt(this.value, this.label);
  final String value;
  final String label;
}

/// Declarative form field, the Flutter twin of the web's `JsonForm` field spec (components/dash/forms.tsx).
class FieldSpec {
  const FieldSpec(this.name, this.label, this.type, {this.value, this.options = const [], this.required = false, this.nullable = false, this.numeric = false, this.decimal = false});
  final String name;
  final String label;
  final FieldType type;
  final Object? value;
  final List<Opt> options;
  final bool required;

  /// Empty value is sent as `null` (clears the column) instead of being omitted.
  final bool nullable;

  /// Select whose values are numbers.
  final bool numeric;

  /// Number field allowing decimals (price); otherwise integer.
  final bool decimal;
}

/// Opens a bottom sheet with the fields; [onSubmit] receives the JSON body. Returns true when submitted successfully.
Future<bool> showFormSheet(BuildContext context, {required String title, required List<FieldSpec> fields, required String submitLabel, required Future<void> Function(Map<String, dynamic> body) onSubmit}) async {
  final r = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    showDragHandle: true,
    builder: (_) => _FormSheet(title: title, fields: fields, submitLabel: submitLabel, onSubmit: onSubmit),
  );
  return r ?? false;
}

class _FormSheet extends ConsumerStatefulWidget {
  const _FormSheet({required this.title, required this.fields, required this.submitLabel, required this.onSubmit});
  final String title;
  final List<FieldSpec> fields;
  final String submitLabel;
  final Future<void> Function(Map<String, dynamic>) onSubmit;
  @override
  ConsumerState<_FormSheet> createState() => _FormSheetState();
}

class _FormSheetState extends ConsumerState<_FormSheet> {
  final _form = GlobalKey<FormState>();
  final _text = <String, TextEditingController>{};
  final _vals = <String, Object?>{};
  bool _busy = false;
  String? _err;

  @override
  void initState() {
    super.initState();
    for (final f in widget.fields) {
      switch (f.type) {
        case FieldType.text || FieldType.textarea || FieldType.number || FieldType.tel || FieldType.email:
          _text[f.name] = TextEditingController(text: f.value == null ? '' : _numText(f.value!));
        case FieldType.multi:
          _vals[f.name] = <String>{...((f.value as List?)?.map((e) => e.toString()) ?? const <String>[])};
        case FieldType.checkbox:
          _vals[f.name] = f.value == true;
        case FieldType.select:
          _vals[f.name] = f.value?.toString() ?? (f.options.isNotEmpty ? f.options.first.value : null);
        case FieldType.date || FieldType.datetime:
          _vals[f.name] = f.value;
      }
    }
  }

  String _numText(Object v) => v is double && v == v.roundToDouble() ? v.toInt().toString() : v.toString();

  @override
  void dispose() {
    for (final c in _text.values) {
      c.dispose();
    }
    super.dispose();
  }

  Map<String, dynamic> _body() {
    final out = <String, dynamic>{};
    for (final f in widget.fields) {
      switch (f.type) {
        case FieldType.text || FieldType.textarea || FieldType.tel || FieldType.email:
          final v = _text[f.name]!.text.trim();
          if (v.isEmpty) {
            if (f.nullable) out[f.name] = null;
          } else {
            out[f.name] = v;
          }
        case FieldType.number:
          final v = _text[f.name]!.text.trim();
          if (v.isEmpty) {
            if (f.nullable) out[f.name] = null;
          } else {
            out[f.name] = f.decimal ? double.parse(v) : int.parse(v);
          }
        case FieldType.select:
          final v = _vals[f.name] as String?;
          if (v != null) out[f.name] = f.numeric ? int.parse(v) : v;
        case FieldType.multi:
          out[f.name] = (_vals[f.name] as Set<String>).toList();
        case FieldType.checkbox:
          out[f.name] = _vals[f.name] == true;
        case FieldType.date || FieldType.datetime:
          final v = _vals[f.name];
          if (v != null) out[f.name] = v;
      }
    }
    return out;
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    for (final f in widget.fields) {
      if ((f.type == FieldType.date || f.type == FieldType.datetime) && f.required && _vals[f.name] == null) {
        setState(() => _err = '${f.label}: ${ref.read(tProvider)('app.required')}');
        return;
      }
    }
    setState(() {
      _busy = true;
      _err = null;
    });
    try {
      await widget.onSubmit(_body());
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => _err = errorText(e, ref.read(tProvider)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pickDate(FieldSpec f) async {
    final now = DateTime.now();
    final d = await showDatePicker(context: context, firstDate: DateTime(now.year - 1), lastDate: DateTime(now.year + 2), initialDate: now);
    if (d == null) return;
    if (f.type == FieldType.date) {
      setState(() => _vals[f.name] = '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}');
      return;
    }
    if (!mounted) return;
    final tm = await showTimePicker(context: context, initialTime: const TimeOfDay(hour: 10, minute: 0));
    if (tm == null) return;
    // Times are entered as Cairo wall-clock time, sent as UTC ISO.
    setState(() => _vals[f.name] = cairoWallToUtc(d.year, d.month, d.day, tm.hour, tm.minute).toIso8601String());
  }

  Widget _field(FieldSpec f, Translations t) {
    String? req(String? v) => f.required && (v == null || v.trim().isEmpty) ? t('app.required') : null;
    switch (f.type) {
      case FieldType.text || FieldType.textarea || FieldType.tel || FieldType.email:
        return TextFormField(
          controller: _text[f.name],
          decoration: InputDecoration(labelText: f.label),
          maxLines: f.type == FieldType.textarea ? 3 : 1,
          keyboardType: f.type == FieldType.tel ? TextInputType.phone : f.type == FieldType.email ? TextInputType.emailAddress : null,
          validator: req,
        );
      case FieldType.number:
        return TextFormField(
          controller: _text[f.name],
          decoration: InputDecoration(labelText: f.label),
          keyboardType: TextInputType.numberWithOptions(decimal: f.decimal),
          validator: (v) {
            final r = req(v);
            if (r != null) return r;
            if (v != null && v.trim().isNotEmpty && (f.decimal ? double.tryParse(v.trim()) : int.tryParse(v.trim())) == null) return t('common.error');
            return null;
          },
        );
      case FieldType.select:
        return DropdownButtonFormField<String>(
          initialValue: _vals[f.name] as String?,
          isExpanded: true,
          decoration: InputDecoration(labelText: f.label),
          items: [for (final o in f.options) DropdownMenuItem(value: o.value, child: Text(o.label, overflow: TextOverflow.ellipsis))],
          onChanged: (v) => setState(() => _vals[f.name] = v),
        );
      case FieldType.multi:
        final set = _vals[f.name] as Set<String>;
        return InputDecorator(
          decoration: InputDecoration(labelText: f.label),
          child: Wrap(spacing: 6, runSpacing: 6, children: [
            for (final o in f.options)
              FilterChip(
                label: Text(o.label),
                selected: set.contains(o.value),
                onSelected: (s) => setState(() => s ? set.add(o.value) : set.remove(o.value)),
              ),
          ]),
        );
      case FieldType.checkbox:
        return SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(f.label),
          value: _vals[f.name] == true,
          onChanged: (v) => setState(() => _vals[f.name] = v),
        );
      case FieldType.date || FieldType.datetime:
        final v = _vals[f.name] as String?;
        final shown = v == null ? '—' : f.type == FieldType.date ? v : formatDateTime(DateTime.parse(v), t.lang);
        return InkWell(
          onTap: () => _pickDate(f),
          child: InputDecorator(
            decoration: InputDecoration(labelText: f.label, suffixIcon: const Icon(Icons.event)),
            child: Text(shown),
          ),
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: Form(
        key: _form,
        child: ListView(
          shrinkWrap: true,
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
          children: [
            Text(widget.title, style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
            const SizedBox(height: 16),
            for (final f in widget.fields) ...[_field(f, t), const SizedBox(height: 12)],
            if (_err != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_err!, style: TextStyle(color: Theme.of(context).colorScheme.error))),
            FilledButton(
              onPressed: _busy ? null : _submit,
              child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2)) : Text(widget.submitLabel),
            ),
          ],
        ),
      ),
    );
  }
}
