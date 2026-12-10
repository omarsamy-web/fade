import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../../widgets/form_sheet.dart';
import '../providers.dart';

/// Generic admin read: GET path with query, re-fetched on invalidate.
final _adminGet = FutureProvider.autoDispose.family<Json, (String, String)>((ref, k) {
  final query = Uri.splitQueryString(k.$2);
  return ref.watch(apiProvider).get(k.$1, query: query);
});

/// Platform administration (web: /admin/*). Every action is audited server-side.
class AdminScreen extends ConsumerStatefulWidget {
  const AdminScreen({super.key});
  @override
  ConsumerState<AdminScreen> createState() => _AdminScreenState();
}

class _AdminScreenState extends ConsumerState<AdminScreen> {
  int _i = 0;
  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    final sections = [
      (Icons.dashboard_outlined, t('admin.overview')),
      (Icons.people_outline, t('admin.users')),
      (Icons.storefront_outlined, t('admin.businesses')),
      (Icons.rate_review_outlined, t('admin.moderation')),
      (Icons.local_offer_outlined, t('admin.coupons')),
      (Icons.category_outlined, t('admin.catalog')),
      (Icons.receipt_long_outlined, t('admin.finance')),
      (Icons.history, t('admin.audit')),
    ];
    final body = switch (_i) {
      1 => const _Users(),
      2 => const _Businesses(),
      3 => const _Moderation(),
      4 => const _Coupons(),
      5 => const _Catalog(),
      6 => const _Finance(),
      7 => const _Audit(),
      _ => const _Overview(),
    };
    return Scaffold(
      appBar: AppBar(title: Text(sections[_i].$2)),
      drawer: NavigationDrawer(
        selectedIndex: _i,
        onDestinationSelected: (i) {
          setState(() => _i = i);
          Navigator.pop(context);
        },
        children: [
          Padding(padding: const EdgeInsets.fromLTRB(28, 20, 16, 10), child: Text(t('admin.title'), style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800))),
          for (final s in sections) NavigationDrawerDestination(icon: Icon(s.$1), label: Text(s.$2)),
        ],
      ),
      body: body,
    );
  }
}

Future<void> _mutate(BuildContext context, WidgetRef ref, Future<Object?> Function(Api api) fn, (String, String) key) async {
  final t = ref.read(tProvider);
  await runAction(context, ref, () async => fn(ref.read(apiProvider)), success: t('dash.saved'));
  ref.invalidate(_adminGet(key));
}

class _Overview extends ConsumerWidget {
  const _Overview();
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    const key = ('/api/admin/stats', '');
    final s = ref.watch(_adminGet(key));
    return AsyncView(
      value: s,
      onRetry: () => ref.invalidate(_adminGet(key)),
      builder: (d) {
        Widget stat(String l, String v) => Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
                  Text(l, style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant, fontSize: 13)),
                  FittedBox(child: Text(v, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800))),
                ]),
              ),
            );
        return RefreshIndicator(
          onRefresh: () => ref.refresh(_adminGet(key).future),
          child: ListView(padding: const EdgeInsets.all(12), children: [
            GridView.count(
              crossAxisCount: 2,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              childAspectRatio: 1.7,
              children: [
                stat(t('admin.customers'), '${d['customers']}'),
                stat(t('admin.shops'), '${d['shops']}'),
                stat(t('admin.pendingShops'), '${d['pendingShops']}'),
                stat(t('admin.bookings'), '${d['bookings']} / ${d['completedBookings']}'),
                stat(t('admin.platformRevenue'), formatEGP(asNum(d['platformRevenue']) ?? 0, lang)),
                stat(t('admin.gross'), formatEGP(asNum(d['grossVolume']) ?? 0, lang)),
                stat(t('admin.openComplaints'), '${d['openComplaints']}'),
                stat(t('admin.reportedReviews'), '${d['reportedReviews']}'),
              ],
            ),
            const SizedBox(height: 12),
            PanelCard(
              title: t('admin.commission'),
              trailing: IconButton(
                icon: const Icon(Icons.edit_outlined),
                onPressed: () async {
                  if (await showFormSheet(context, title: t('admin.commission'), submitLabel: t('dash.save'), fields: [
                    FieldSpec('commissionPercent', t('admin.commission'), FieldType.number, decimal: true, required: true, value: asNum(d['commissionPercent'])),
                  ], onSubmit: (b) => ref.read(apiProvider).put('/api/admin/settings', b))) {
                    ref.invalidate(_adminGet(key));
                  }
                },
              ),
              child: Text('${d['commissionPercent']}%', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
            ),
          ]),
        );
      },
    );
  }
}

