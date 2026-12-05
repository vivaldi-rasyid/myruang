import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/router/app_router.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/utils/wib.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_filter_chip.dart';
import '../../../core/widgets/app_text_field.dart';
import '../../../core/widgets/room_status.dart';
import '../../../core/widgets/state_views.dart';
import '../../rooms/presentation/room_providers.dart';
import '../domain/reservation.dart';
import 'reservation_providers.dart';
import '../../../core/utils/app_clock.dart';

/// Slot mulai: 07:00–20:30 tiap 30 menit (WIB).
final kSlotMinutes = <int>[
  for (var m = 7 * 60; m <= 20 * 60 + 30; m += 30) m,
];
const kDurations = [30, 60, 90, 120, 180, 240];

class BookingPage extends ConsumerStatefulWidget {
  const BookingPage(this.roomId, {super.key, this.now});
  final String roomId;

  /// Hanya untuk tes: waktu "sekarang" (UTC).
  final DateTime? now;
  @override
  ConsumerState<BookingPage> createState() => _BookingPageState();
}

class _BookingPageState extends ConsumerState<BookingPage> {
  late DateTime _day; // tanggal dinding WIB (DateTime UTC bertanda tanggal)
  int? _slot; // menit sejak 00:00 WIB
  int _duration = 60;
  final _purpose = TextEditingController();
  final _scroll = ScrollController();
  bool _loading = false;
  String? _banner;

  DateTime get _now => widget.now ?? AppClock.now().toUtc();

  @override
  void initState() {
    super.initState();
    _day = Wib.wibDate(_now);
  }

  @override
  void dispose() {
    _purpose.dispose();
    _scroll.dispose();
    super.dispose();
  }

  DateTime _startUtc(int slotMin) =>
      Wib.fromWib(_day.year, _day.month, _day.day, slotMin ~/ 60, slotMin % 60);

  bool _slotUsable(int slotMin, Availability a) {
    final start = _startUtc(slotMin);
    // Boleh mulai paling lama 5 menit lalu (aturan server); tampilkan hanya yang belum lewat.
    if (start.isBefore(_now)) return false;
    return !a.overlaps(start, start.add(const Duration(minutes: 15)));
  }

  List<int> _durationsFor(Availability a) {
    if (_slot == null) return kDurations;
    final max = a.maxMinutesFrom(_startUtc(_slot!));
    return [for (final d in kDurations) if (d <= max) d];
  }

  void _pickSlot(int m, Availability a) {
    setState(() {
      _slot = m;
      _banner = null;
      final opts = _durationsFor(a);
      if (!opts.contains(_duration) && opts.isNotEmpty) {
        _duration = opts.lastWhere((d) => d <= _duration, orElse: () => opts.first);
      }
    });
  }

  Future<void> _pickDate() async {
    final today = Wib.wibDate(_now);
    final picked = await showDatePicker(
      context: context,
      initialDate: DateTime(_day.year, _day.month, _day.day),
      firstDate: DateTime(today.year, today.month, today.day),
      lastDate: DateTime(today.year, today.month, today.day).add(const Duration(days: 30)),
      helpText: 'Pilih tanggal',
    );
    if (picked != null) {
      setState(() {
        _day = DateTime.utc(picked.year, picked.month, picked.day);
        _slot = null;
        _banner = null;
      });
    }
  }

