import 'package:flutter/material.dart';

import '../theme/tokens.dart';
import 'app_button.dart';

/// Figma `Dialog` (Default/Destructive). Mengembalikan `true` bila dikonfirmasi.
Future<bool> showAppDialog(
  BuildContext context, {
  required String title,
  required String message,
  String confirmLabel = 'Ya',
  String cancelLabel = 'Batal',
  bool destructive = false,
  IconData? confirmIcon, // aksi destruktif: default ikon Trash2 (lihat AppButton)
}) async {
  final c = context.colors;
  final res = await showDialog<bool>(
    context: context,
    barrierColor: c.overlay,
    builder: (ctx) => Dialog(
      backgroundColor: c.bgDefault,
      shape: RoundedRectangleBorder(borderRadius: AppRadius.rXl),
      child: Padding(
        padding: const EdgeInsets.all(AppSpace.s6),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Text(title,
              textAlign: TextAlign.center,
              style: AppText.h2.copyWith(color: c.textPrimary)),
          const SizedBox(height: AppSpace.s2),
          Text(message,
              textAlign: TextAlign.center,
              style: AppText.bodyMedium.copyWith(color: c.textSecondary)),
          const SizedBox(height: AppSpace.s6),
          AppButton(
            label: confirmLabel,
            type: destructive ? AppButtonType.danger : AppButtonType.primary,
            icon: confirmIcon,
            onPressed: () => Navigator.of(ctx).pop(true),
          ),
          const SizedBox(height: AppSpace.s2),
          AppButton(
            label: cancelLabel,
            type: AppButtonType.ghost,
            onPressed: () => Navigator.of(ctx).pop(false),
          ),
        ]),
      ),
    ),
  );
  return res ?? false;
}
