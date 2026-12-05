import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/router/app_router.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/utils/wib.dart';
import '../../../core/widgets/skeleton.dart';
import '../../../core/widgets/state_views.dart';
import '../../rooms/domain/room_filter.dart';
import '../../rooms/presentation/room_providers.dart';
import '../../rooms/presentation/room_tile.dart';
import '../domain/schedule.dart';
import 'month_calendar.dart';
import 'schedule_providers.dart';
import '../../../core/utils/app_clock.dart';

/// Tab Kalender (P006): kalender bulanan, jadwal hari terpilih, ruangan tersedia.
class SchedulePage extends ConsumerStatefulWidget {
  const SchedulePage({super.key, this.now});

  /// Hanya untuk tes.
  final DateTime? now;
  @override
  ConsumerState<SchedulePage> createState() => _SchedulePageState();
}

class _SchedulePageState extends ConsumerState<SchedulePage> {
  late final DateTime _today = Wib.wibDate(widget.now ?? AppClock.now().toUtc());
  late DateTime _selected = _today;
  late DateTime _month = DateTime.utc(_today.year, _today.month, 1);

  String _ym(DateTime m) =>
      '${m.year.toString().padLeft(4, '0')}-${m.month.toString().padLeft(2, '0')}';

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final month = ref.watch(scheduleMonthProvider(_ym(_month)));
    final day = ref.watch(scheduleDayProvider(Wib.ymd(_selected)));
    final isToday = _selected == _today;
    final available = ref.watch(availableNowProvider);

    String? warning;
    for (final st in [month.value?.calendar, day.value?.calendar]) {
      if (st != null && st.sync == CalendarSync.stale) {
        warning = st.warning ?? 'Sinkronisasi kalender bermasalah; menampilkan data terakhir.';
        break;
      }
    }

