import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app.dart';
import 'core/providers.dart';
import 'core/config/env.dart';
import 'core/storage/app_prefs.dart';
import 'core/utils/app_clock.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final prefs = await SharedPreferences.getInstance();
  // Server mode demo mengunci tanggal (mis. 26 Des); ikuti jam server agar slot/jadwal konsisten.
  await AppClock.sync(Env.apiBaseUrl);
  runApp(ProviderScope(
    overrides: [appPrefsProvider.overrideWithValue(AppPrefs(prefs))],
    child: const _Bootstrap(),
  ));
}

/// Memulihkan sesi dari secure storage sekali saat start.
class _Bootstrap extends ConsumerStatefulWidget {
  const _Bootstrap();
  @override
  ConsumerState<_Bootstrap> createState() => _BootstrapState();
}

class _BootstrapState extends ConsumerState<_Bootstrap> {
  @override
  void initState() {
    super.initState();
    Future.microtask(() => ref.read(sessionProvider.notifier).restore());
  }

  @override
  Widget build(BuildContext context) => const MyRuangApp();
}
