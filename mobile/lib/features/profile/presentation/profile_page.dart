import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/providers.dart';
import '../../../core/router/app_router.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/widgets/app_dialog.dart';
import '../../auth/domain/user.dart';
import '../../notifications/presentation/notification_providers.dart';

String initialsOf(String name) {
  final parts =
      name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
  if (parts.isEmpty) return '?';
  if (parts.length == 1) return parts.first[0].toUpperCase();
  return (parts.first[0] + parts.last[0]).toUpperCase();
}

class ProfilePage extends ConsumerWidget {
  const ProfilePage({super.key});

  Future<void> _logout(BuildContext context, WidgetRef ref) async {
    final ok = await showAppDialog(
      context,
      title: 'Keluar dari akun?',
      message: 'Anda perlu masuk lagi untuk memakai MyRuang.',
      confirmLabel: 'Keluar',
      destructive: true,
      confirmIcon: LucideIcons.logOut,
    );
    if (ok) await ref.read(sessionProvider.notifier).logout();
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final user = ref.watch(sessionProvider).user;
    if (user == null) return const SizedBox.shrink();

    final unread = ref.watch(unreadCountProvider).value ?? 0;
    return Scaffold(
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.all(AppSpace.s4), children: [
          const SizedBox(height: AppSpace.s4),
          Center(
            child: Semantics(
              label: 'Avatar ${user.name}',
              child: CircleAvatar(
                radius: 40,
                backgroundColor: c.brandSubtle,
                child: Text(initialsOf(user.name),
                    style: AppText.h1.copyWith(color: c.brandPrimary)),
              ),
            ),
          ),
          const SizedBox(height: AppSpace.s3),
          Center(
              child: Text(user.name,
                  textAlign: TextAlign.center,
                  style: AppText.h2.copyWith(color: c.textPrimary))),
          const SizedBox(height: AppSpace.s1),
          Center(
              child: Text(user.email,
                  style: AppText.bodyMedium.copyWith(color: c.textSecondary))),
          if (user.nimNip != null)
            Center(
                child: Text(
                    '${user.role == UserRole.admin ? 'NIP' : 'NIM'} ${user.nimNip}',
                    style: AppText.caption.copyWith(color: c.textMuted))),
          const SizedBox(height: AppSpace.s6),
          _Group(children: [
            _Row(LucideIcons.calendar, 'Pesanan saya', () => context.push(Routes.bookings)),
            _Row(LucideIcons.bookmark, 'Ruangan tersimpan', () => context.push(Routes.saved)),
            _Row(LucideIcons.bell, 'Notifikasi', () => context.push(Routes.notifications),
                trailing: unread > 0 ? '$unread baru' : null),
            _Row(LucideIcons.settings, 'Pengaturan',
                () => context.push(Routes.settings)),
            _Row(LucideIcons.headset, 'Customer service', () => context.push(Routes.support)),
          ]),
          const SizedBox(height: AppSpace.s4),
          _Group(children: [
            _Row(LucideIcons.logOut, 'Keluar', () => _logout(context, ref),
                danger: true, chevron: false),
          ]),
        ]),
      ),
    );
  }
}

class _Group extends StatelessWidget {
  const _Group({required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      decoration: BoxDecoration(
        borderRadius: AppRadius.rLg,
        border: Border.all(color: c.borderDefault),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(children: [
        for (var i = 0; i < children.length; i++) ...[
          if (i > 0) Divider(height: 1, color: c.borderDefault),
          children[i],
        ]
      ]),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row(this.icon, this.label, this.onTap,
      {this.danger = false, this.chevron = true, this.trailing});
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool danger, chevron;
  final String? trailing;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final color = danger ? c.occupied : c.textPrimary;
    return InkWell(
      onTap: onTap,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 52),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: AppSpace.s4),
          child: Row(children: [
            Icon(icon, size: 20, color: danger ? c.occupied : c.textSecondary),
            const SizedBox(width: AppSpace.s3),
            Expanded(
                child: Text(label,
                    style: AppText.bodyLarge.copyWith(color: color))),
            if (trailing != null)
              Text(trailing!,
                  style: AppText.bodyMedium.copyWith(color: c.textSecondary)),
            if (chevron)
              Icon(LucideIcons.chevronRight, size: 20, color: c.textMuted),
          ]),
        ),
      ),
    );
  }
}

/// Dipakai ulang oleh Pengaturan.
class SettingsRow extends StatelessWidget {
  const SettingsRow(this.icon, this.label, this.onTap, {super.key, this.value});
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final String? value;

  @override
  Widget build(BuildContext context) =>
      _Row(icon, label, onTap, trailing: value);
}

class SettingsGroup extends StatelessWidget {
  const SettingsGroup({super.key, required this.children});
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => _Group(children: children);
}
