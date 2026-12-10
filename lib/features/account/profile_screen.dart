import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app.dart';
import '../../core/api.dart';
import '../../core/auth.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../core/phone.dart';
import '../../widgets/common.dart';
import '../../widgets/form_sheet.dart';
import '../providers.dart';

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  Future<void> _setLang(WidgetRef ref, String lang) async {
    ref.read(localeProvider.notifier).state = Locale(lang);
    await ref.read(prefsProvider).setString('lang', lang);
    // Notification copy (WhatsApp/SMS) follows the user's server-side locale.
    final u = ref.read(userProvider);
    if (u != null) {
      try {
        await ref.read(apiProvider).patch('/api/account/profile', {'name': u.name, 'locale': lang});
      } catch (_) {/* non-critical */}
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final user = ref.watch(userProvider);
    final acc = ref.watch(accountProvider);
    final lang = ref.watch(localeProvider).languageCode;
    final mode = ref.watch(themeModeProvider);
    final savedPhone = asMap(acc.valueOrNull?['profile'])['savedPhone'] as String?;
    final unread = asList(acc.valueOrNull?['notifications']).where((n) => n['readAt'] == null && (n['channel'] ?? 'IN_APP') == 'IN_APP').length;

    return Scaffold(
      appBar: AppBar(title: Text(t('account.title'))),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        PanelCard(
          child: user == null
              ? Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Text(t('app.signInPrompt')),
                  const SizedBox(height: 12),
                  FilledButton(onPressed: () => context.push('/login?next=/profile'), child: Text(t('nav.signIn'))),
                  TextButton(onPressed: () => context.push('/register'), child: Text(t('nav.register'))),
                ])
              : Row(children: [
                  CircleAvatar(radius: 28, child: Text(user.name.characters.firstOrNull ?? '?', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800))),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(user.name, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
                      if (user.email != null) Text(user.email!, textDirection: TextDirection.ltr),
                      if ((savedPhone ?? user.phone) != null) Text((savedPhone ?? user.phone)!, textDirection: TextDirection.ltr),
                    ]),
                  ),
                  IconButton(
                    tooltip: t('app.edit'),
                    icon: const Icon(Icons.edit_outlined),
                    onPressed: () => showFormSheet(
                      context,
                      title: t('account.profile'),
                      submitLabel: t('account.save'),
                      fields: [
                        FieldSpec('name', t('auth.name'), FieldType.text, value: user.name, required: true),
                        FieldSpec('savedPhone', t('auth.phone'), FieldType.tel, value: savedPhone ?? user.phone, nullable: true),
                      ],
                      onSubmit: (body) async {
                        final p = body['savedPhone'] as String?;
                        if (p != null && !isEgyptPhone(p)) throw ApiException('VALIDATION', detail: 'Invalid Egyptian phone number');
                        await ref.read(apiProvider).patch('/api/account/profile', body);
                        await ref.read(authProvider.notifier).refresh();
                        ref.invalidate(accountProvider);
                      },
                    ),
                  ),
                ]),
        ),
        const SizedBox(height: 12),
        Card(
          child: Column(children: [
            if (user != null) ...[
              ListTile(leading: const Icon(Icons.favorite_border), title: Text(t('account.favorites')), trailing: const Icon(Icons.chevron_right), onTap: () => context.push('/favorites')),
              ListTile(
                leading: Badge(isLabelVisible: unread > 0, label: Text('$unread'), child: const Icon(Icons.notifications_none)),
                title: Text(t('app.notifications')),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/notifications'),
              ),
              ListTile(leading: const Icon(Icons.report_outlined), title: Text(t('community.complain')), trailing: const Icon(Icons.chevron_right), onTap: () => _complain(context, ref)),
            ],
            if (user?.canManage ?? false)
              ListTile(leading: const Icon(Icons.storefront_outlined), title: Text(t('app.openDashboard')), trailing: const Icon(Icons.chevron_right), onTap: () => context.push('/dashboard')),
            if (user?.isAdmin ?? false)
              ListTile(leading: const Icon(Icons.admin_panel_settings_outlined), title: Text(t('app.openAdmin')), trailing: const Icon(Icons.chevron_right), onTap: () => context.push('/admin')),
            if (user == null)
              ListTile(leading: const Icon(Icons.content_cut), title: Text(t('nav.forBarbers')), trailing: const Icon(Icons.chevron_right), onTap: () => context.push('/register?owner=1')),
          ]),
        ),
        const SizedBox(height: 12),
        PanelCard(
          title: t('app.language'),
          child: SegmentedButton<String>(
            segments: const [ButtonSegment(value: 'ar', label: Text('العربية')), ButtonSegment(value: 'en', label: Text('English'))],
            selected: {lang},
            onSelectionChanged: (s) => _setLang(ref, s.first),
          ),
        ),
        const SizedBox(height: 12),
        PanelCard(
          title: t('app.theme'),
          child: SegmentedButton<ThemeMode>(
            segments: [
              ButtonSegment(value: ThemeMode.system, label: Text(t('app.themeSystem'))),
              ButtonSegment(value: ThemeMode.light, label: Text(t('app.themeLight'))),
              ButtonSegment(value: ThemeMode.dark, label: Text(t('app.themeDark'))),
            ],
            selected: {mode},
            onSelectionChanged: (s) {
              ref.read(themeModeProvider.notifier).state = s.first;
              ref.read(prefsProvider).setString('theme', s.first.name);
            },
          ),
        ),
        if (user != null && !user.isAdmin) ...[
          const SizedBox(height: 12),
          TextButton.icon(
            style: TextButton.styleFrom(foregroundColor: Theme.of(context).colorScheme.error),
            icon: const Icon(Icons.delete_forever_outlined),
            label: Text(t('app.deleteAccount')),
            onPressed: () => _deleteAccount(context, ref, hasPassword: user.email != null),
          ),
        ],
        if (user != null) ...[
          const SizedBox(height: 12),
          OutlinedButton.icon(
            icon: const Icon(Icons.logout),
            label: Text(t('nav.logout')),
            onPressed: () async {
              if (await confirmDialog(context, t('app.logoutConfirm'), ok: t('nav.logout'), cancel: t('app.cancel'))) {
                await ref.read(authProvider.notifier).logout();
              }
            },
          ),
        ],
      ]),
    );
  }

  Future<void> _deleteAccount(BuildContext context, WidgetRef ref, {required bool hasPassword}) async {
    final t = ref.read(tProvider);
    final pass = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(t('app.deleteAccount')),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(t('app.deleteAccountWarning')),
          if (hasPassword) ...[
            const SizedBox(height: 12),
            TextField(controller: pass, obscureText: true, decoration: InputDecoration(labelText: t('app.confirmPassword')), textDirection: TextDirection.ltr),
          ],
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: Text(t('app.cancel'))),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: Theme.of(c).colorScheme.error, foregroundColor: Colors.white), onPressed: () => Navigator.pop(c, true), child: Text(t('app.deleteMyAccount'))),
        ],
      ),
    );
    final password = pass.text;
    pass.dispose();
    if (ok != true || !context.mounted) return;
    final done = await runAction(context, ref, () => ref.read(authProvider.notifier).deleteAccount(password: hasPassword ? password : null));
    if (done && context.mounted) showSnack(context, t('app.accountDeleted'));
  }

  Future<void> _complain(BuildContext context, WidgetRef ref) async {
    final t = ref.read(tProvider);
    final ok = await showFormSheet(
      context,
      title: t('community.complain'),
      submitLabel: t('community.submit'),
      fields: [
        FieldSpec('subject', t('community.subject'), FieldType.text, required: true),
        FieldSpec('body', t('community.body'), FieldType.textarea, required: true),
      ],
      onSubmit: (body) => ref.read(apiProvider).post('/api/complaints', body),
    );
    if (ok && context.mounted) showSnack(context, t('common.success'));
  }
}