  Future<void> _confirm(Availability a) async {
    if (_slot == null) return;
    setState(() {
      _loading = true;
      _banner = null;
    });
    try {
      final r = await ref.read(reservationRepositoryProvider).create(
            roomId: widget.roomId,
            startsAtUtc: _startUtc(_slot!),
            durationMinutes: _duration,
            purpose: _purpose.text,
          );
      ref.invalidate(roomDetailProvider(widget.roomId));
      ref.invalidate(availableNowProvider);
      if (mounted) context.pushReplacement(Routes.bookingSuccess, extra: r);
    } catch (e) {
      final err = ApiException.from(e);
      if (!mounted) return;
      setState(() {
        _loading = false;
        switch (err.code) {
          case 'SLOT_TAKEN':
          case 'CALENDAR_CONFLICT':
            _banner = 'Slot ini baru saja dipesan atau bentrok jadwal. Pilih waktu lain.';
            _slot = null;
            ref.invalidate(availabilityProvider((roomId: widget.roomId, day: _day)));
          default:
            _banner = err.message;
        }
      });
      // Pastikan banner kesalahan terlihat.
      if (_scroll.hasClients) {
        _scroll.animateTo(0, duration: const Duration(milliseconds: 200), curve: Curves.easeOut);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final today = Wib.wibDate(_now);
    final days = [today, today.add(const Duration(days: 1)), today.add(const Duration(days: 2))];
    final isCustomDay = !days.contains(_day);
    final room = ref.watch(roomDetailProvider(widget.roomId));
    final avail = ref.watch(availabilityProvider((roomId: widget.roomId, day: _day)));
    final live = ref.watch(liveStatusProvider);

    String dayLabel(DateTime d) => d == today
        ? 'Hari ini'
        : d == today.add(const Duration(days: 1))
            ? 'Besok'
            : Wib.weekdayDayMonth(d);

    Widget section(String t) => Padding(
          padding: const EdgeInsets.only(top: AppSpace.s4, bottom: AppSpace.s2),
          child: Text(t, style: AppText.h3.copyWith(color: c.textPrimary)),
        );

    return Scaffold(
      appBar: AppBar(title: const Text('Pesan ruangan')),
      body: room.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ErrorState(
            error: e, onRetry: () => ref.invalidate(roomDetailProvider(widget.roomId))),
        data: (d) => avail.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (e, _) => ErrorState(
              error: e,
              onRetry: () =>
                  ref.invalidate(availabilityProvider((roomId: widget.roomId, day: _day)))),
          data: (a) {
            final opts = _durationsFor(a);
            final start = _slot == null ? null : _startUtc(_slot!);
            final end = start?.add(Duration(minutes: _duration));
            final st = effectiveStatus(d.room, live);
            return Column(children: [
              Expanded(
                child: ListView(controller: _scroll, padding: const EdgeInsets.all(AppSpace.s4), children: [
                  Container(
                    padding: const EdgeInsets.all(AppSpace.s4),
                    decoration: BoxDecoration(
                        borderRadius: AppRadius.rLg, border: Border.all(color: c.borderDefault)),
                    child: Row(children: [
                      Container(
                        width: 48,
                        height: 48,
                        decoration: BoxDecoration(color: c.brandSubtle, borderRadius: AppRadius.rMd),
                        child: Icon(LucideIcons.building, color: c.brandPrimary),
                      ),
                      const SizedBox(width: AppSpace.s3),
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(d.room.displayName, style: AppText.h3.copyWith(color: c.textPrimary)),
                          Text(d.room.location,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: AppText.caption.copyWith(color: c.textSecondary)),
                        ]),
                      ),
                      StatusBadge(st),
                    ]),
                  ),
                  if (_banner != null) ...[
                    const SizedBox(height: AppSpace.s4),
                    Semantics(
                      liveRegion: true,
                      child: Container(
                        padding: const EdgeInsets.all(AppSpace.s3),
                        decoration: BoxDecoration(color: c.occupiedBg, borderRadius: AppRadius.rMd),
                        child: Row(children: [
                          Icon(LucideIcons.circleAlert, size: 20, color: c.occupied),
                          const SizedBox(width: AppSpace.s2),
                          Expanded(
                              child: Text(_banner!,
                                  style: AppText.bodyMedium.copyWith(color: c.textPrimary))),
                        ]),
                      ),
                    ),
                  ],
                  section('Tanggal'),
                  Wrap(spacing: AppSpace.s2, runSpacing: AppSpace.s2, children: [
                    for (final day in days)
                      AppFilterChip(
                        label: dayLabel(day),
                        selected: _day == day,
                        onTap: () => setState(() {
                          _day = day;
                          _slot = null;
                          _banner = null;
                        }),
                      ),
                    AppFilterChip(
                      label: isCustomDay ? Wib.weekdayDayMonth(_day) : 'Tanggal lain',
                      selected: isCustomDay,
                      onTap: _pickDate,
                    ),
                  ]),
                  section('Waktu mulai'),
                  Wrap(spacing: AppSpace.s2, runSpacing: AppSpace.s2, children: [
                    for (final m in kSlotMinutes)
                      _SlotChip(
                        label:
                            '${(m ~/ 60).toString().padLeft(2, '0')}:${(m % 60).toString().padLeft(2, '0')}',
                        selected: _slot == m,
                        enabled: _slotUsable(m, a),
                        onTap: () => _pickSlot(m, a),
                      ),
                  ]),
                  section('Durasi'),
                  if (_slot != null && opts.isEmpty)
                    Text('Tidak ada durasi yang muat pada slot ini.',
                        style: AppText.bodyMedium.copyWith(color: c.textSecondary))
                  else
                    Wrap(spacing: AppSpace.s2, runSpacing: AppSpace.s2, children: [
                      for (final dur in (_slot == null ? kDurations : opts))
                        AppFilterChip(
                          label: Wib.duration(dur),
                          selected: _duration == dur,
                          onTap: () => setState(() => _duration = dur),
                        ),
                    ]),
                  const SizedBox(height: AppSpace.s4),
                  AppTextField(
                    label: 'Keperluan (opsional)',
                    controller: _purpose,
                    hint: 'mis. Diskusi kelompok',
                    enabled: !_loading,
                  ),
                  const SizedBox(height: AppSpace.s4),
                  if (start != null && end != null)
                    Semantics(
                      container: true,
                      label:
                          'Ringkasan: ${dayLabel(_day)}, ${Wib.hhmm(start)} sampai ${Wib.hhmm(end)}, ${Wib.duration(_duration)}',
                      child: Container(
                        padding: const EdgeInsets.all(AppSpace.s4),
                        decoration: BoxDecoration(color: c.bgSubtle, borderRadius: AppRadius.rLg),
                        child: Column(children: [
                          _SummaryRow('Tanggal', '${dayLabel(_day)}, ${Wib.dayMonth(_day)}'),
                          _SummaryRow('Waktu', '${Wib.hhmm(start)} – ${Wib.hhmm(end)}'),
                          _SummaryRow('Durasi', Wib.duration(_duration)),
                        ]),
                      ),
                    ),
                ]),
              ),
              Container(
                padding: const EdgeInsets.all(AppSpace.s4),
                decoration: BoxDecoration(
                    color: c.bgDefault, border: Border(top: BorderSide(color: c.borderDefault))),
                child: SafeArea(
                  top: false,
                  child: AppButton(
                    label: 'Konfirmasi pesanan',
                    loading: _loading,
                    onPressed: (_slot == null || (_slot != null && opts.isEmpty))
                        ? null
                        : () => _confirm(a),
                  ),
                ),
              ),
            ]);
          },
        ),
      ),
    );
  }
}

