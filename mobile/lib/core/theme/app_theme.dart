import 'package:flutter/material.dart';

import 'tokens.dart';

class AppTheme {
  const AppTheme._();

  static ThemeData get light => _build(AppColors.light, Brightness.light);
  static ThemeData get dark => _build(AppColors.dark, Brightness.dark);

  static ThemeData _build(AppColors c, Brightness b) {
    final scheme = ColorScheme(
      brightness: b,
      primary: c.brandPrimary,
      onPrimary: c.onBrand,
      secondary: c.brandPrimary,
      onSecondary: c.onBrand,
      error: c.occupied,
      onError: c.onBrand,
      surface: c.bgDefault,
      onSurface: c.textPrimary,
      outline: c.borderDefault,
      surfaceContainerHighest: c.bgSubtle,
    );
    final textTheme = TextTheme(
      displaySmall: AppText.display,
      headlineMedium: AppText.h1,
      titleLarge: AppText.h2,
      titleMedium: AppText.h3,
      bodyLarge: AppText.bodyLarge,
      bodyMedium: AppText.bodyMedium,
      bodySmall: AppText.caption,
      labelLarge: AppText.button,
      labelMedium: AppText.label,
    ).apply(bodyColor: c.textPrimary, displayColor: c.textPrimary);

    OutlineInputBorder border(Color color, [double w = 1]) => OutlineInputBorder(
          borderRadius: AppRadius.rMd,
          borderSide: BorderSide(color: color, width: w),
        );

    return ThemeData(
      useMaterial3: true,
      brightness: b,
      colorScheme: scheme,
      scaffoldBackgroundColor: c.bgDefault,
      fontFamily: AppFonts.body,
      textTheme: textTheme,
      extensions: [c],
      dividerColor: c.borderDefault,
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: c.bgDefault,
        contentPadding: const EdgeInsets.symmetric(
            horizontal: AppSpace.s4, vertical: AppSpace.s3),
        hintStyle: AppText.bodyLarge.copyWith(color: c.textMuted),
        border: border(c.borderDefault),
        enabledBorder: border(c.borderDefault),
        focusedBorder: border(c.brandPrimary, 2),
        errorBorder: border(c.occupied),
        focusedErrorBorder: border(c.occupied, 2),
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: c.bgDefault,
        foregroundColor: c.textPrimary,
        elevation: 0,
        scrolledUnderElevation: 0,
        titleTextStyle: AppText.h3.copyWith(color: c.textPrimary),
      ),
    );
  }
}
