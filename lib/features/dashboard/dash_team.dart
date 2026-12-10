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
import 'schedule_editor.dart';

class DashTeam extends ConsumerWidget {
  const DashTeam({super.key, this.businessId});
  final String? businessId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final team = ref.watch(dashTeamProvider(businessId));
    final svc = ref.watch(dashServicesProvider(businessId)).valueOrNull;
    final svcOpts = [for (final s in asList(svc?['services']).where((s) => s['isActive'] == true)) Opt(asStr(s['id']), loc(s, 'name', lang))];
    final api = ref.read(apiProvider);
    final q = dashQuery(businessId);
    void refresh() => ref.invalidate(dashTeamProvider(businessId));

    List<FieldSpec> fields([Json? b]) => [
          FieldSpec('nameAr', t('dash.nameAr'), FieldType.text, required: true, value: b?['nameAr']),
          FieldSpec('nameEn', t('dash.nameEn'), FieldType.text, required: true, value: b?['nameEn']),
          FieldSpec('bioAr', t('dash.descAr'), FieldType.textarea, nullable: true, value: b?['bioAr']),
          FieldSpec('bioEn', t('dash.descEn'), FieldType.textarea, nullable: true, value: b?['bioEn']),
          FieldSpec('serviceIds', t('dash.assignServices'), FieldType.multi, options: svcOpts, value: b?['serviceIds'] ?? const []),
          if (b != null) FieldSpec('isActive', t('dash.active'), FieldType.checkbox, value: b['isActive']),
        ];

    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(
        icon: const Icon(Icons.person_add_alt),
        label: Text(t('dash.newBarber')),
        onPressed: () async {
          if (await showFormSheet(context, title: t('dash.newBarber'), submitLabel: t('dash.add'), fields: fields(), onSubmit: (b) => api.post('/api/dashboard/barbers', b, q))) refresh();
        },
      ),
      body: AsyncView(
        value: team,
        onRetry: refresh,
        builder: (d) {
          final barbers = asList(d['barbers']);
          if (barbers.isEmpty) return Center(child: EmptyText(t('common.empty')));
          return ListView.separated(
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 96),
            itemCount: barbers.length,
            separatorBuilder: (_, _) => const SizedBox(height: 8),
            itemBuilder: (_, i) {
              final b = barbers[i];
              final daysOff = asList(b['daysOff']);
              return Card(
                clipBehavior: Clip.antiAlias,
                child: ExpansionTile(
                  title: Row(children: [
                    Flexible(child: Text(loc(b, 'name', lang), style: const TextStyle(fontWeight: FontWeight.w700))),
                    if (b['isActive'] != true) const Padding(padding: EdgeInsetsDirectional.only(start: 6), child: Pill('—', color: FadeColors.danger)),
                  ]),
                  subtitle: Text('${(b['serviceIds'] as List).length} ${t('dash.services')}'),
                  childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                  expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Wrap(spacing: 8, children: [
                      OutlinedButton.icon(
                        icon: const Icon(Icons.edit_outlined),
                        label: Text(t('app.edit')),
                        onPressed: () async {
                          if (await showFormSheet(context, title: loc(b, 'name', lang), submitLabel: t('dash.save'), fields: fields(b), onSubmit: (body) => api.patch('/api/dashboard/barbers/${b['id']}', body, q))) refresh();
                        },
                      ),
                      OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(foregroundColor: FadeColors.danger),
                        icon: const Icon(Icons.delete_outline),
                        label: Text(t('dash.delete')),
                        onPressed: () async {
                          if (!await confirmDialog(context, '${t('dash.delete')}?', ok: t('dash.delete'), cancel: t('app.cancel'), danger: true) || !context.mounted) return;
                          await runAction(context, ref, () async {
                            final r = await api.delete('/api/dashboard/barbers/${b['id']}', query: q);
                            if (context.mounted) showSnack(context, r['archived'] == true ? t('dash.archived') : t('dash.deleted'));
                          });
                          refresh();
                        },
                      ),
                    ]),
                    const SizedBox(height: 12),
                    Text(t('dash.schedule'), style: const TextStyle(fontWeight: FontWeight.w700)),
                    ScheduleEditor(
                      hours: asList(b['workingHours']),
                      breaks: asList(b['breaks']),
                      withBreaks: true,
                      onSave: (h, br) async {
                        await api.put('/api/dashboard/barbers/${b['id']}/schedule', {'hours': h, 'breaks': br}, q);
                        refresh();
                      },
                    ),
                    const SizedBox(height: 16),
                    Row(children: [
                      Expanded(child: Text(t('dash.daysOff'), style: const TextStyle(fontWeight: FontWeight.w700))),
                      TextButton.icon(
                        icon: const Icon(Icons.add),
                        label: Text(t('dash.add')),
                        onPressed: () async {
                          if (await showFormSheet(
                            context,
                            title: t('dash.daysOff'),
                            submitLabel: t('dash.add'),
                            fields: [
                              FieldSpec('startAt', t('dash.from'), FieldType.datetime, required: true),
                              FieldSpec('endAt', t('dash.to'), FieldType.datetime, required: true),
                              FieldSpec('reason', t('dash.reason'), FieldType.text),
                            ],
                            onSubmit: (body) => api.post('/api/dashboard/barbers/${b['id']}/days-off', body, q),
                          )) {
                            refresh();
                          }
                        },
                      ),
                    ]),
                    for (final off in daysOff)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        dense: true,
                        title: Text('${formatDateTime(asDate(off['startAt'])!, lang)} → ${formatDateTime(asDate(off['endAt'])!, lang)}'),
                        subtitle: off['reason'] == null ? null : Text(asStr(off['reason'])),
                        trailing: IconButton(
                          icon: const Icon(Icons.delete_outline),
                          onPressed: () async {
                            await runAction(context, ref, () => api.delete('/api/dashboard/days-off/${off['id']}', query: q));
                            refresh();
                          },
                        ),
                      ),
                  ],
                ),
              );
            },
          );
        },
      ),
    );
  }
}
