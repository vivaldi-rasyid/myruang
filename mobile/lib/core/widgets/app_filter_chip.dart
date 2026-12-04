import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme/tokens.dart';

/// Figma `FilterChip`: terpilih = latar brand/subtle + ikon centang.
/// Visual setinggi 40 (sesuai Figma) tetapi area sentuh minimal 48 (a11y).
class AppFilterChip extends StatelessWidget {
  const AppFilterChip({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Semantics(
      button: true,
      selected: selected,
      label: label,
      excludeSemantics: true,
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.full),
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 48),
          child: Center(
            widthFactor: 1,
            child: Container(
              constraints: const BoxConstraints(minHeight: 40),
              padding: const EdgeInsets.symmetric(horizontal: AppSpace.s4),
              decoration: BoxDecoration(
                color: selected ? c.brandSubtle : c.bgDefault,
                borderRadius: BorderRadius.circular(AppRadius.full),
                border: Border.all(color: selected ? c.brandPrimary : c.borderDefault),
              ),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                if (selected) ...[
                  Icon(LucideIcons.check, size: 16, color: c.brandPrimary),
                  const SizedBox(width: AppSpace.s1),
                ],
                Flexible(
                  child: Text(label,
                      style: AppText.label
                          .copyWith(color: selected ? c.brandPrimary : c.textPrimary)),
                ),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}