class _Users extends ConsumerStatefulWidget {
  const _Users();
  @override
  ConsumerState<_Users> createState() => _UsersState();
}

class _UsersState extends ConsumerState<_Users> {
  String _q = '';
  String? _role;
  int _page = 1;
  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    final key = ('/api/admin/users', Uri(queryParameters: {'q': _q, 'role': _role ?? '', 'page': '$_page'}).query);
    final data = ref.watch(_adminGet(key));
    return Column(children: [
      Padding(
        padding: const EdgeInsets.all(12),
        child: Row(children: [
          Expanded(child: TextField(decoration: InputDecoration(hintText: t('admin.search'), prefixIcon: const Icon(Icons.search), isDense: true), onSubmitted: (v) => setState(() {
                _q = v.trim();
                _page = 1;
              }))),
          const SizedBox(width: 8),
          DropdownButton<String>(
            value: _role,
            hint: Text(t('admin.allRoles')),
            items: [DropdownMenuItem(value: null, child: Text(t('admin.allRoles'))), for (final r in ['CUSTOMER', 'OWNER', 'BARBER', 'ADMIN']) DropdownMenuItem(value: r, child: Text(r))],
            onChanged: (v) => setState(() {
              _role = v;
              _page = 1;
            }),
          ),
        ]),
      ),
      Expanded(
        child: AsyncView(
          value: data,
          onRetry: () => ref.invalidate(_adminGet(key)),
          builder: (d) => _Paged(
            page: _page,
            total: asInt(d['total']),
            pageSize: asInt(d['pageSize'], 20),
            onPage: (p) => setState(() => _page = p),
            children: [
              for (final u in asList(d['items']))
                ListTile(
                  title: Text(asStr(u['name'])),
                  subtitle: Text([u['email'], u['phone'], u['role']].whereType<String>().join(' · '), textDirection: TextDirection.ltr),
                  trailing: u['role'] == 'ADMIN'
                      ? null
                      : TextButton(
                          style: TextButton.styleFrom(foregroundColor: u['status'] == 'ACTIVE' ? FadeColors.danger : FadeColors.success),
                          onPressed: () => _mutate(context, ref, (api) => api.patch('/api/admin/users/${u['id']}', {'status': u['status'] == 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'}), key),
                          child: Text(u['status'] == 'ACTIVE' ? t('admin.suspend') : t('admin.activate')),
                        ),
                ),
            ],
          ),
        ),
      ),
    ]);
  }
}

class _Businesses extends ConsumerStatefulWidget {
  const _Businesses();
  @override
  ConsumerState<_Businesses> createState() => _BusinessesState();
}

class _BusinessesState extends ConsumerState<_Businesses> {
  String? _v = 'PENDING';
  int _page = 1;
  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final key = ('/api/admin/businesses', Uri(queryParameters: {'verification': _v ?? '', 'page': '$_page'}).query);
    final data = ref.watch(_adminGet(key));
    Future<void> act(Json b, String action) async {
      String? note;
      if (action == 'reject') {
        final c = TextEditingController();
        final ok = await showDialog<bool>(
          context: context,
          builder: (dc) => AlertDialog(
            title: Text(t('admin.reject')),
            content: TextField(controller: c, decoration: InputDecoration(labelText: t('admin.note'))),
            actions: [TextButton(onPressed: () => Navigator.pop(dc, false), child: Text(t('app.cancel'))), FilledButton(onPressed: () => Navigator.pop(dc, true), child: Text(t('admin.reject')))],
          ),
        );
        note = c.text.trim();
        c.dispose();
        if (ok != true) return;
      }
      if (!context.mounted) return;
      await _mutate(context, ref, (api) => api.patch('/api/admin/businesses/${b['id']}', {'action': action, if (note != null && note.isNotEmpty) 'note': note}), key);
    }

    return Column(children: [
      Padding(
        padding: const EdgeInsets.all(12),
        child: SegmentedButton<String?>(
          segments: [
            ButtonSegment(value: 'PENDING', label: Text(t('admin.pending'))),
            ButtonSegment(value: 'APPROVED', label: Text(t('admin.approved'))),
            ButtonSegment(value: 'REJECTED', label: Text(t('admin.rejected'))),
          ],
          selected: {_v},
          onSelectionChanged: (s) => setState(() {
            _v = s.first;
            _page = 1;
          }),
        ),
      ),
      Expanded(
        child: AsyncView(
          value: data,
          onRetry: () => ref.invalidate(_adminGet(key)),
          builder: (d) => _Paged(
            page: _page,
            total: asInt(d['total']),
            pageSize: asInt(d['pageSize'], 20),
            onPage: (p) => setState(() => _page = p),
            children: [
              for (final b in asList(d['items']))
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
                  child: PanelCard(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      Row(children: [
                        Expanded(child: Text(loc(b, 'name', lang), style: const TextStyle(fontWeight: FontWeight.w800))),
                        Pill(asStr(b['verification']), color: statusColor(asStr(b['verification']))),
                        if (b['isActive'] != true) const Padding(padding: EdgeInsetsDirectional.only(start: 4), child: Pill('OFF', color: FadeColors.danger)),
                      ]),
                      Text('${t('admin.owner')}: ${asStr(asMap(b['owner'])['name'])} · ${asStr(asMap(b['owner'])['email'] ?? asMap(b['owner'])['phone'])}'),
                      Text('${asStr(asMap(b['location'])['address'])} · ${loc(asMap(asMap(b['location'])['area']), 'name', lang)}'),
                      if (asMap(b['verificationDoc'])['note'] != null) Text('${t('admin.note')}: ${asMap(b['verificationDoc'])['note']}'),
                      const SizedBox(height: 8),
                      Wrap(spacing: 8, runSpacing: 8, children: [
                        if (b['verification'] != 'APPROVED') FilledButton(onPressed: () => act(b, 'approve'), child: Text(t('admin.approve'))),
                        if (b['verification'] != 'REJECTED') OutlinedButton(onPressed: () => act(b, 'reject'), child: Text(t('admin.reject'))),
                        OutlinedButton(onPressed: () => act(b, b['isActive'] == true ? 'suspend' : 'activate'), child: Text(b['isActive'] == true ? t('admin.suspend') : t('admin.activate'))),
                        TextButton(onPressed: () => context.push('/dashboard?businessId=${b['id']}'), child: Text(t('app.manageBusiness'))),
                      ]),
                    ]),
                  ),
                ),
            ],
          ),
        ),
      ),
    ]);
  }
}