class _SlotChip extends StatelessWidget {
  const _SlotChip(
      {required this.label, required this.selected, required this.enabled, required this.onTap});
  final String label;
  final bool selected, enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    if (enabled) return AppFilterChip(label: label, selected: selected, onTap: onTap);
    // Slot penuh/lewat: pudar + coret + label "tidak tersedia" untuk pembaca layar.
    // Tinggi 48 = sama dengan area sentuh chip aktif (AppFilterChip) agar baris Wrap sejajar.
    return Semantics(
      label: '$label, tidak tersedia',
      excludeSemantics: true,
      child: SizedBox(
        height: 48,
        child: Align(
          widthFactor: 1,
          child: Container(
            constraints: const BoxConstraints(minHeight: 40),
            padding: const EdgeInsets.symmetric(horizontal: AppSpace.s4, vertical: 10),
            decoration: BoxDecoration(
              color: c.bgSubtle,
              borderRadius: BorderRadius.circular(AppRadius.full),
              border: Border.all(color: c.borderDefault),
            ),
            child: Text(label,
                style: AppText.label.copyWith(
                    color: c.textMuted, decoration: TextDecoration.lineThrough)),
          ),
        ),
      ),
    );
  }
}

class _SummaryRow extends StatelessWidget {
  const _SummaryRow(this.k, this.v);
  final String k, v;
  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpace.s1),
      child: Row(children: [
        Expanded(child: Text(k, style: AppText.bodyMedium.copyWith(color: c.textSecondary))),
        Text(v, style: AppText.label.copyWith(color: c.textPrimary)),
      ]),
    );
  }
}
