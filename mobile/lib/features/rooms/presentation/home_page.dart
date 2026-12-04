import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/providers.dart';
import '../../../core/router/app_router.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/widgets/app_filter_chip.dart';
import '../../../core/widgets/skeleton.dart';
import '../../../core/widgets/state_views.dart';
import '../../../core/utils/wib.dart';
import '../../reservations/presentation/reservation_providers.dart';
import '../domain/room_filter.dart';
import 'room_providers.dart';
import 'room_tile.dart';

class HomePage extends ConsumerWidget {
  const HomePage({super.key});

  void _openSearch(WidgetRef ref, BuildContext context, RoomFilter f,
      {bool run = true}) {
    final ctl = ref.read(searchControllerProvider.notifier);
    run ? ctl.submit(f) : ctl.reset();
    context.go(Routes.search);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final user = ref.watch(sessionProvider).user;
    final firstName = (user?.name ?? '').trim().split(RegExp(r'\s+')).first;
    final available = ref.watch(availableNowProvider);
    final reco = ref.watch(recommendationsProvider);


    Widget headerIcon(IconData icon, String tip, VoidCallback onTap) =>
        Material(
          color: c.bgSubtle,
          shape: const CircleBorder(),
          child: IconButton(
              tooltip: tip,
              constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
              onPressed: onTap,
              icon: Icon(icon, size: 22, color: c.textPrimary)),
        );

    return Scaffold(
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(availableNowProvider);
            ref.invalidate(recommendationsProvider);
            try {
              await ref.read(availableNowProvider.future);
            } catch (_) {}
          },
          child: ListView(
            padding: const EdgeInsets.all(AppSpace.s4),
            children: [
              Row(children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Semantics(
                      header: true,
                      child: Text('Halo, $firstName',
                          style: AppText.h1.copyWith(color: c.textPrimary)),
                    ),
                    Text('Mau belajar di mana hari ini?',
                        style: AppText.bodyMedium.copyWith(color: c.textSecondary)),
                  ]),
                ),
                headerIcon(LucideIcons.bookmark, 'Ruangan tersimpan',
                    () => context.push(Routes.saved)),
                const SizedBox(width: AppSpace.s2),
                headerIcon(LucideIcons.headset, 'Customer service',
                    () => context.push(Routes.support)),
              ]),
              const _ActiveSessionBanner(),
              const SizedBox(height: AppSpace.s4),
              Row(children: [
                Expanded(
                  child: Semantics(
                    button: true,
                    label: 'Cari ruangan atau gedung',
                    child: InkWell(
                      borderRadius: AppRadius.rMd,
                      onTap: () => _openSearch(ref, context, const RoomFilter(), run: false),
                      child: Container(
                        height: 48,
                        padding: const EdgeInsets.symmetric(horizontal: AppSpace.s4),
                        decoration: BoxDecoration(
                            color: c.bgSubtle,
                            borderRadius: AppRadius.rMd,
                            border: Border.all(color: c.borderDefault)),
                        child: Row(children: [
                          Icon(LucideIcons.search, size: 20, color: c.textMuted),
                          const SizedBox(width: AppSpace.s2),
                          Expanded(child: Text('Cari ruangan, gedung…', maxLines: 1, overflow: TextOverflow.ellipsis,
                              style: AppText.bodyLarge.copyWith(color: c.textMuted))),
                        ]),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: AppSpace.s2),
                Material(
                  color: c.brandPrimary,
                  borderRadius: AppRadius.rMd,
                  child: IconButton(
                    tooltip: 'Filter',
                    constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
                    onPressed: () => _openSearch(ref, context, const RoomFilter(), run: false),
                    icon: Icon(LucideIcons.slidersHorizontal, size: 22, color: c.onBrand),
                  ),
                ),
              ]),
              const SizedBox(height: AppSpace.s4),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(children: [
                  AppFilterChip(
                      label: 'Kosong sekarang',
                      selected: true,
                      onTap: () => _openSearch(ref, context, const RoomFilter(onlyAvailable: true))),
                  const SizedBox(width: AppSpace.s2),
                  AppFilterChip(
                      label: 'Kapasitas 30+',
                      selected: false,
                      onTap: () => _openSearch(ref, context, const RoomFilter(minCapacity: 30))),
                ]),
              ),

              // ── Kosong sekarang ──
              _SectionHeader('Kosong sekarang',
                  action: 'Lihat semua',
                  onAction: () => _openSearch(
                      ref, context, const RoomFilter(onlyAvailable: true))),
              ...available.when(
                data: (p) => p.items.isEmpty
                    ? [
                        const SizedBox(height: AppSpace.s6),
                        const EmptyState(
                            title: 'Belum ada ruangan kosong',
                            message: 'Semua ruangan sedang dipakai atau dipesan. Coba lagi nanti.'),
                      ]
                    : [
                        for (final r in p.items) ...[
                          RoomTile(r),
                          const SizedBox(height: AppSpace.s3),
                        ]
                      ],
                loading: () => [
                  for (var i = 0; i < 2; i++) ...const [
                    Skeleton.card(),
                    SizedBox(height: AppSpace.s3),
                  ]
                ],
                error: (e, _) => [
                  const SizedBox(height: AppSpace.s6),
                  ErrorState(
                      error: e,
                      onRetry: () => ref.invalidate(availableNowProvider)),
                ],
              ),
              // ── Rekomendasi ──
              ...reco.when(
                data: (rooms) => rooms.isEmpty
                    ? const <Widget>[]
                    : [
                        _SectionHeader('Rekomendasi untuk Anda'),
                        for (final r in rooms.take(3)) ...[
                          RoomTile(r),
                          if (r.reasons.isNotEmpty)
                            Padding(
                              padding: const EdgeInsets.only(
                                  top: AppSpace.s1, left: AppSpace.s1),
                              child: Text(r.reasons.first,
                                  style: AppText.caption
                                      .copyWith(color: c.textSecondary)),
                            ),
                          const SizedBox(height: AppSpace.s3),
                        ],
                      ],
                // Rekomendasi bersifat pelengkap: gagal/memuat tidak mengganggu Home.
                loading: () => const <Widget>[],
                error: (_, _) => const <Widget>[],
              ),

            ],
          ),
        ),
      ),
    );
  }
}

