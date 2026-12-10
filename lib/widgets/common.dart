import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../core/api.dart';
import '../core/config.dart';
import '../core/format.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/theme.dart';

/// Human message for an API error, mirroring the web client's mapping.
String errorText(Object e, Translations t) {
  if (e is ApiException) {
    if (e.isNetwork) return t('app.noConnection');
    switch (e.detail) {
      case 'SLOT_UNAVAILABLE':
        return t('book.slotTaken');
      case 'INVALID_COUPON':
        return t('book.invalidCoupon');
      case 'ONLINE_PAYMENT_UNAVAILABLE':
        return t('book.onlineUnavailable');
      case 'WITHIN_CANCEL_WINDOW':
        return t('book.withinWindow');
      case 'NOT_MODIFIABLE':
      case 'ALREADY_STARTED':
        return t('book.notModifiable');
      case 'INVALID_TRANSITION':
      case 'NOT_STARTED':
        return t('dash.conflict');
      case 'ALREADY_REVIEWED':
        return t('community.already');
    }
    switch (e.code) {
      case 'INVALID_CREDENTIALS':
        return t('auth.invalidCreds');
      case 'OTP_INVALID':
        return t('auth.invalidOtp');
      case 'RATE_LIMITED':
        return t('auth.tooMany');
      case 'UNAUTHENTICATED':
        return t('app.sessionExpired');
      case 'CONFLICT':
        return e.detail ?? t('auth.exists');
      case 'VALIDATION':
        return (e.detail != null && e.detail!.contains('phone')) ? t('auth.invalidPhone') : (e.detail ?? t('common.error'));
    }
  }
  return t('common.error');
}

void showSnack(BuildContext context, String text, {bool error = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(text), backgroundColor: error ? FadeColors.danger : null, behavior: SnackBarBehavior.floating));
}

/// Runs [action], shows success/error feedback, returns true on success.
Future<bool> runAction(BuildContext context, WidgetRef ref, Future<void> Function() action, {String? success}) async {
  final t = ref.read(tProvider);
  try {
    await action();
    if (context.mounted && success != null) showSnack(context, success);
    return true;
  } catch (e) {
    if (context.mounted) showSnack(context, errorText(e, t), error: true);
    return false;
  }
}

Future<bool> confirmDialog(BuildContext context, String text, {String? ok, String? cancel, bool danger = false}) async {
  final r = await showDialog<bool>(
    context: context,
    builder: (c) => AlertDialog(
      content: Text(text),
      actions: [
        TextButton(onPressed: () => Navigator.pop(c, false), child: Text(cancel ?? 'Cancel')),
        FilledButton(
          style: danger ? FilledButton.styleFrom(backgroundColor: FadeColors.danger, foregroundColor: Colors.white) : null,
          onPressed: () => Navigator.pop(c, true),
          child: Text(ok ?? 'OK'),
        ),
      ],
    ),
  );
  return r ?? false;
}

/// Standard loading / error / data rendering for an AsyncValue, with pull-to-refresh-friendly retry.
class AsyncView<T> extends ConsumerWidget {
  const AsyncView({super.key, required this.value, required this.builder, this.onRetry});
  final AsyncValue<T> value;
  final Widget Function(T data) builder;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    return value.when(
      data: builder,
      loading: () => const Center(child: Padding(padding: EdgeInsets.all(32), child: CircularProgressIndicator())),
      error: (e, _) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Icon(Icons.wifi_off_rounded, size: 40),
            const SizedBox(height: 12),
            Text(errorText(e, t), textAlign: TextAlign.center),
            if (onRetry != null) ...[
              const SizedBox(height: 12),
              OutlinedButton(onPressed: onRetry, child: Text(t('common.retry'))),
            ],
          ]),
        ),
      ),
    );
  }
}

class EmptyText extends StatelessWidget {
  const EmptyText(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Text(text, style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant)),
      );
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.trailing});
  final String text;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 24, 16, 10),
        child: Row(children: [
          Expanded(child: Text(text, style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800))),
          ?trailing,
        ]),
      );
}

/// Padded card with an optional heading, like the web's `Card` with an `h2` title.
class PanelCard extends StatelessWidget {
  const PanelCard({super.key, this.title, required this.child, this.trailing});
  final String? title;
  final Widget child;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) => Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            if (title != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Row(children: [
                  Expanded(child: Text(title!, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16))),
                  ?trailing,
                ]),
              ),
            child,
          ]),
        ),
      );
}

Color statusColor(String status) => switch (status) {
      'CANCELLED' || 'NO_SHOW' || 'SUSPENDED' || 'REJECTED' => FadeColors.danger,
      'COMPLETED' || 'ACTIVE' || 'APPROVED' || 'RESOLVED' => FadeColors.success,
      _ => FadeColors.accent,
    };

class Pill extends StatelessWidget {
  const Pill(this.text, {super.key, this.color});
  final String text;
  final Color? color;
  @override
  Widget build(BuildContext context) {
    final c = color ?? Theme.of(context).colorScheme.onSurfaceVariant;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
      decoration: BoxDecoration(color: c.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(999)),
      child: Text(text, style: TextStyle(color: c, fontWeight: FontWeight.w700, fontSize: 12)),
    );
  }
}

