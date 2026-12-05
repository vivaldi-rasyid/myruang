import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/config/env.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/app_router.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/utils/wib.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_toast.dart';
import '../../../core/widgets/room_status.dart';
import '../../../core/widgets/skeleton.dart';
import '../../../core/widgets/state_views.dart';
import '../../rooms/domain/room.dart';
import '../../rooms/presentation/facility_icon.dart';
import '../../rooms/presentation/room_providers.dart';
import '../domain/reservation.dart';
import 'reservation_providers.dart';
import '../../schedule/presentation/prediction_card.dart';
import '../../../core/utils/app_clock.dart';

class RoomDetailPage extends ConsumerStatefulWidget {
  const RoomDetailPage(this.roomId, {super.key});
  final String roomId;
  @override
  ConsumerState<RoomDetailPage> createState() => _RoomDetailPageState();
}

class _RoomDetailPageState extends ConsumerState<RoomDetailPage> {
  bool _busy = false;
  final _pageCtl = PageController();
  int _img = 0;

  @override
  void dispose() {
    _pageCtl.dispose();
    super.dispose();
  }

  /// Teks banner status (Figma: "Kosong sampai 15:30" / "Sedang dipakai · perkiraan kosong 14:00").
  String bannerText(Room r, RoomStatus st, RoomDetailExtras x, DateTime now) {
    if (st == RoomStatus.available) {
      final next = x.schedule
          .where((s) => s.startsAt.isAfter(now))
          .map((s) => s.startsAt)
          .fold<DateTime?>(null, (a, b) => a == null || b.isBefore(a) ? b : a);
      return next == null
          ? 'Kosong, tidak ada jadwal dalam 24 jam ke depan'
          : 'Kosong sampai ${Wib.hhmm(next)}';
    }
    final label = st == RoomStatus.reserved ? 'Sedang dipesan' : 'Sedang dipakai';
    return r.until == null
        ? label
        : '$label · perkiraan kosong ${Wib.hhmm(r.until!)}';
  }

