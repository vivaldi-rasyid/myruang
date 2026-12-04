import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme/tokens.dart';

/// Input Figma: label di atas, state Default/Focus/Error/Disabled.
/// Error = ikon + pesan (tidak hanya warna).
class AppTextField extends StatelessWidget {
  const AppTextField({
    super.key,
    required this.label,
    this.controller,
    this.hint,
    this.errorText,
    this.obscureText = false,
    this.enabled = true,
    this.keyboardType,
    this.textInputAction,
    this.onChanged,
    this.onSubmitted,
    this.suffix,
    this.autofillHints,
  });

  final String label;
  final TextEditingController? controller;
  final String? hint;
  final String? errorText;
  final bool obscureText, enabled;
  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final ValueChanged<String>? onChanged, onSubmitted;
  final Widget? suffix;
  final Iterable<String>? autofillHints;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final hasError = errorText != null && errorText!.isNotEmpty;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: AppText.label.copyWith(color: c.textPrimary)),
        const SizedBox(height: AppSpace.s2),
        TextField(
          controller: controller,
          obscureText: obscureText,
          enabled: enabled,
          keyboardType: keyboardType,
          textInputAction: textInputAction,
          onChanged: onChanged,
          onSubmitted: onSubmitted,
          autofillHints: autofillHints,
          style: AppText.bodyLarge.copyWith(color: c.textPrimary),
          decoration: InputDecoration(
            hintText: hint,
            suffixIcon: suffix,
            fillColor: enabled ? c.bgDefault : c.bgSubtle,
            enabledBorder: hasError
                ? OutlineInputBorder(
                    borderRadius: AppRadius.rMd,
                    borderSide: BorderSide(color: c.occupied))
                : null,
          ),
        ),
        if (hasError) ...[
          const SizedBox(height: AppSpace.s1),
          Row(children: [
            Icon(LucideIcons.circleAlert, size: 16, color: c.occupied),
            const SizedBox(width: AppSpace.s1),
            Expanded(
                child: Text(errorText!,
                    style: AppText.caption.copyWith(color: c.occupied))),
          ]),
        ],
      ],
    );
  }
}
