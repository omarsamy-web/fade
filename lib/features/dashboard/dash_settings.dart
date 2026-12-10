import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/api.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../widgets/common.dart';
import '../../widgets/form_sheet.dart';
import '../providers.dart';
import 'dash_data.dart';
import 'schedule_editor.dart';

class DashSettings extends ConsumerWidget {
  const DashSettings({super.key, this.businessId});
  final String? businessId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final data = ref.watch(dashBusinessProvider(businessId));
    final meta = ref.watch(metaProvider).valueOrNull;
    final api = ref.read(apiProvider);
    final q = dashQuery(businessId);
    void refresh() {
      ref.invalidate(dashBusinessProvider(businessId));
      ref.invalidate(dashOverviewProvider(businessId));
    }

    Future<void> upload(String kind) async {
      final img = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 2000, imageQuality: 85);
      if (img == null || !context.mounted) return;
      await runAction(context, ref, () => api.upload('/api/dashboard/images', filePath: img.path, fields: {'kind': kind}, query: q), success: t('dash.saved'));
      refresh();
    }

    return AsyncView(
      value: data,
      onRetry: refresh,
      builder: (d) {
        final b = asMap(d['business']);
        final l = asMap(d['location']);
        final holidays = asList(d['holidays']);
        final images = asList(d['images']);
        final areaOpts = [for (final a in asList(meta?['areas'])) Opt(asStr(a['id']), '${loc(a, 'name', lang)} — ${loc(a['city'], 'name', lang)}')];
        return ListView(padding: const EdgeInsets.all(12), children: [
          PanelCard(
            title: t('dash.businessInfo'),
            trailing: IconButton(
              icon: const Icon(Icons.edit_outlined),
              onPressed: () async {
                if (await showFormSheet(context, title: t('dash.businessInfo'), submitLabel: t('dash.save'), fields: [
                  FieldSpec('nameAr', t('dash.nameAr'), FieldType.text, required: true, value: b['nameAr']),
                  FieldSpec('nameEn', t('dash.nameEn'), FieldType.text, required: true, value: b['nameEn']),
                  FieldSpec('descriptionAr', t('dash.descAr'), FieldType.textarea, nullable: true, value: b['descriptionAr']),
                  FieldSpec('descriptionEn', t('dash.descEn'), FieldType.textarea, nullable: true, value: b['descriptionEn']),
                  FieldSpec('phone', t('dash.phone'), FieldType.tel, required: true, value: b['phone']),
                  FieldSpec('whatsapp', t('dash.whatsapp'), FieldType.tel, nullable: true, value: b['whatsapp']),
                  FieldSpec('address', t('dash.address'), FieldType.text, required: true, value: l['address']),
                  if (areaOpts.isNotEmpty) FieldSpec('areaId', t('dash.area'), FieldType.select, value: l['areaId'], options: areaOpts),
                  FieldSpec('lat', 'Lat', FieldType.number, nullable: true, decimal: true, value: asNum(l['lat'])),
                  FieldSpec('lng', 'Lng', FieldType.number, nullable: true, decimal: true, value: asNum(l['lng'])),
                ], onSubmit: (body) => api.patch('/api/dashboard/business', body, q))) {
                  refresh();
                }
              },
            ),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(loc(b, 'name', lang), style: const TextStyle(fontWeight: FontWeight.w700)),
              Text(asStr(b['phone']), textDirection: TextDirection.ltr),
              Text(asStr(l['address'])),
            ]),
          ),
          const SizedBox(height: 12),
          PanelCard(
            title: t('dash.policies'),
            trailing: IconButton(
              icon: const Icon(Icons.edit_outlined),
              onPressed: () async {
                if (await showFormSheet(context, title: t('dash.policies'), submitLabel: t('dash.save'), fields: [
                  FieldSpec('slotStepMinutes', t('dash.slotStep'), FieldType.select, numeric: true, value: '${b['slotStepMinutes']}', options: [for (final n in [5, 10, 15, 20, 30, 60]) Opt('$n', '$n')]),
                  FieldSpec('minNoticeMinutes', t('dash.minNotice'), FieldType.number, required: true, value: b['minNoticeMinutes']),
                  FieldSpec('maxAdvanceDays', t('dash.maxAdvance'), FieldType.number, required: true, value: b['maxAdvanceDays']),
                  FieldSpec('cancelWindowHours', t('dash.cancelWindow'), FieldType.number, required: true, value: b['cancelWindowHours']),
                  FieldSpec('autoConfirm', t('dash.autoConfirm'), FieldType.checkbox, value: b['autoConfirm']),
                  FieldSpec('isActive', t('dash.accepting'), FieldType.checkbox, value: b['isActive']),
                  FieldSpec('acceptsOnlinePayment', t('dash.acceptsOnline'), FieldType.checkbox, value: b['acceptsOnlinePayment']),
                ], onSubmit: (body) => api.patch('/api/dashboard/business', body, q))) {
                  refresh();
                }
              },
            ),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${t('dash.slotStep')}: ${b['slotStepMinutes']}'),
              Text('${t('dash.minNotice')}: ${b['minNoticeMinutes']}'),
              Text('${t('dash.maxAdvance')}: ${b['maxAdvanceDays']}'),
              Text('${t('dash.cancelWindow')}: ${b['cancelWindowHours']}'),
              Text('${t('dash.autoConfirm')}: ${b['autoConfirm'] == true ? '✓' : '✗'} · ${t('dash.accepting')}: ${b['isActive'] == true ? '✓' : '✗'} · ${t('dash.acceptsOnline')}: ${b['acceptsOnlinePayment'] == true ? '✓' : '✗'}'),
            ]),
          ),
          const SizedBox(height: 12),
          PanelCard(
            title: t('dash.hours'),
            child: ScheduleEditor(
              key: ValueKey(d['hours'].toString()),
              hours: asList(d['hours']),
              onSave: (h, _) async {
                await api.put('/api/dashboard/business/hours', {'hours': h}, q);
                refresh();
              },
            ),
          ),
          const SizedBox(height: 12),
          PanelCard(
            title: t('dash.holidays'),
            trailing: IconButton(
              icon: const Icon(Icons.add),
              onPressed: () async {
                if (await showFormSheet(context, title: t('dash.holidays'), submitLabel: t('dash.add'), fields: [
                  FieldSpec('date', t('dash.date'), FieldType.date, required: true),
                  FieldSpec('reason', t('dash.reason'), FieldType.text),
                ], onSubmit: (body) => api.post('/api/dashboard/holidays', body, q))) {
                  refresh();
                }
              },
            ),
            child: holidays.isEmpty
                ? EmptyText(t('dash.none'))
                : Column(children: [
                    for (final h in holidays)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(asStr(h['date']).substring(0, 10), textDirection: TextDirection.ltr),
                        subtitle: h['reason'] == null ? null : Text(asStr(h['reason'])),
                        trailing: IconButton(
                          icon: const Icon(Icons.delete_outline),
                          onPressed: () async {
                            await runAction(context, ref, () => api.delete('/api/dashboard/holidays/${h['id']}', query: q));
                            refresh();
                          },
                        ),
                      ),
                  ]),
          ),
          const SizedBox(height: 12),
          PanelCard(
            title: t('dash.images'),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(children: [
                Expanded(child: _ImageSlot(label: t('dash.logo'), url: b['logoUrl'] as String?, onUpload: () => upload('logo'))),
                const SizedBox(width: 8),
                Expanded(flex: 2, child: _ImageSlot(label: t('dash.cover'), url: b['coverUrl'] as String?, onUpload: () => upload('cover'))),
              ]),
              const SizedBox(height: 12),
              Row(children: [
                Expanded(child: Text('${t('dash.gallery')} (${images.length}/12)', style: const TextStyle(fontWeight: FontWeight.w600))),
                TextButton.icon(onPressed: images.length >= 12 ? null : () => upload('gallery'), icon: const Icon(Icons.add_photo_alternate_outlined), label: Text(t('dash.upload'))),
              ]),
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final im in images)
                  Stack(children: [
                    ClipRRect(borderRadius: BorderRadius.circular(10), child: NetImage(im['url'] as String, width: 92, height: 92)),
                    PositionedDirectional(
                      top: 0,
                      end: 0,
                      child: IconButton.filledTonal(
                        visualDensity: VisualDensity.compact,
                        icon: const Icon(Icons.close, size: 16),
                        onPressed: () async {
                          await runAction(context, ref, () => api.delete('/api/dashboard/images/${im['id']}', query: q));
                          refresh();
                        },
                      ),
                    ),
                  ]),
              ]),
            ]),
          ),
          const SizedBox(height: 12),
          PanelCard(title: t('dash.notifSettings'), child: Text(t('dash.notifSoon'))),
          const SizedBox(height: 24),
        ]);
      },
    );
  }
}

class _ImageSlot extends StatelessWidget {
  const _ImageSlot({required this.label, required this.url, required this.onUpload});
  final String label;
  final String? url;
  final VoidCallback onUpload;
  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onUpload,
        borderRadius: BorderRadius.circular(12),
        child: Container(
          height: 92,
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(12), border: Border.all(color: Theme.of(context).colorScheme.outline)),
          clipBehavior: Clip.antiAlias,
          child: Stack(fit: StackFit.expand, children: [
            if (url != null) NetImage(url),
            Align(
              alignment: Alignment.bottomCenter,
              child: Container(
                width: double.infinity,
                color: Colors.black45,
                padding: const EdgeInsets.all(4),
                child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [const Icon(Icons.upload, color: Colors.white, size: 16), const SizedBox(width: 4), Text(label, style: const TextStyle(color: Colors.white, fontSize: 12))]),
              ),
            ),
          ]),
        ),
      );
}
