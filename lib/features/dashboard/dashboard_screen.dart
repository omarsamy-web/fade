import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n.dart';
import '../../core/json.dart';
import 'dash_analytics.dart';
import 'dash_appointments.dart';
import 'dash_data.dart';
import 'dash_overview.dart';
import 'dash_services.dart';
import 'dash_settings.dart';
import 'dash_team.dart';

/// Business dashboard (web: /dashboard/*). OWNER manages their own shop; ADMIN opens it with ?businessId=.
class DashboardScreen extends ConsumerStatefulWidget {
  const DashboardScreen({super.key, this.businessId});
  final String? businessId;
  @override
  ConsumerState<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends ConsumerState<DashboardScreen> {
  int _i = 0;

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    final ov = ref.watch(dashOverviewProvider(widget.businessId));
    final business = ov.valueOrNull?['business'];
    final hasBusiness = business != null;
    final sections = [
      (Icons.dashboard_outlined, t('dash.overview')),
      (Icons.event_note_outlined, t('dash.appointments')),
      (Icons.content_cut, t('dash.services')),
      (Icons.groups_outlined, t('dash.team')),
      (Icons.settings_outlined, t('dash.settings')),
      (Icons.insights_outlined, t('dash.analytics')),
    ];
    final id = widget.businessId;
    final body = switch (_i) {
      1 => DashAppointments(businessId: id),
      2 => DashServices(businessId: id),
      3 => DashTeam(businessId: id),
      4 => DashSettings(businessId: id),
      5 => DashAnalytics(businessId: id),
      _ => DashOverview(businessId: id),
    };
    return Scaffold(
      appBar: AppBar(
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(sections[_i].$2),
          if (hasBusiness) Text(loc(business, 'name', t.lang), style: const TextStyle(fontSize: 12, color: Colors.white70)),
        ]),
      ),
      drawer: hasBusiness
          ? NavigationDrawer(
              selectedIndex: _i,
              onDestinationSelected: (i) {
                setState(() => _i = i);
                Navigator.pop(context);
              },
              children: [
                Padding(padding: const EdgeInsets.fromLTRB(28, 20, 16, 10), child: Text(t('dash.title'), style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800))),
                for (final s in sections) NavigationDrawerDestination(icon: Icon(s.$1), label: Text(s.$2)),
              ],
            )
          : null,
      body: hasBusiness ? body : DashOverview(businessId: id),
    );
  }
}
