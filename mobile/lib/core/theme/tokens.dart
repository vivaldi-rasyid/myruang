import 'package:flutter/material.dart';

/// Token desain dari Figma (file MyRuang – Design, koleksi Color Light/Dark,
/// Spacing, Radius). Nilai diambil via `get_variable_defs` (Unit 6A).
@immutable
class AppColors extends ThemeExtension<AppColors> {
  const AppColors({
    required this.bgDefault,
    required this.bgSubtle,
    required this.textPrimary,
    required this.textSecondary,
    required this.textMuted,
    required this.borderDefault,
    required this.brandPrimary,
    required this.brandSubtle,
    required this.onBrand,
    required this.available,
    required this.availableBg,
    required this.reserved,
    required this.reservedBg,
    required this.occupied,
    required this.occupiedBg,
    required this.dangerFg,
    required this.overlay,
  });

  final Color bgDefault, bgSubtle;
  final Color textPrimary, textSecondary, textMuted;
  final Color borderDefault;
  final Color brandPrimary, brandSubtle, onBrand;
  final Color available, availableBg;
  final Color reserved, reservedBg;
  final Color occupied, occupiedBg;

  /// Teks/garis tombol Danger (outline merah tua, red-800 di Figma `Primitives/red/800`;
  /// Dark memakai `status/occupied` agar kontras di atas latar gelap).
  final Color dangerFg;
  final Color overlay;

  static const light = AppColors(
    bgDefault: Color(0xFFFFFFFF),
    bgSubtle: Color(0xFFF8FAFC),
    textPrimary: Color(0xFF0F172A),
    textSecondary: Color(0xFF475569),
    textMuted: Color(0xFF64748B), // slate-500, kontras AA di atas putih
    borderDefault: Color(0xFFE2E8F0),
    brandPrimary: Color(0xFFB6252A), // merah Telkom (AA di atas putih)
    brandSubtle: Color(0xFFFDECEC),
    onBrand: Color(0xFFFFFFFF),
    available: Color(0xFF16A34A),
    availableBg: Color(0xFFDCFCE7),
    reserved: Color(0xFFF59E0B),
    reservedBg: Color(0xFFFEF3C7),
    occupied: Color(0xFFDC2626),
    occupiedBg: Color(0xFFFEE2E2),
    dangerFg: Color(0xFF991B1B),
    overlay: Color(0x730F172A), // opacity 45%
  );

  static const dark = AppColors(
    bgDefault: Color(0xFF020617),
    bgSubtle: Color(0xFF0F172A),
    textPrimary: Color(0xFFF8FAFC),
    textSecondary: Color(0xFFCBD5E1),
    textMuted: Color(0xFF94A3B8),
    borderDefault: Color(0xFF334155),
    brandPrimary: Color(0xFFFF6B70),
    brandSubtle: Color(0xFF4C1D1F),
    onBrand: Color(0xFF020617),
    available: Color(0xFF4ADE80),
    availableBg: Color(0xFF166534),
    reserved: Color(0xFFFBBF24),
    reservedBg: Color(0xFF92400E),
    occupied: Color(0xFFF87171),
    occupiedBg: Color(0xFF991B1B),
    dangerFg: Color(0xFFF87171),
    overlay: Color(0x73000000),
  );

  @override
  AppColors copyWith() => this;

  @override
  AppColors lerp(AppColors? other, double t) => t < 0.5 ? this : (other ?? this);
}

extension AppColorsX on BuildContext {
  AppColors get colors => Theme.of(this).extension<AppColors>()!;
}

/// Spacing (Figma: space/1..12 = 4,8,12,16,24,32,48).
class AppSpace {
  const AppSpace._();
  static const double s1 = 4, s2 = 8, s3 = 12, s4 = 16, s6 = 24, s8 = 32, s12 = 48;
}

/// Radius (Figma: sm 8, md 12, lg 16, xl 24, full 999).
class AppRadius {
  const AppRadius._();
  static const double sm = 8, md = 12, lg = 16, xl = 24, full = 999;
  static BorderRadius get rSm => BorderRadius.circular(sm);
  static BorderRadius get rMd => BorderRadius.circular(md);
  static BorderRadius get rLg => BorderRadius.circular(lg);
  static BorderRadius get rXl => BorderRadius.circular(xl);
}

/// Font (Figma: font/heading = Plus Jakarta Sans, font/body = Inter).
class AppFonts {
  const AppFonts._();
  static const heading = 'PlusJakartaSans';
  static const body = 'Inter';
}

/// Text style Figma (Display/32, H1 24, H2 20, H3 16, Body Large 16,
/// Body Medium 14, Caption 12, Label 14 Medium, Button 16 SemiBold).
class AppText {
  const AppText._();

  static TextStyle _h(double size, double lh, FontWeight w) => TextStyle(
        fontFamily: AppFonts.heading,
        fontSize: size,
        height: lh / size,
        fontWeight: w,
      );
  static TextStyle _b(double size, double lh, FontWeight w) => TextStyle(
        fontFamily: AppFonts.body,
        fontSize: size,
        height: lh / size,
        fontWeight: w,
      );

  static final display = _h(32, 40, FontWeight.w700);
  static final h1 = _h(24, 32, FontWeight.w700);
  static final h2 = _h(20, 28, FontWeight.w600);
  static final h3 = _h(16, 24, FontWeight.w600);
  static final bodyLarge = _b(16, 24, FontWeight.w400);
  static final bodyMedium = _b(14, 20, FontWeight.w400);
  static final caption = _b(12, 16, FontWeight.w400);
  static final label = _b(14, 20, FontWeight.w500);
  static final button = _b(16, 24, FontWeight.w600);
}
