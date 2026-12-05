import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/tokens.dart';
import '../../../core/utils/wib.dart';
import 'schedule_providers.dart';
import '../../../core/utils/app_clock.dart';

/// Perkiraan keramaian per jam hari ini (FR-X01). Heuristik riwayat 8 minggu.
/// Tingkat ditandai dengan batang + teks (tidak hanya warna).
class PredictionCard extends ConsumerWidget {
  const PredictionCard(this.roomId, {super.key, this.now});
  final String roomId;
  final DateTime? now;

  static String levelLabel(String l) => switch (l) {
        'HIGH' => 'ramai',
        'MEDIUM' => 'sedang',
        _ => 'lengang',
      };

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final date = Wib.ymd(Wib.wibDate(now ?? AppClock.now().toUtc()));
    final async = ref.watch(predictionProvider((roomId: roomId, date: date)));
    // Pelengkap: bila gagal / memuat, bagian ini tidak ditampilkan.
    final p = async.value;
    if (p == null || p.hours.isEmpty) return const SizedBox.shrink();

    Color color(String l) => switch (l) {
          'HIGH' => c.occupied,
          'MEDIUM' => c.reserved,
          _ => c.available,
        };

    final summary = p.hours
        .map((h) => '${h.hour.toString().padLeft(2, '0')}.00 ${levelLabel(h.level)}')
        .join(', ');
    final best = p.bestHours.map((h) => '${h.toString().padLeft(2, '0')}:00').join(', ');

    return Padding(
      padding: const EdgeInsets.only(top: AppSpace.s6),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Semantics(
            header: true,
            child: Text('Perkiraan keramaian hari ini',
                style: AppText.h3.copyWith(color: c.textPrimary))),
        const SizedBox(height: AppSpace.s3),
        Semantics(
          label: 'Perkiraan keramaian per jam: $summary',
          child: ExcludeSemantics(
            child: SizedBox(
              height: 72,
              child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                for (final h in p.hours)
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 1),
                      child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
                        Container(
                          height: 8 + 40 * h.probability.clamp(0.0, 1.0),
                          decoration: BoxDecoration(
                              color: color(h.level),
                              borderRadius: BorderRadius.circular(3)),
                        ),
                        const SizedBox(height: 2),
                        Text('${h.hour}',
                            style: AppText.caption.copyWith(color: c.textMuted, fontSize: 10)),
                      ]),
                    ),
                  ),
              ]),
            ),
          ),
        ),
        const SizedBox(height: AppSpace.s2),
        Wrap(spacing: AppSpace.s3, children: [
          for (final (l, label) in const [('LOW', 'Lengang'), ('MEDIUM', 'Sedang'), ('HIGH', 'Ramai')])
            Row(mainAxisSize: MainAxisSize.min, children: [
              Container(
                  width: 10,
                  height: 10,
                  decoration: BoxDecoration(color: color(l), borderRadius: BorderRadius.circular(2))),
              const SizedBox(width: AppSpace.s1),
              Text(label, style: AppText.caption.copyWith(color: c.textSecondary)),
            ]),
        ]),
        if (p.bestHours.isNotEmpty) ...[
          const SizedBox(height: AppSpace.s2),
          Text('Waktu paling lengang: $best',
              style: AppText.label.copyWith(color: c.textPrimary)),
        ],
        const SizedBox(height: AppSpace.s1),
        Text(
            p.confidence == 'LOW'
                ? 'Estimasi kasar: riwayat ruangan ini masih sedikit.'
                : 'Estimasi berdasarkan riwayat pemakaian 8 minggu terakhir.',
            style: AppText.caption.copyWith(color: c.textMuted)),
      ]),
    );
  }
}
