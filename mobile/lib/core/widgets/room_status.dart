import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme/tokens.dart';

/// Status ruangan. Selalu tampil dengan ikon + label (tidak hanya warna).
enum RoomStatus {
  available('Tersedia', LucideIcons.circleCheck),
  reserved('Dipesan', LucideIcons.clock),
  occupied('Terisi', LucideIcons.circleX);

  const RoomStatus(this.label, this.icon);
  final String label;
  final IconData icon;

  /// Dari nilai API (`AVAILABLE|RESERVED|OCCUPIED`).
  static RoomStatus fromApi(String? v) => switch (v) {
        'RESERVED' => RoomStatus.reserved,
        'OCCUPIED' => RoomStatus.occupied,
        _ => RoomStatus.available,
      };

  Color color(AppColors c) => switch (this) {
        RoomStatus.available => c.available,
        RoomStatus.reserved => c.reserved,
        RoomStatus.occupied => c.occupied,
      };

  Color background(AppColors c) => switch (this) {
        RoomStatus.available => c.availableBg,
        RoomStatus.reserved => c.reservedBg,
        RoomStatus.occupied => c.occupiedBg,
      };
}

/// Figma `StatusBadge`: ikon berwarna status, label `text/primary` (kontras AA).
class StatusBadge extends StatelessWidget {
  const StatusBadge(this.status, {super.key});
  final RoomStatus status;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Semantics(
      label: 'Status ${status.label}',
      child: ExcludeSemantics(
        child: Container(
          padding: const EdgeInsets.symmetric(
              horizontal: AppSpace.s2, vertical: AppSpace.s1),
          decoration: BoxDecoration(
            color: status.background(c),
            borderRadius: BorderRadius.circular(AppRadius.full),
          ),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            Icon(status.icon, size: 14, color: status.color(c)),
            const SizedBox(width: AppSpace.s1),
            Text(status.label,
                style: AppText.caption.copyWith(
                    color: c.textPrimary, fontWeight: FontWeight.w600)),
          ]),
        ),
      ),
    );
  }
}
