import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../widgets/common.dart';
import '../providers.dart';

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final acc = ref.watch(accountProvider);
    // External deliveries (WhatsApp/SMS) are stored as rows too; the inbox shows in-app notices only.
    final items = asList(acc.valueOrNull?['notifications']).where((n) => n['channel'] == null || n['channel'] == 'IN_APP').toList();
    final hasUnread = items.any((n) => n['readAt'] == null);
    return Scaffold(
      appBar: AppBar(title: Text(t('app.notifications')), actions: [
        if (hasUnread)
          IconButton(
            tooltip: t('app.markRead'),
            icon: const Icon(Icons.done_all),
            onPressed: () => runAction(context, ref, () async {
              await ref.read(apiProvider).post('/api/account/notifications');
              ref.invalidate(accountProvider);
            }),
          ),
      ]),
      body: AsyncView(
        value: acc,
        onRetry: () => ref.invalidate(accountProvider),
        builder: (_) => RefreshIndicator(
          onRefresh: () => ref.refresh(accountProvider.future),
          child: items.isEmpty
              ? ListView(children: [Padding(padding: const EdgeInsets.all(32), child: Center(child: EmptyText(t('account.noNotifications'))))])
              : ListView.separated(
                  itemCount: items.length,
                  separatorBuilder: (_, _) => const Divider(),
                  itemBuilder: (_, i) {
                    final n = items[i];
                    final unread = n['readAt'] == null;
                    return ListTile(
                      leading: Icon(unread ? Icons.notifications_active : Icons.notifications_none, color: unread ? Theme.of(context).colorScheme.primary : null),
                      title: Text(asStr(n['body']), style: TextStyle(fontWeight: unread ? FontWeight.w700 : null)),
                      subtitle: Text(formatDateTime(asDate(n['createdAt'])!, t.lang)),
                    );
                  },
                ),
        ),
      ),
    );
  }
}
