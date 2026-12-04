import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme/tokens.dart';

enum AppButtonType { primary, secondary, ghost, danger }

/// Tombol Figma `Button` (tinggi 48; Primary/Secondary/Ghost/Danger;
/// state Default/Pressed/Disabled/Loading).
class AppButton extends StatelessWidget {
  const AppButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.type = AppButtonType.primary,
    this.loading = false,
    this.icon,
    this.expand = true,
  });

  final String label;
  final VoidCallback? onPressed;
  final AppButtonType type;
  final bool loading;
  final IconData? icon;
  final bool expand;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final enabled = onPressed != null && !loading;
    Color bg, fg;
    BorderSide side = BorderSide.none;
    switch (type) {
      case AppButtonType.primary:
        bg = c.brandPrimary;
        fg = c.onBrand;
      case AppButtonType.secondary:
        // Sinkron Figma (keputusan user, Unit 8.2): isi brand/subtle, tanpa garis.
        bg = c.brandSubtle;
        fg = c.brandPrimary;
      case AppButtonType.ghost:
        bg = Colors.transparent;
        fg = c.brandPrimary;
      case AppButtonType.danger:
        // Keputusan user 2026-12-04: outline merah tua + ikon (bukan solid) agar
        // berbeda dari Primary yang kini juga merah. Disinkronkan dengan Figma Unit 8.2.
        bg = c.bgDefault;
        fg = c.dangerFg;
        side = BorderSide(color: c.dangerFg, width: 1.5);
    }
    // Danger selalu berikon (aksesibilitas: tidak hanya bergantung warna).
    final effectiveIcon =
        icon ?? (type == AppButtonType.danger ? LucideIcons.trash2 : null);
    // Disabled: warna netral (bukan hanya opacity) agar tetap terbaca.
    final disabledBg = type == AppButtonType.ghost ? Colors.transparent : c.bgSubtle;
    final disabledFg = c.textMuted;
    final disabledSide =
        type == AppButtonType.danger ? BorderSide(color: c.borderDefault, width: 1.5) : side;

    final child = loading
        ? SizedBox(
            width: 20,
            height: 20,
            child: CircularProgressIndicator(strokeWidth: 2.5, color: fg),
          )
        : Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (effectiveIcon != null) ...[
                Icon(effectiveIcon, size: 20),
                const SizedBox(width: AppSpace.s2)
              ],
              Flexible(child: Text(label, overflow: TextOverflow.ellipsis)),
            ],
          );

    final style = ButtonStyle(
      minimumSize: WidgetStatePropertyAll(Size(expand ? double.infinity : 0, 48)),
      padding: const WidgetStatePropertyAll(
          EdgeInsets.symmetric(horizontal: AppSpace.s6)),
      textStyle: WidgetStatePropertyAll(AppText.button),
      elevation: const WidgetStatePropertyAll(0),
      shape: WidgetStatePropertyAll(RoundedRectangleBorder(borderRadius: AppRadius.rMd)),
      side: WidgetStateProperty.resolveWith((s) =>
          s.contains(WidgetState.disabled) && !loading ? disabledSide : side),
      backgroundColor: WidgetStateProperty.resolveWith((s) =>
          s.contains(WidgetState.disabled) && !loading ? disabledBg : bg),
      foregroundColor: WidgetStateProperty.resolveWith((s) =>
          s.contains(WidgetState.disabled) && !loading ? disabledFg : fg),
      overlayColor: WidgetStatePropertyAll(fg.withValues(alpha: 0.12)),
    );

    return Semantics(
      button: true,
      enabled: enabled,
      child: ElevatedButton(
        onPressed: enabled ? onPressed : null,
        style: style,
        child: child,
      ),
    );
  }
}
