import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../network/api_exception.dart';
import '../theme/tokens.dart';
import 'app_button.dart';

class _StateView extends StatelessWidget {
  const _StateView({
    required this.icon,
    required this.title,
    required this.message,
    this.actionLabel,
    this.onAction,
    this.actionType = AppButtonType.secondary,
    this.iconColor,
  });
  final IconData icon;
  final String title, message;
  final String? actionLabel;
  final VoidCallback? onAction;
  final AppButtonType actionType;
  final Color? iconColor;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(AppSpace.s6),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, size: 48, color: iconColor ?? c.textMuted),
          const SizedBox(height: AppSpace.s4),
          Text(title,
              textAlign: TextAlign.center,
              style: AppText.h3.copyWith(color: c.textPrimary)),
          const SizedBox(height: AppSpace.s2),
          Text(message,
              textAlign: TextAlign.center,
              style: AppText.bodyMedium.copyWith(color: c.textSecondary)),
          if (actionLabel != null) ...[
            const SizedBox(height: AppSpace.s6),
            AppButton(
                label: actionLabel!,
                onPressed: onAction,
                type: actionType,
                expand: false),
          ],
        ]),
      ),
    );
  }
}

/// Figma `EmptyState`.
class EmptyState extends StatelessWidget {
  const EmptyState({
    super.key,
    required this.title,
    required this.message,
    this.icon = LucideIcons.searchX,
    this.actionLabel,
    this.onAction,
  });
  final String title, message;
  final IconData icon;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => _StateView(
      icon: icon,
      title: title,
      message: message,
      actionLabel: actionLabel,
      onAction: onAction);
}

/// Figma `ErrorState` — tombol utama "Coba lagi".
class ErrorState extends StatelessWidget {
  const ErrorState({super.key, this.message, this.error, this.onRetry});
  final String? message;

  /// Bila diberikan, pesan diambil dari [ApiException].
  final Object? error;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final api = error == null ? null : ApiException.from(error!);
    return _StateView(
      icon: api?.isNetwork == true ? LucideIcons.wifiOff : LucideIcons.circleAlert,
      iconColor: context.colors.occupied,
      title: api?.isNetwork == true ? 'Tidak ada koneksi' : 'Gagal memuat',
      message: message ?? api?.message ?? 'Terjadi kesalahan. Coba lagi.',
      actionLabel: onRetry == null ? null : 'Coba lagi',
      onAction: onRetry,
      actionType: AppButtonType.primary,
    );
  }
}