  Future<void> _statusAction(String action) async {
    setState(() => _busy = true);
    try {
      final res = await ref
          .read(reservationRepositoryProvider)
          .statusAction(widget.roomId, action);
      if (!mounted) return;
      ref.read(liveStatusProvider.notifier).put(widget.roomId, RoomStatus.fromApi(res.status));
      showAppToast(
        context,
        res.effective
            ? 'Terima kasih, status ruangan diperbarui.'
            : 'Laporan Anda tercatat, tetapi status ditentukan sumber lain (admin atau check-in).',
        type: res.effective ? ToastType.success : ToastType.info,
      );
      ref.invalidate(roomDetailProvider(widget.roomId));
    } catch (e) {
      if (mounted) {
        showAppToast(context, ApiException.from(e).message, type: ToastType.error);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final detail = ref.watch(roomDetailProvider(widget.roomId));
    final live = ref.watch(liveStatusProvider);
    final saved = ref.watch(savedOverridesProvider);

    return Scaffold(
      body: detail.when(
        loading: () => SafeArea(
          child: ListView(padding: const EdgeInsets.all(AppSpace.s4), children: const [
            Skeleton(height: 200, width: double.infinity, radius: AppRadius.lg),
            SizedBox(height: AppSpace.s4),
            Skeleton.text(width: 220),
            SizedBox(height: AppSpace.s3),
            Skeleton.row(),
          ]),
        ),
        error: (e, _) => SafeArea(
          child: Column(children: [
            Align(alignment: Alignment.centerLeft, child: BackButton(onPressed: () => context.pop())),
            Expanded(
                child: ApiException.from(e).statusCode == 404
                        ? const EmptyState(
                            title: 'Ruangan tidak ditemukan',
                            message: 'Ruangan ini mungkin sudah tidak tersedia.')
                        : ErrorState(
                            error: e,
                            onRetry: () => ref.invalidate(roomDetailProvider(widget.roomId)))),
          ]),
        ),
        data: (d) {
          final r = d.room;
          final st = effectiveStatus(r, live);
          final isSaved = isRoomSaved(r, saved);
          final active = ref.watch(activeSessionProvider).value;
          final hasActiveHere = active?.reservation.roomId == r.id;
          final images = d.extras.images;
          Widget placeholder() => Center(
              child: Icon(LucideIcons.building, size: 64, color: c.brandPrimary));

          final primary = switch (st) {
            RoomStatus.available =>
              AppButton(label: 'Pesan sekarang', onPressed: () => context.push(Routes.book(r.id))),
            RoomStatus.reserved => AppButton(
                label: 'Pesan slot berikutnya', onPressed: () => context.push(Routes.book(r.id))),
            RoomStatus.occupied => const AppButton(label: 'Sedang terisi', onPressed: null),
          };

          return Column(children: [
            Expanded(
              child: ListView(padding: EdgeInsets.zero, children: [
                Stack(children: [
                  Container(
                    height: 240,
                    color: c.brandSubtle,
                    child: images.isEmpty
                        ? placeholder()
                        : PageView.builder(
                            controller: _pageCtl,
                            itemCount: images.length,
                            onPageChanged: (i) => setState(() => _img = i),
                            itemBuilder: (_, i) => Image.network(
                                Env.resolveAsset(images[i]),
                                fit: BoxFit.cover,
                                errorBuilder: (_, _, _) => placeholder()),
                          ),
                  ),
                  SafeArea(
                    child: Padding(
                      padding: const EdgeInsets.all(AppSpace.s3),
                      child: Material(
                        color: c.bgDefault,
                        shape: const CircleBorder(),
                        child: IconButton(
                          tooltip: 'Kembali',
                          icon: Icon(LucideIcons.arrowLeft, color: c.textPrimary),
                          onPressed: () => context.pop(),
                        ),
                      ),
                    ),
                  ),
                  if (images.length > 1)
                    Positioned(
                      right: AppSpace.s4,
                      bottom: AppSpace.s4,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: AppSpace.s2, vertical: AppSpace.s1),
                        decoration: BoxDecoration(
                            color: c.textPrimary, borderRadius: BorderRadius.circular(AppRadius.full)),
                        child: Text('${_img + 1}/${images.length}',
                            style: AppText.caption.copyWith(color: c.bgDefault)),
                      ),
                    ),
                ]),
                Padding(
                  padding: const EdgeInsets.all(AppSpace.s4),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(
                        child: Semantics(
                            header: true,
                            child: Text(r.displayName,
                                style: AppText.h1.copyWith(color: c.textPrimary))),
                      ),
                      StatusBadge(st),
                    ]),
                    const SizedBox(height: AppSpace.s2),
                    Row(children: [
                      Icon(LucideIcons.mapPin, size: 16, color: c.textSecondary),
                      const SizedBox(width: AppSpace.s1),
                      Expanded(
                          child: Text(r.location,
                              style: AppText.bodyMedium.copyWith(color: c.textSecondary))),
                    ]),
                    const SizedBox(height: AppSpace.s4),
                    _Banner(st, bannerText(r, st, d.extras, AppClock.now().toUtc())),
                    const SizedBox(height: AppSpace.s4),
                    Wrap(spacing: AppSpace.s2, runSpacing: AppSpace.s2, children: [
                      _Pill(LucideIcons.users, '${r.capacity} orang'),
                      for (final f in r.facilities) _Pill(facilityIcon(f), f.name),
                    ]),
                    if ((d.extras.description ?? '').isNotEmpty) ...[
                      const SizedBox(height: AppSpace.s4),
                      Text(d.extras.description!,
                          style: AppText.bodyLarge.copyWith(color: c.textSecondary)),
                    ],
                    const SizedBox(height: AppSpace.s4),
                    Container(
                      padding: const EdgeInsets.all(AppSpace.s4),
                      decoration: BoxDecoration(
                          borderRadius: AppRadius.rLg, border: Border.all(color: c.borderDefault)),
                      child: Row(children: [
                        Icon(LucideIcons.mapPin, color: c.brandPrimary),
                        const SizedBox(width: AppSpace.s3),
                        Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text('Lokasi', style: AppText.h3.copyWith(color: c.textPrimary)),
                          Text(d.extras.address ?? r.location,
                              style: AppText.caption.copyWith(color: c.textSecondary)),
                        ])),
                      ]),
                    ),
                    PredictionCard(r.id),
                    const SizedBox(height: AppSpace.s6),
                    Text('Ada di ruangan ini?',
                        style: AppText.h3.copyWith(color: c.textPrimary)),
                    const SizedBox(height: AppSpace.s1),
                    Text('Bantu mahasiswa lain dengan memperbarui status ruangan.',
                        style: AppText.caption.copyWith(color: c.textSecondary)),
                    const SizedBox(height: AppSpace.s3),
                    if (hasActiveHere)
                      AppButton(
                          label: 'Lihat sesi check-in saya',
                          icon: LucideIcons.timer,
                          onPressed: () => context.push(Routes.checkin))
                    else ...[
                      Row(children: [
                        if (st != RoomStatus.occupied)
                          Expanded(
                            child: AppButton(
                                label: 'Saya masuk',
                                type: AppButtonType.secondary,
                                icon: LucideIcons.logIn,
                                loading: _busy,
                                onPressed: () => _statusAction('enter')),
                          )
                        else ...[
                          Expanded(
                            child: AppButton(
                                label: 'Saya keluar',
                                type: AppButtonType.secondary,
                                icon: LucideIcons.logOut,
                                loading: _busy,
                                onPressed: () => _statusAction('leave')),
                          ),
                          const SizedBox(width: AppSpace.s3),
                          Expanded(
                            child: AppButton(
                                label: 'Masih terisi',
                                type: AppButtonType.secondary,
                                icon: LucideIcons.check,
                                loading: _busy,
                                onPressed: () => _statusAction('confirm')),
                          ),
                        ],
                      ]),
                      const SizedBox(height: AppSpace.s3),
                      AppButton(
                          label: 'Check-in dengan QR',
                          type: AppButtonType.ghost,
                          icon: LucideIcons.qrCode,
                          onPressed: () => context.push(Routes.scanFor(r.id))),
                    ],
                  ]),
                ),
              ]),
            ),
            Container(
              padding: const EdgeInsets.all(AppSpace.s4),
              decoration: BoxDecoration(
                  color: c.bgDefault, border: Border(top: BorderSide(color: c.borderDefault))),
              child: SafeArea(
                top: false,
                child: Row(children: [
                  _SquareButton(
                    icon: LucideIcons.flag,
                    tooltip: 'Laporkan ketidaksesuaian',
                    onTap: () => context.push(Routes.report(r.id)),
                  ),
                  const SizedBox(width: AppSpace.s3),
                  _SquareButton(
                    icon: isSaved ? LucideIcons.bookmarkCheck : LucideIcons.bookmark,
                    tooltip: isSaved ? 'Hapus dari tersimpan' : 'Simpan ruangan',
                    color: isSaved ? c.brandPrimary : null,
                    onTap: () async {
                      try {
                        await ref.read(savedOverridesProvider.notifier).toggle(r);
                      } catch (e) {
                        if (context.mounted) {
                          showAppToast(context, ApiException.from(e).message, type: ToastType.error);
                        }
                      }
                    },
                  ),
                  const SizedBox(width: AppSpace.s3),
                  Expanded(child: primary),
                ]),
              ),
            ),
          ]);
        },
      ),
    );
  }
}

