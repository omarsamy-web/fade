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

class DashServices extends ConsumerWidget {
  const DashServices({super.key, this.businessId});
  final String? businessId;

  List<FieldSpec> _fields(Translations t, List<Json> cats, [Json? s]) => [
        FieldSpec('categoryId', t('dash.category'), FieldType.select, value: s?['categoryId'], options: [for (final c in cats) Opt(asStr(c['id']), loc(c, 'name', t.lang))]),
        FieldSpec('nameAr', t('dash.nameAr'), FieldType.text, required: true, value: s?['nameAr']),
        FieldSpec('nameEn', t('dash.nameEn'), FieldType.text, required: true, value: s?['nameEn']),
        FieldSpec('durationMin', t('dash.duration'), FieldType.number, required: true, value: s?['durationMin'] ?? 30),
        FieldSpec('price', t('dash.price'), FieldType.number, required: true, decimal: true, value: asNum(s?['price'])),
        FieldSpec('discountPrice', t('dash.discount'), FieldType.number, nullable: true, decimal: true, value: asNum(s?['discountPrice'])),
        FieldSpec('descriptionAr', t('dash.descAr'), FieldType.textarea, nullable: true, value: s?['descriptionAr']),
        FieldSpec('descriptionEn', t('dash.descEn'), FieldType.textarea, nullable: true, value: s?['descriptionEn']),
        if (s != null) FieldSpec('isActive', t('dash.active'), FieldType.checkbox, value: s['isActive']),
      ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final data = ref.watch(dashServicesProvider(businessId));
    final api = ref.read(apiProvider);
    final q = dashQuery(businessId);
    void refresh() => ref.invalidate(dashServicesProvider(businessId));
    return Scaffold(
      floatingActionButton: data.hasValue
          ? FloatingActionButton.extended(
              icon: const Icon(Icons.add),
              label: Text(t('dash.newService')),
              onPressed: () async {
                if (await showFormSheet(context, title: t('dash.newService'), submitLabel: t('dash.add'), fields: _fields(t, asList(data.value!['categories'])), onSubmit: (b) => api.post('/api/dashboard/services', b, q))) refresh();
              },
            )
          : null,
      body: AsyncView(
        value: data,
        onRetry: refresh,
        builder: (d) {
          final services = asList(d['services']);
          final cats = asList(d['categories']);
          if (services.isEmpty) return Center(child: EmptyText(t('common.empty')));
          return RefreshIndicator(
            onRefresh: () => ref.refresh(dashServicesProvider(businessId).future),
            child: ListView.separated(
              padding: const EdgeInsets.fromLTRB(12, 12, 12, 96),
              itemCount: services.length,
              separatorBuilder: (_, _) => const SizedBox(height: 8),
              itemBuilder: (_, i) {
                final s = services[i];
                final discount = asNum(s['discountPrice']);
                return Card(
                  child: ListTile(
                    title: Row(children: [
                      Flexible(child: Text(loc(s, 'name', lang), style: const TextStyle(fontWeight: FontWeight.w700))),
                      const SizedBox(width: 6),
                      if (s['isActive'] != true) const Pill('—', color: FadeColors.danger),
                    ]),
                    subtitle: Text('${loc(s['category'], 'name', lang)} · ${asInt(s['durationMin'])} ${t('shop.min')} · ${discount != null ? '${formatEGP(discount, lang)} (${formatEGP(asNum(s['price'])!, lang)})' : formatEGP(asNum(s['price']) ?? 0, lang)}'),
                    trailing: PopupMenuButton<String>(
                      onSelected: (v) async {
                        if (v == 'edit') {
                          if (await showFormSheet(context, title: loc(s, 'name', lang), submitLabel: t('dash.save'), fields: _fields(t, cats, s), onSubmit: (b) => api.patch('/api/dashboard/services/${s['id']}', b, q))) refresh();
                        } else if (context.mounted && await confirmDialog(context, '${t('dash.delete')}?', ok: t('dash.delete'), cancel: t('app.cancel'), danger: true)) {
                          if (!context.mounted) return;
                          await runAction(context, ref, () async {
                            final r = await api.delete('/api/dashboard/services/${s['id']}', query: q);
                            if (context.mounted) showSnack(context, r['archived'] == true ? t('dash.archived') : t('dash.deleted'));
                          });
                          refresh();
                        }
                      },
                      itemBuilder: (_) => [PopupMenuItem(value: 'edit', child: Text(t('app.edit'))), PopupMenuItem(value: 'delete', child: Text(t('dash.delete')))],
                    ),
                  ),
                );
              },
            ),
          );
        },
      ),
    );
  }
}
