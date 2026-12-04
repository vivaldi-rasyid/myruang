import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Preferensi lokal non-rahasia (onboarding, tema).
class AppPrefs {
  AppPrefs(this._p);
  final SharedPreferences _p;

  static const _kOnboarding = 'onboarding_done';
  static const _kTheme = 'theme_mode';

  bool get onboardingDone => _p.getBool(_kOnboarding) ?? false;
  Future<void> setOnboardingDone() => _p.setBool(_kOnboarding, true);

  ThemeMode get themeMode => switch (_p.getString(_kTheme)) {
        'light' => ThemeMode.light,
        'dark' => ThemeMode.dark,
        _ => ThemeMode.system,
      };
  Future<void> setThemeMode(ThemeMode m) => _p.setString(_kTheme, m.name);
}
