import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme/tokens.dart';

/// Figma `BottomNav`: Beranda / Cari / Kalender / Profil.
class AppBottomNav extends StatelessWidget {
  const AppBottomNav({super.key, required this.index, required this.onChanged});
  final int index;
  final ValueChanged<int> onChanged;

  static const _items = [
    (LucideIcons.house, 'Beranda'),
    (LucideIcons.search, 'Cari'),
    (LucideIcons.calendar, 'Kalender'),
    (LucideIcons.user, 'Profil'),
  ];

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return NavigationBarTheme(
      data: NavigationBarThemeData(
        backgroundColor: c.bgDefault,
        indicatorColor: c.brandSubtle,
        surfaceTintColor: Colors.transparent,
        labelTextStyle: WidgetStateProperty.resolveWith((s) =>
            AppText.caption.copyWith(
                color: s.contains(WidgetState.selected)
                    ? c.brandPrimary
                    : c.textSecondary,
                fontWeight: FontWeight.w600)),
        iconTheme: WidgetStateProperty.resolveWith((s) => IconThemeData(
            size: 24,
            color: s.contains(WidgetState.selected)
                ? c.brandPrimary
                : c.textSecondary)),
      ),
      child: NavigationBar(
        selectedIndex: index,
        onDestinationSelected: onChanged,
        destinations: [
          for (final (icon, label) in _items)
            NavigationDestination(icon: Icon(icon), label: label),
        ],
      ),
    );
  }
}
