import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/router/app_router.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/utils/wib.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_dialog.dart';
import '../../../core/widgets/app_toast.dart';
import '../../../core/widgets/skeleton.dart';
import '../../../core/widgets/state_views.dart';
import '../../reservations/domain/reservation.dart';
import '../../reservations/presentation/reservation_providers.dart';
import '../../rooms/presentation/room_providers.dart';
import '../../../core/utils/app_clock.dart';

/// Argumen: `upcoming` | `active` | `history`.
final myBookingsProvider =
    FutureProvider.autoDispose.family<List<Reservation>, String>((ref, tab) {
  ref.watch(sessionProvider.select((s) => s.user?.id));
  return ref.watch(reservationRepositoryProvider).mine(tab);
});

class BookingsPage extends ConsumerStatefulWidget {
  const BookingsPage({super.key});
  @override
  ConsumerState<BookingsPage> createState() => _BookingsPageState();
}

class _BookingsPageState extends ConsumerState<BookingsPage> {
  static const _tabs = [('upcoming', 'Mendatang'), ('active', 'Berlangsung'), ('history', 'Riwayat')];
  String _tab = 'upcoming';
  Timer? _tick;

  @override
  void initState() {
    super.initState();
    // Perbarui status tombol Check-in (dibuka 15 mnt sebelum mulai).
    _tick = Timer.periodic(const Duration(seconds: 30), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _tick?.cancel();
    super.dispose();
  }

  Future<void> _cancel(Reservation r) async {
    final ok = await showAppDialog(
      context,
      title: 'Batalkan pesanan?',
      message: '${r.roomName} · ${Wib.hhmm(r.startsAt)} – ${Wib.hhmm(r.endsAt)}. Slot akan dilepas untuk mahasiswa lain.',
      confirmLabel: 'Batalkan pesanan',
      cancelLabel: 'Tidak jadi',
      destructive: true,
      confirmIcon: LucideIcons.x,
    );
    if (!ok || !mounted) return;
    try {
      await ref.read(reservationRepositoryProvider).cancel(r.id);
      ref.invalidate(myBookingsProvider);
      ref.invalidate(availableNowProvider);
      if (mounted) showAppToast(context, 'Pesanan dibatalkan.', type: ToastType.success);
    } catch (e) {
      if (mounted) showAppToast(context, ApiException.from(e).message, type: ToastType.error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final list = ref.watch(myBookingsProvider(_tab));
    return Scaffold(
      appBar: AppBar(title: const Text('Pesanan saya')),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.all(AppSpace.s4),
          child: Container(
            padding: const EdgeInsets.all(AppSpace.s1),
            decoration: BoxDecoration(color: c.bgSubtle, borderRadius: AppRadius.rMd),
            child: Row(children: [
              for (final (key, label) in _tabs)
                Expanded(
                  child: Semantics(
                    button: true,
                    selected: _tab == key,
                    label: label,
                    child: InkWell(
                      borderRadius: AppRadius.rSm,
                      onTap: () => setState(() => _tab = key),
                      child: Container(
                        height: 48,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: _tab == key ? c.bgDefault : Colors.transparent,
                          borderRadius: AppRadius.rSm,
                          border: _tab == key ? Border.all(color: c.borderDefault) : null,
                        ),
                        child: ExcludeSemantics(
                          child: Text(label,
                              style: AppText.label.copyWith(
                                  color: _tab == key ? c.brandPrimary : c.textSecondary,
                                  fontWeight: _tab == key ? FontWeight.w600 : FontWeight.w500)),
                        ),
                      ),
                    ),
                  ),
                ),
            ]),
          ),
        ),
        Expanded(
          child: list.when(
            loading: () => ListView(padding: const EdgeInsets.all(AppSpace.s4), children: const [
              Skeleton.card(),
              SizedBox(height: AppSpace.s3),
              Skeleton.card(),
            ]),
            error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(myBookingsProvider(_tab))),
            data: (items) => items.isEmpty
                ? EmptyState(
                    icon: LucideIcons.calendarX,
                    title: switch (_tab) {
                      'active' => 'Tidak ada sesi berlangsung',
                      'history' => 'Belum ada riwayat',
                      _ => 'Belum ada pesanan',
                    },
                    message: _tab == 'upcoming'
                        ? 'Pesan ruangan untuk belajar atau diskusi kelompok.'
                        : 'Pesanan Anda akan muncul di sini.',
                    actionLabel: _tab == 'upcoming' ? 'Cari ruangan' : null,
                    onAction: () => context.go(Routes.search),
                  )
                : RefreshIndicator(
                    onRefresh: () async {
                      ref.invalidate(myBookingsProvider(_tab));
                      try {
                        await ref.read(myBookingsProvider(_tab).future);
                      } catch (_) {}
                    },
                    child: ListView.separated(
                      padding: const EdgeInsets.fromLTRB(AppSpace.s4, 0, AppSpace.s4, AppSpace.s6),
                      itemCount: items.length,
                      separatorBuilder: (_, _) => const SizedBox(height: AppSpace.s3),
                      itemBuilder: (_, i) => _BookingCard(
                        items[i],
                        tab: _tab,
                        onCancel: () => _cancel(items[i]),
                      ),
                    ),
                  ),
          ),
        ),
      ]),
    );
  }
}