class _Moderation extends ConsumerStatefulWidget {
  const _Moderation();
  @override
  ConsumerState<_Moderation> createState() => _ModerationState();
}

class _ModerationState extends ConsumerState<_Moderation> {
  bool _reported = true;
  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    final rKey = ('/api/admin/reviews', _reported ? 'reported=1' : '');
    const cKey = ('/api/admin/complaints', '');
    final reviews = ref.watch(_adminGet(rKey));
    final complaints = ref.watch(_adminGet(cKey));
    return DefaultTabController(
      length: 2,
      child: Column(children: [
        TabBar(tabs: [Tab(text: t('shop.reviews')), Tab(text: t('admin.complaints'))]),
        Expanded(
          child: TabBarView(children: [
            Column(children: [
              SwitchListTile(title: Text(t('admin.reportedOnly')), value: _reported, onChanged: (v) => setState(() => _reported = v)),
              Expanded(
                child: AsyncView(
                  value: reviews,
                  onRetry: () => ref.invalidate(_adminGet(rKey)),
                  builder: (d) => ListView(children: [
                    for (final r in asList(d['items']))
                      ListTile(
                        title: Row(children: [Stars(asInt(r['rating']), size: 14), const SizedBox(width: 6), Flexible(child: Text('${asStr(asMap(r['user'])['name'])} → ${asStr(asMap(r['business'])['nameEn'])}', overflow: TextOverflow.ellipsis))]),
                        subtitle: Text([
                          if (r['comment'] != null) asStr(r['comment']),
                          if (asList(r['reports']).isNotEmpty) '${t('admin.reports')}: ${asList(r['reports']).map((x) => asStr(x['reason'])).join(' | ')}',
                        ].join('\n')),
                        trailing: TextButton(
                          onPressed: () => _mutate(context, ref, (api) => api.patch('/api/admin/reviews/${r['id']}', {'isHidden': r['isHidden'] != true}), rKey),
                          child: Text(r['isHidden'] == true ? t('admin.unhide') : t('admin.hide')),
                        ),
                      ),
                    if (asList(d['items']).isEmpty) Padding(padding: const EdgeInsets.all(24), child: Center(child: EmptyText(t('common.empty')))),
                  ]),
                ),
              ),
            ]),
            AsyncView(
              value: complaints,
              onRetry: () => ref.invalidate(_adminGet(cKey)),
              builder: (d) => ListView(children: [
                for (final c in asList(d['items']))
                  ListTile(
                    title: Text(asStr(c['subject']), style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text('${asStr(c['body'])}\n${asStr(asMap(c['user'])['name'])}${c['business'] != null ? ' → ${asMap(c['business'])['nameEn']}' : ''} · ${formatDateTime(asDate(c['createdAt'])!, t.lang)}'),
                    isThreeLine: true,
                    trailing: DropdownButton<String>(
                      value: asStr(c['status']),
                      underline: const SizedBox(),
                      items: [for (final s in ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED']) DropdownMenuItem(value: s, child: Text(t('admin.status.$s'), style: const TextStyle(fontSize: 12)))],
                      onChanged: (v) => _mutate(context, ref, (api) => api.patch('/api/admin/complaints/${c['id']}', {'status': v}), cKey),
                    ),
                  ),
                if (asList(d['items']).isEmpty) Padding(padding: const EdgeInsets.all(24), child: Center(child: EmptyText(t('common.empty')))),
              ]),
            ),
          ]),
        ),
      ]),
    );
  }
}

class _Coupons extends ConsumerWidget {
  const _Coupons();
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    const key = ('/api/admin/coupons', '');
    final data = ref.watch(_adminGet(key));
    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(
        icon: const Icon(Icons.add),
        label: Text(t('admin.newCoupon')),
        onPressed: () async {
          if (await showFormSheet(context, title: t('admin.newCoupon'), submitLabel: t('dash.add'), fields: [
            FieldSpec('code', t('admin.code'), FieldType.text, required: true),
            FieldSpec('kind', t('admin.type'), FieldType.select, options: [Opt('PERCENT', t('admin.percent')), Opt('FIXED', t('admin.fixed'))]),
            FieldSpec('value', t('admin.value'), FieldType.number, decimal: true, required: true),
            FieldSpec('maxUses', t('admin.maxUses'), FieldType.number, nullable: true),
            FieldSpec('startsAt', t('admin.starts'), FieldType.datetime),
            FieldSpec('endsAt', t('admin.ends'), FieldType.datetime),
          ], onSubmit: (b) => ref.read(apiProvider).post('/api/admin/coupons', b))) {
            ref.invalidate(_adminGet(key));
          }
        },
      ),
      body: AsyncView(
        value: data,
        onRetry: () => ref.invalidate(_adminGet(key)),
        builder: (d) => ListView(padding: const EdgeInsets.only(bottom: 96), children: [
          for (final c in asList(d['items']))
            ListTile(
              title: Text(asStr(c['code']), style: const TextStyle(fontWeight: FontWeight.w800), textDirection: TextDirection.ltr),
              subtitle: Text([
                c['kind'] == 'PERCENT' ? '${c['value']}%' : formatEGP(asNum(c['value']) ?? 0, lang),
                '${t('admin.used')}: ${c['usedCount']}${c['maxUses'] != null ? '/${c['maxUses']}' : ''}',
                if (c['endsAt'] != null) '${t('admin.ends')}: ${formatDate(asDate(c['endsAt'])!, lang)}',
              ].join(' · ')),
              trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                Switch(value: c['isActive'] == true, onChanged: (v) => _mutate(context, ref, (api) => api.patch('/api/admin/coupons/${c['id']}', {'isActive': v}), key)),
                IconButton(icon: const Icon(Icons.delete_outline), onPressed: () => _mutate(context, ref, (api) => api.delete('/api/admin/coupons/${c['id']}'), key)),
              ]),
            ),
          if (asList(d['items']).isEmpty) Padding(padding: const EdgeInsets.all(24), child: Center(child: EmptyText(t('common.empty')))),
        ]),
      ),
    );
  }
}