    return Scaffold(
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(scheduleMonthProvider(_ym(_month)));
            ref.invalidate(scheduleDayProvider(Wib.ymd(_selected)));
            ref.invalidate(availableNowProvider);
            try {
              await ref.read(scheduleDayProvider(Wib.ymd(_selected)).future);
            } catch (_) {}
          },
          child: ListView(padding: const EdgeInsets.all(AppSpace.s4), children: [
            Row(children: [
              Expanded(
                child: Semantics(
                    header: true,
                    child: Text('Jadwal', style: AppText.h1.copyWith(color: c.textPrimary))),
              ),
              Material(
                color: c.bgSubtle,
                shape: const CircleBorder(),
                child: IconButton(
                    tooltip: 'Ruangan tersimpan',
                    constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
                    onPressed: () => context.push(Routes.saved),
                    icon: Icon(LucideIcons.bookmark, size: 22, color: c.textPrimary)),
              ),
            ]),
            const SizedBox(height: AppSpace.s4),
            if (warning != null) ...[
              Semantics(
                liveRegion: true,
                child: Container(
                  padding: const EdgeInsets.all(AppSpace.s3),
                  decoration: BoxDecoration(color: c.reservedBg, borderRadius: AppRadius.rMd),
                  child: Row(children: [
                    Icon(LucideIcons.triangleAlert, size: 20, color: c.reserved),
                    const SizedBox(width: AppSpace.s2),
                    Expanded(
                        child: Text(warning,
                            style: AppText.bodyMedium.copyWith(color: c.textPrimary))),
                  ]),
                ),
              ),
              const SizedBox(height: AppSpace.s4),
            ],
            if (month.hasError)
              Container(
                padding: const EdgeInsets.symmetric(vertical: AppSpace.s4),
                decoration: BoxDecoration(
                    borderRadius: AppRadius.rLg, border: Border.all(color: c.borderDefault)),
                child: ErrorState(
                  message: 'Kalender gagal dimuat. Status ruangan memakai data terakhir.',
                  onRetry: () => ref.invalidate(scheduleMonthProvider(_ym(_month))),
                ),
              )
            else
              MonthCalendar(
                month: _month,
                selected: _selected,
                today: _today,
                data: month.value,
                onSelect: (d) => setState(() {
                  _selected = d;
                  if (d.month != _month.month) _month = DateTime.utc(d.year, d.month, 1);
                }),
                onMonthChanged: (m) => setState(() => _month = m),
              ),
            const SizedBox(height: AppSpace.s6),
            Semantics(
              header: true,
              child: Text('Jadwal · ${Wib.dayMonth(_selected)}',
                  style: AppText.h2.copyWith(color: c.textPrimary)),
            ),
            const SizedBox(height: AppSpace.s3),
            day.when(
              loading: () => const Column(children: [
                Skeleton.row(),
                SizedBox(height: AppSpace.s2),
                Skeleton.row(),
              ]),
              error: (e, _) => SizedBox(
                  height: 180,
                  child: ErrorState(
                      error: e,
                      onRetry: () => ref.invalidate(scheduleDayProvider(Wib.ymd(_selected))))),
              data: (d) {
                if (d.items.isEmpty) {
                  return Text('Tidak ada jadwal pada tanggal ini.',
                      style: AppText.bodyMedium.copyWith(color: c.textSecondary));
                }
                final items = [...d.items]
                  ..sort((a, b) => a.slot.startsAt.compareTo(b.slot.startsAt));
                return Column(children: [for (final i in items) _ScheduleRow(i)]);
              },
            ),
            if (isToday) ...[
              const SizedBox(height: AppSpace.s6),
              Row(children: [
                Expanded(
                  child: Semantics(
                    header: true,
                    child: Text('Ruangan tersedia · ${Wib.dayMonth(_selected)}',
                        style: AppText.h2.copyWith(color: c.textPrimary)),
                  ),
                ),
                TextButton(
                  onPressed: () {
                    ref
                        .read(searchControllerProvider.notifier)
                        .submit(const RoomFilter(onlyAvailable: true));
                    context.go(Routes.search);
                  },
                  child: Text('See all', style: AppText.label.copyWith(color: c.brandPrimary)),
                ),
              ]),
              const SizedBox(height: AppSpace.s3),
              ...available.when(
                data: (p) => p.items.isEmpty
                    ? [
                        Text('Belum ada ruangan kosong saat ini.',
                            style: AppText.bodyMedium.copyWith(color: c.textSecondary))
                      ]
                    : [
                        for (final r in p.items.take(3)) ...[
                          RoomTile(r),
                          const SizedBox(height: AppSpace.s3),
                        ]
                      ],
                loading: () => const [Skeleton.card()],
                error: (e, _) => [
                  SizedBox(
                      height: 180,
                      child: ErrorState(
                          error: e, onRetry: () => ref.invalidate(availableNowProvider)))
                ],
              ),
            ],
          ]),
        ),
      ),
    );
  }
}

class _ScheduleRow extends StatelessWidget {
  const _ScheduleRow(this.i);
  final ScheduleItem i;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final src =
        i.slot.source == 'CALENDAR' ? 'Jadwal kalender' : (i.mine ? 'Pesanan Anda' : 'Dipesan');
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpace.s2),
      child: Semantics(
        container: true,
        button: true,
        label:
            '${i.roomLabel}, ${Wib.hhmm(i.slot.startsAt)} sampai ${Wib.hhmm(i.slot.endsAt)}, $src${i.title != null ? ', ${i.title}' : ''}',
        excludeSemantics: true,
        child: InkWell(
          borderRadius: AppRadius.rMd,
          onTap: () => context.push(Routes.roomDetail(i.roomId)),
          child: Container(
            constraints: const BoxConstraints(minHeight: 48),
            padding: const EdgeInsets.all(AppSpace.s3),
            decoration: BoxDecoration(
              color: i.mine ? c.brandSubtle : c.bgSubtle,
              borderRadius: AppRadius.rMd,
            ),
            child: Row(children: [
              SizedBox(
                width: 104,
                child: Text('${Wib.hhmm(i.slot.startsAt)} – ${Wib.hhmm(i.slot.endsAt)}',
                    style: AppText.label.copyWith(color: c.textPrimary)),
              ),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(i.roomLabel, style: AppText.label.copyWith(color: c.textPrimary)),
                  Text(i.title ?? src, style: AppText.caption.copyWith(color: c.textSecondary)),
                ]),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}