class _BookingCard extends StatelessWidget {
  const _BookingCard(this.r, {required this.tab, required this.onCancel});
  final Reservation r;
  final String tab;
  final VoidCallback onCancel;

  (String, Color, Color) _pill(AppColors c) => switch (r.status) {
        ReservationStatus.confirmed => ('Terkonfirmasi', c.availableBg, c.available),
        ReservationStatus.checkedIn => ('Berlangsung', c.brandSubtle, c.brandPrimary),
        ReservationStatus.completed => ('Selesai', c.bgSubtle, c.textSecondary),
        ReservationStatus.cancelled => ('Dibatalkan', c.occupiedBg, c.occupied),
        ReservationStatus.noShow => ('Tidak hadir', c.reservedBg, c.reserved),
      };

  String _when(DateTime nowUtc) {
    final today = Wib.wibDate(nowUtc);
    final day = Wib.wibDate(r.startsAt);
    final label = day == today
        ? 'Hari ini'
        : day == today.add(const Duration(days: 1))
            ? 'Besok'
            : Wib.weekdayDayMonth(day);
    return '$label · ${Wib.hhmm(r.startsAt)} – ${Wib.hhmm(r.endsAt)}';
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final now = AppClock.now().toUtc();
    final (label, bg, fg) = _pill(c);
    final canCheckIn = !now.isBefore(r.checkInOpensAt);
    return Container(
      padding: const EdgeInsets.all(AppSpace.s4),
      decoration: BoxDecoration(
          borderRadius: AppRadius.rLg, border: Border.all(color: c.borderDefault)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(
              child: Text(r.roomName, style: AppText.h3.copyWith(color: c.textPrimary))),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: AppSpace.s3, vertical: AppSpace.s1),
            decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(AppRadius.full)),
            child: Text(label,
                style: AppText.caption.copyWith(
                    color: r.status == ReservationStatus.completed ? c.textSecondary : c.textPrimary,
                    fontWeight: FontWeight.w600)),
          ),
        ]),
        const SizedBox(height: AppSpace.s1),
        Text(r.location, style: AppText.caption.copyWith(color: c.textSecondary)),
        const SizedBox(height: AppSpace.s3),
        Row(children: [
          Icon(LucideIcons.clock, size: 16, color: c.textSecondary),
          const SizedBox(width: AppSpace.s2),
          Expanded(
              child: Text('${_when(now)} · ${r.code}',
                  style: AppText.bodyMedium.copyWith(color: c.textPrimary))),
        ]),
        if (tab == 'upcoming' && r.status == ReservationStatus.confirmed) ...[
          const SizedBox(height: AppSpace.s3),
          Row(children: [
            Expanded(
                child: AppButton(
                    label: 'Batalkan', type: AppButtonType.secondary, onPressed: onCancel)),
            const SizedBox(width: AppSpace.s3),
            Expanded(
              child: AppButton(
                label: 'Check-in',
                // P004 "Early": check-in dibuka 15 menit sebelum mulai.
                onPressed: canCheckIn
                    ? () => context.push(Routes.scanFor(r.roomId, reservationId: r.id))
                    : null,
              ),
            ),
          ]),
          if (!canCheckIn)
            Padding(
              padding: const EdgeInsets.only(top: AppSpace.s2),
              child: Text('Check-in dibuka pukul ${Wib.hhmm(r.checkInOpensAt)}',
                  style: AppText.caption.copyWith(color: c.textSecondary)),
            ),
        ],
        if (tab == 'active' && r.status == ReservationStatus.checkedIn) ...[
          const SizedBox(height: AppSpace.s3),
          AppButton(label: 'Lihat sesi', onPressed: () => context.push(Routes.checkin)),
        ],
      ]),
    );
  }
}
