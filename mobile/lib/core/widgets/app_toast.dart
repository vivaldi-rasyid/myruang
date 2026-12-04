import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme/tokens.dart';

enum ToastType { success, error, info }

/// Figma `Toast` (Success/Error/Info) — ikon + teks, via SnackBar.
void showAppToast(BuildContext context, String message,
    {ToastType type = ToastType.info}) {
  final c = context.colors;
  final (icon, color, bg) = switch (type) {
    ToastType.success => (LucideIcons.circleCheck, c.available, c.availableBg),
    ToastType.error => (LucideIcons.circleAlert, c.occupied, c.occupiedBg),
    ToastType.info => (LucideIcons.info, c.brandPrimary, c.brandSubtle),
  };
  final messenger = ScaffoldMessenger.of(context);
  messenger
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      behavior: SnackBarBehavior.floating,
      backgroundColor: bg,
      elevation: 0,
      shape: RoundedRectangleBorder(
          borderRadius: AppRadius.rMd, side: BorderSide(color: color)),
      margin: const EdgeInsets.all(AppSpace.s4),
      content: Row(children: [
        Icon(icon, color: color, size: 20),
        const SizedBox(width: AppSpace.s3),
        Expanded(
            child: Text(message,
                style: AppText.bodyMedium.copyWith(color: c.textPrimary))),
      ]),
    ));
}