/// Pintasan ke sesi check-in yang sedang berjalan (tidak tampil bila tak ada / gagal dimuat).
class _ActiveSessionBanner extends ConsumerWidget {
  const _ActiveSessionBanner();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(activeSessionProvider).value;
    if (s == null) return const SizedBox.shrink();
    final c = context.colors;
    final r = s.reservation;
    return Padding(
      padding: const EdgeInsets.only(top: AppSpace.s4),
      child: Semantics(
        button: true,
        label: 'Sesi check-in aktif di ${r.roomName}, berakhir ${Wib.hhmm(r.endsAt)}',
        child: Material(
          color: c.brandSubtle,
          borderRadius: AppRadius.rMd,
          child: InkWell(
            borderRadius: AppRadius.rMd,
            onTap: () => context.push(Routes.checkin),
            child: Padding(
              padding: const EdgeInsets.all(AppSpace.s3),
              child: Row(children: [
                Icon(LucideIcons.timer, color: c.brandPrimary),
                const SizedBox(width: AppSpace.s3),
                Expanded(
                  child: Text(
                      'Sesi aktif · ${r.roomName} · berakhir ${Wib.hhmm(r.endsAt)}',
                      style: AppText.label.copyWith(color: c.textPrimary)),
                ),
                Icon(LucideIcons.chevronRight, color: c.brandPrimary),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

class _SectionHeader extends StatelessWidget {
  const _SectionHeader(this.title, {this.action, this.onAction});
  final String title;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Padding(
      padding: const EdgeInsets.only(top: AppSpace.s6, bottom: AppSpace.s3),
      child: Row(children: [
        Expanded(
            child: Semantics(
                header: true,
                child: Text(title,
                    style: AppText.h2.copyWith(color: c.textPrimary)))),
        if (action != null)
          TextButton(
              onPressed: onAction,
              child: Text(action!,
                  style: AppText.label.copyWith(color: c.brandPrimary))),
      ]),
    );
  }
}
