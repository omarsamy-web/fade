import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../widgets/common.dart';
import '../providers.dart';

class FavoritesScreen extends ConsumerWidget {
  const FavoritesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final acc = ref.watch(accountProvider);
    return Scaffold(
      appBar: AppBar(title: Text(t('account.favorites'))),
      body: AsyncView(
        value: acc,
        onRetry: () => ref.invalidate(accountProvider),
        builder: (d) {
          final favs = asList(d?['favorites']);
          return RefreshIndicator(
            onRefresh: () => ref.refresh(accountProvider.future),
            child: favs.isEmpty
                ? ListView(children: [Padding(padding: const EdgeInsets.all(32), child: Center(child: EmptyText(t('account.noFavorites'))))])
                : ListView.separated(
                    padding: const EdgeInsets.all(16),
                    itemCount: favs.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 14),
                    itemBuilder: (_, i) => BusinessCard(b: asMap(favs[i]['business'])),
                  ),
          );
        },
      ),
    );
  }
}
