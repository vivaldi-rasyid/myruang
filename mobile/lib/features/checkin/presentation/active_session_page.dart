import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/router/app_router.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/utils/wib.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_dialog.dart';
import '../../../core/widgets/app_toast.dart';
import '../../../core/widgets/room_status.dart';
import '../../../core/widgets/state_views.dart';
import '../../reservations/domain/reservation.dart';
import '../../reservations/presentation/reservation_providers.dart';
import '../../rooms/presentation/room_providers.dart';

/// Layar sesi check-in aktif (P004): hitung mundur + Check Out.
class ActiveSessionPage extends ConsumerStatefulWidget {
  const ActiveSessionPage({super.key});
  @override
  ConsumerState<ActiveSessionPage> createState() => _ActiveSessionPageState();
}

class _ActiveSessionPageState extends ConsumerState<ActiveSessionPage> {
  Timer? _timer;
  bool _busy = false;
  bool _ended = false; // waktu habis → check-out otomatis

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      final s = ref.read(activeSessionProvider).value;
      if (s != null && s.remaining() == 0 && !_ended) {
        _ended = true;
        // Server melakukan auto-checkout (sweeper ≤ 60 dtk): muat ulang status.
        ref.read(activeSessionProvider.notifier).reload();
      }
      setState(() {});
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _checkOut(ActiveSession s) async {
    final ok = await showAppDialog(
      context,
      title: 'Check out sekarang?',
      message: 'Ruangan akan langsung ditandai tersedia untuk mahasiswa lain.',
      confirmLabel: 'Check out',
    );
    if (!ok || !mounted) return;
    setState(() => _busy = true);
    try {
      await ref.read(reservationRepositoryProvider).checkOut(s.reservation.id);
      ref.read(activeSessionProvider.notifier).clear();
      ref.invalidate(availableNowProvider);
      if (!mounted) return;
      showAppToast(context, 'Check-out berhasil. Terima kasih!', type: ToastType.success);
      context.go(Routes.home);
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        showAppToast(context, ApiException.from(e).message, type: ToastType.error);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final async = ref.watch(activeSessionProvider);
    final live = ref.watch(liveStatusProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Sesi check-in'),
        leading: BackButton(onPressed: () => context.canPop() ? context.pop() : context.go(Routes.home)),
      ),
      body: async.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ErrorState(error: e, onRetry: () => ref.invalidate(activeSessionProvider)),
        data: (s) {
          if (s == null) {
            return EmptyState(
              icon: _ended ? LucideIcons.circleCheck : LucideIcons.qrCode,
              title: _ended ? 'Sesi telah berakhir' : 'Tidak ada sesi aktif',
              message: _ended
                  ? 'Waktu pemakaian habis dan Anda telah check-out otomatis.'
                  : 'Pindai QR ruangan untuk memulai check-in.',
              actionLabel: 'Pindai QR',
              onAction: () => context.pushReplacement(Routes.scan),
            );
          }
          final r = s.reservation;
          final left = s.remaining();
          final progress = s.totalSeconds <= 0 ? 0.0 : (left / s.totalSeconds).clamp(0.0, 1.0);
          final st = live[r.roomId] ?? RoomStatus.occupied;
          return ListView(padding: const EdgeInsets.all(AppSpace.s4), children: [
            Row(children: [
              Expanded(
                child: Semantics(
                    header: true,
                    child: Text(r.roomName, style: AppText.h1.copyWith(color: c.textPrimary))),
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
            const SizedBox(height: AppSpace.s8),
            Center(
              child: Semantics(
                label: 'Sisa waktu ${Wib.countdown(left)}',
                child: SizedBox(
                  width: 240,
                  height: 240,
                  child: CustomPaint(
                    painter: _RingPainter(progress, c.brandPrimary, c.borderDefault),
                    child: Center(
                      child: Column(mainAxisSize: MainAxisSize.min, children: [
                        ExcludeSemantics(
                            child: Text(Wib.countdown(left),
                                style: AppText.display.copyWith(color: c.textPrimary))),
                        Text('sisa waktu',
                            style: AppText.bodyMedium.copyWith(color: c.textSecondary)),
                      ]),
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(height: AppSpace.s4),
            Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              Icon(LucideIcons.clock, size: 16, color: c.textSecondary),
              const SizedBox(width: AppSpace.s2),
              Text(
                  left == 0
                      ? 'Waktu habis — check-out otomatis'
                      : '${r.isWalkIn ? 'Sesi' : 'Booking'} berakhir ${Wib.hhmm(r.endsAt)}',
                  style: AppText.bodyMedium.copyWith(color: c.textSecondary)),
            ]),
            const SizedBox(height: AppSpace.s8),
            AppButton(label: 'Check Out', loading: _busy, onPressed: () => _checkOut(s)),
          ]);
        },
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  _RingPainter(this.progress, this.fg, this.bg);
  final double progress;
  final Color fg, bg;

  @override
  void paint(Canvas canvas, Size size) {
    const w = 14.0;
    final rect = Offset.zero & size;
    final r = rect.deflate(w / 2);
    final base = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = w
      ..color = bg;
    final arc = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = w
      ..strokeCap = StrokeCap.round
      ..color = fg;
    canvas.drawArc(r, 0, math.pi * 2, false, base);
    canvas.drawArc(r, -math.pi / 2, math.pi * 2 * progress, false, arc);
  }

  @override
  bool shouldRepaint(_RingPainter o) => o.progress != progress || o.fg != fg || o.bg != bg;
}