class _Catalog extends ConsumerWidget {
  const _Catalog();
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final meta = ref.watch(metaProvider);
    final api = ref.read(apiProvider);
    Future<void> run(Future<Object?> Function() f) async {
      await runAction(context, ref, () async => f(), success: t('dash.saved'));
      ref.invalidate(metaProvider);
    }

    return AsyncView(
      value: meta,
      onRetry: () => ref.invalidate(metaProvider),
      builder: (m) {
        final govs = asList(m['governorates']), cities = asList(m['cities']), areas = asList(m['areas']), cats = asList(m['categories']);
        Widget section(String title, List<Json> rows, String kind, {List<Json>? parents}) => PanelCard(
              title: title,
              trailing: IconButton(
                icon: const Icon(Icons.add),
                onPressed: () async {
                  final fields = [
                    FieldSpec('slug', t('admin.slug'), FieldType.text, required: true),
                    FieldSpec('nameAr', t('dash.nameAr'), FieldType.text, required: true),
                    FieldSpec('nameEn', t('dash.nameEn'), FieldType.text, required: true),
                    if (parents != null) FieldSpec('parentId', t('admin.parent'), FieldType.select, options: [for (final p in parents) Opt(asStr(p['id']), loc(p, 'name', lang))]),
                  ];
                  await showFormSheet(context, title: title, submitLabel: t('dash.add'), fields: fields, onSubmit: (b) async {
                    kind == 'category' ? await api.post('/api/admin/categories', b) : await api.post('/api/admin/locations', {...b, 'kind': kind});
                  });
                  ref.invalidate(metaProvider);
                },
              ),
              child: Wrap(spacing: 6, runSpacing: 6, children: [
                for (final r in rows)
                  InputChip(
                    label: Text(loc(r, 'name', lang)),
                    onDeleted: () => run(() => kind == 'category' ? api.delete('/api/admin/categories/${r['id']}') : api.delete('/api/admin/locations/$kind/${r['id']}')),
                  ),
              ]),
            );
        return ListView(padding: const EdgeInsets.all(12), children: [
          section(t('admin.category'), cats, 'category'),
          const SizedBox(height: 12),
          section(t('admin.governorates'), govs, 'governorate'),
          const SizedBox(height: 12),
          section(t('admin.cities'), cities, 'city', parents: govs),
          const SizedBox(height: 12),
          section(t('admin.areas'), areas, 'area', parents: cities),
        ]);
      },
    );
  }
}