class StatusPill extends ConsumerWidget {
  const StatusPill(this.status, {super.key});
  final String status;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Pill(ref.watch(tProvider)('book.status.$status'), color: statusColor(status));
}

class NetImage extends StatelessWidget {
  const NetImage(this.url, {super.key, this.fit = BoxFit.cover, this.width, this.height});
  final String? url;
  final BoxFit fit;
  final double? width, height;
  @override
  Widget build(BuildContext context) {
    final u = AppConfig.resolveUrl(url);
    if (u == null) return SizedBox(width: width, height: height);
    return CachedNetworkImage(
      imageUrl: u,
      fit: fit,
      width: width,
      height: height,
      placeholder: (_, _) => Container(color: Theme.of(context).colorScheme.outline.withValues(alpha: 0.3)),
      errorWidget: (_, _, _) => Container(color: Theme.of(context).colorScheme.outline.withValues(alpha: 0.3), child: const Icon(Icons.broken_image_outlined)),
    );
  }
}

/// Cover image if set, otherwise a deterministic gradient with the shop's initial (same as the web).
class Cover extends StatelessWidget {
  const Cover({super.key, required this.business, required this.lang, this.height = 150, this.radius = 0});
  final Json business;
  final String lang;
  final double height;
  final double radius;
  @override
  Widget build(BuildContext context) {
    final url = business['coverUrl'] as String?;
    Widget child;
    if (url != null && url.isNotEmpty) {
      child = NetImage(url, height: height, width: double.infinity);
    } else {
      final slug = asStr(business['slug']);
      final hue = (slug.codeUnits.fold<int>(0, (a, c) => a + c) % 40 + 15).toDouble();
      final name = loc(business, 'name', lang);
      child = Container(
        height: height,
        width: double.infinity,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [HSLColor.fromAHSL(1, hue, 0.8, 0.45).toColor(), FadeColors.charcoal],
          ),
        ),
        child: Text(name.isEmpty ? '' : name.characters.first, style: const TextStyle(fontSize: 48, fontWeight: FontWeight.w900, color: Colors.white70)),
      );
    }
    return ClipRRect(borderRadius: BorderRadius.circular(radius), child: child);
  }
}

String _areaLine(Json b, String lang) {
  final area = asMap(asMap(b['location'])['area']);
  if (area.isEmpty) return '';
  return '${loc(area, 'name', lang)}، ${loc(area['city'], 'name', lang)}';
}

/// Search/home result card (web: components/business-card.tsx).
class BusinessCard extends ConsumerWidget {
  const BusinessCard({super.key, required this.b, this.width});
  final Json b;
  final double? width;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tProvider);
    final lang = t.lang;
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;
    final rating = asDouble(b['ratingAvg']);
    final count = asInt(b['ratingCount']);
    final price = asNum(b['minPrice']);
    final dist = asNum(b['distanceKm']);
    final next = asDate(b['nextAvailableAt']);
    final services = asList(b['services']);
    return SizedBox(
      width: width,
      child: Card(
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => context.push('/b/${b['slug']}'),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Cover(business: b, lang: lang, height: 130),
            Padding(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(loc(b, 'name', lang), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                if (_areaLine(b, lang).isNotEmpty) Text(_areaLine(b, lang), maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: muted, fontSize: 13)),
                if (services.isNotEmpty)
                  Text(services.map((s) => loc(s, 'name', lang)).join(' · '), maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: muted, fontSize: 12)),
                if (next != null)
                  Text('${t('explore.nextSlot')}: ${formatDateTime(next, lang)}', style: const TextStyle(color: FadeColors.success, fontSize: 12, fontWeight: FontWeight.w700)),
                const SizedBox(height: 6),
                Row(children: [
                  Expanded(
                    child: Text(
                      '${count > 0 ? '★ ${rating.toStringAsFixed(1)} ($count)' : '—'}${dist != null ? ' · ${dist < 10 ? dist.toStringAsFixed(1) : dist.round()} km' : ''}',
                      style: const TextStyle(fontSize: 13),
                    ),
                  ),
                  if (price != null) Text('${t('home.from')} ${formatEGP(price, lang)}', style: TextStyle(color: Theme.of(context).colorScheme.primary, fontWeight: FontWeight.w700, fontSize: 13)),
                ]),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

class Stars extends StatelessWidget {
  const Stars(this.rating, {super.key, this.size = 16});
  final int rating;
  final double size;
  @override
  Widget build(BuildContext context) => Row(
        mainAxisSize: MainAxisSize.min,
        children: List.generate(5, (i) => Icon(i < rating ? Icons.star_rounded : Icons.star_outline_rounded, size: size, color: FadeColors.accent)),
      );
}

/// Pinned primary action at the bottom of a screen.
class BottomBar extends StatelessWidget {
  const BottomBar({super.key, required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => SafeArea(
        top: false,
        child: Container(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
          decoration: BoxDecoration(color: Theme.of(context).colorScheme.surface, border: Border(top: BorderSide(color: Theme.of(context).colorScheme.outline))),
          child: child,
        ),
      );
}