class _Banner extends StatelessWidget {
  const _Banner(this.status, this.text);
  final RoomStatus status;
  final String text;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.all(AppSpace.s3),
        decoration: BoxDecoration(color: status.background(c), borderRadius: AppRadius.rMd),
        child: Row(children: [
          Icon(status.icon, size: 20, color: status.color(c)),
          const SizedBox(width: AppSpace.s2),
          Expanded(child: Text(text, style: AppText.label.copyWith(color: c.textPrimary))),
        ]),
      ),
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill(this.icon, this.label);
  final IconData icon;
  final String label;
  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: AppSpace.s3, vertical: AppSpace.s2),
      decoration: BoxDecoration(
          color: c.bgSubtle, borderRadius: BorderRadius.circular(AppRadius.full)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 16, color: c.textSecondary),
        const SizedBox(width: AppSpace.s2),
        Text(label, style: AppText.bodyMedium.copyWith(color: c.textPrimary)),
      ]),
    );
  }
}

class _SquareButton extends StatelessWidget {
  const _SquareButton({required this.icon, required this.tooltip, required this.onTap, this.color});
  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;
  final Color? color;
  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return SizedBox(
      width: 48,
      height: 48,
      child: DecoratedBox(
        decoration: BoxDecoration(
            shape: BoxShape.circle, border: Border.all(color: c.borderDefault)),
        child: IconButton(
            tooltip: tooltip,
            onPressed: onTap,
            padding: EdgeInsets.zero,
            constraints: const BoxConstraints.tightFor(width: 48, height: 48),
            icon: Icon(icon, size: 20, color: color ?? c.textPrimary)),
      ),
    );
  }
}