class _Finance extends ConsumerStatefulWidget {
  const _Finance();
  @override
  ConsumerState<_Finance> createState() => _FinanceState();
}

class _FinanceState extends ConsumerState<_Finance> {
  int _page = 1;
  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final key = ('/api/admin/transactions', 'page=$_page');
    final data = ref.watch(_adminGet(key));
    return AsyncView(
      value: data,
      onRetry: () => ref.invalidate(_adminGet(key)),
      builder: (d) => _Paged(page: _page, hasNext: asList(d['items']).length >= 20, onPage: (p) => setState(() => _page = p), children: [
        for (final x in asList(d['items']))
          ListTile(
            title: Text('${x['type']} · ${formatEGP(asNum(x['amount']) ?? 0, lang)}', style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Text('${asStr(asMap(asMap(asMap(x['payment'])['appointment'])['business'])['nameEn'])} · ${asMap(x['payment'])['method']} · ${asMap(x['payment'])['status']}\n${formatDateTime(asDate(x['createdAt'])!, lang)}'),
            isThreeLine: true,
          ),
      ]),
    );
  }
}

class _Audit extends ConsumerStatefulWidget {
  const _Audit();
  @override
  ConsumerState<_Audit> createState() => _AuditState();
}

class _AuditState extends ConsumerState<_Audit> {
  int _page = 1;
  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    final key = ('/api/admin/audit', 'page=$_page');
    final data = ref.watch(_adminGet(key));
    return AsyncView(
      value: data,
      onRetry: () => ref.invalidate(_adminGet(key)),
      builder: (d) => _Paged(page: _page, hasNext: asList(d['items']).length >= 20, onPage: (p) => setState(() => _page = p), children: [
        for (final x in asList(d['items']))
          ListTile(
            dense: true,
            title: Text(asStr(x['action']), style: const TextStyle(fontWeight: FontWeight.w700), textDirection: TextDirection.ltr),
            subtitle: Text('${asStr(asMap(x['actor'])['name'], 'system')} · ${x['entity']} ${x['entityId'] ?? ''}\n${formatDateTime(asDate(x['createdAt'])!, t.lang)}', textDirection: TextDirection.ltr),
            isThreeLine: true,
          ),
      ]),
    );
  }
}

/// List with prev/next paging (total known → page count; otherwise "full page means more").
class _Paged extends ConsumerWidget {
  const _Paged({required this.page, required this.onPage, required this.children, this.total, this.pageSize = 20, this.hasNext});
  final int page;
  final int? total;
  final int pageSize;
  final bool? hasNext;
  final ValueChanged<int> onPage;
  final List<Widget> children;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final pages = total == null ? null : (total! / pageSize).ceil().clamp(1, 9999);
    final next = hasNext ?? (pages != null && page < pages);
    return ListView(children: [
      ...children,
      if (children.isEmpty) Padding(padding: const EdgeInsets.all(24), child: Center(child: EmptyText(t('common.empty')))),
      Padding(
        padding: const EdgeInsets.all(12),
        child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          TextButton(onPressed: page > 1 ? () => onPage(page - 1) : null, child: Text(t('admin.prev'))),
          Text(pages == null ? '$page' : '$page / $pages'),
          TextButton(onPressed: next ? () => onPage(page + 1) : null, child: Text(t('admin.next'))),
        ]),
      ),
    ]);
  }
}
