import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/router/app_router.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/utils/wib.dart';
import '../../../core/widgets/app_button.dart';
import '../domain/reservation.dart';

class BookingSuccessPage extends StatelessWidget {
  const BookingSuccessPage(this.reservation, {super.key});
  final Reservation reservation;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final r = reservation;
    final day = Wib.wibDate(r.startsAt);
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(AppSpace.s6),
          child: Column(children: [
            const Spacer(),
            Container(
              width: 96,
              height: 96,
              decoration: BoxDecoration(color: c.availableBg, shape: BoxShape.circle),
              child: Icon(LucideIcons.circleCheck, size: 48, color: c.available),
            ),
            const SizedBox(height: AppSpace.s6),
            Semantics(
                header: true,
                child: Text('Pesanan berhasil', style: AppText.h1.copyWith(color: c.textPrimary))),
            const SizedBox(height: AppSpace.s2),
            Text('Kode pesanan', style: AppText.bodyMedium.copyWith(color: c.textSecondary)),
            Text(r.code, style: AppText.display.copyWith(color: c.brandPrimary)),
            const SizedBox(height: AppSpace.s6),
            Container(
              padding: const EdgeInsets.all(AppSpace.s4),
              decoration: BoxDecoration(color: c.bgSubtle, borderRadius: AppRadius.rLg),
              child: Column(children: [
                _Row('Ruangan', r.roomName),
                _Row('Lokasi', r.location),
                _Row('Tanggal', Wib.weekdayDayMonth(day)),
                _Row('Waktu', '${Wib.hhmm(r.startsAt)} – ${Wib.hhmm(r.endsAt)}'),
                _Row('Check-in dibuka', Wib.hhmm(r.checkInOpensAt)),
              ]),
            ),
            const Spacer(),
            AppButton(
                label: 'Kembali ke beranda', onPressed: () => context.go(Routes.home)),
          ]),
        ),
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row(this.k, this.v);
  final String k, v;
  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpace.s1),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(k, style: AppText.bodyMedium.copyWith(color: c.textSecondary)),
        const SizedBox(width: AppSpace.s3),
        Expanded(
            child: Text(v,
                textAlign: TextAlign.end,
                style: AppText.label.copyWith(color: c.textPrimary))),
      ]),
    );
  }
}
