import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/router/app_router.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/widgets/app_dialog.dart';
import '../../../core/widgets/app_toast.dart';
import 'profile_page.dart';

class SettingsPage extends ConsumerWidget {
  const SettingsPage({super.key});

  static const _themeLabels = {
    ThemeMode.system: 'Ikuti sistem',
    ThemeMode.light: 'Terang',
    ThemeMode.dark: 'Gelap',
  };

  Future<void> _pickTheme(BuildContext context, WidgetRef ref) async {
    final current = ref.read(themeModeProvider);
    final picked = await showModalBottomSheet<ThemeMode>(
      context: context,
      showDragHandle: true,
      builder: (ctx) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          for (final m in ThemeMode.values)
            ListTile(
              title: Text(_themeLabels[m]!),
              trailing: m == current
                  ? Icon(LucideIcons.check, color: context.colors.brandPrimary)
                  : null,
              onTap: () => Navigator.of(ctx).pop(m),
            ),
        ]),
      ),
    );
    if (picked != null) await ref.read(themeModeProvider.notifier).set(picked);
  }

  Future<void> _clearHistory(BuildContext context, WidgetRef ref) async {
    final ok = await showAppDialog(
      context,
      title: 'Hapus riwayat pencarian?',
      message: 'Seluruh riwayat pencarian Anda akan dihapus.',
      confirmLabel: 'Hapus',
      destructive: true,
    );
    if (!ok || !context.mounted) return;
    try {
      await ref.read(authRepositoryProvider).clearSearchHistory();
      if (context.mounted) {
        showAppToast(context, 'Riwayat pencarian dihapus.',
            type: ToastType.success);
      }
    } catch (e) {
      if (context.mounted) {
        showAppToast(context, ApiException.from(e).message,
            type: ToastType.error);
      }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final mode = ref.watch(themeModeProvider);

    Widget section(String t) => Padding(
          padding: const EdgeInsets.only(
              top: AppSpace.s4, bottom: AppSpace.s2, left: AppSpace.s1),
          child: Text(t, style: AppText.label.copyWith(color: c.textSecondary)),
        );

    return Scaffold(
      appBar: AppBar(title: const Text('Pengaturan')),
      body: ListView(padding: const EdgeInsets.all(AppSpace.s4), children: [
        section('Tampilan'),
        SettingsGroup(children: [
          SettingsRow(LucideIcons.sun, 'Tema', () => _pickTheme(context, ref),
              value: _themeLabels[mode]),
        ]),
        section('Akun'),
        SettingsGroup(children: [
          SettingsRow(LucideIcons.lock, 'Ubah kata sandi',
              () => context.push(Routes.changePassword)),
          SettingsRow(LucideIcons.trash2, 'Hapus riwayat pencarian',
              () => _clearHistory(context, ref)),
        ]),
        const SizedBox(height: AppSpace.s4),
        Center(
            child: Text('MyRuang v1.0.0',
                style: AppText.caption.copyWith(color: c.textMuted))),
      ]),
    );
  }
}
